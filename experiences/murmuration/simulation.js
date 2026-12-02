// Simulation de murmuration d'étourneaux (boids en 3D).
//
// Chaque oiseau ne regarde que ses voisins proches (comme les vrais étourneaux,
// qui suivent 6 à 7 congénères) et applique trois règles : s'écarter des trop
// proches, s'aligner sur leur direction, se rapprocher de leur centre.
// Une grille spatiale (tri par comptage sur une table de hachage) évite de
// comparer chaque oiseau à tous les autres : le coût reste linéaire.

export const MAX_OISEAUX = 10000;

const TAILLE_TABLE = 1 << 15;
const MASQUE = TAILLE_TABLE - 1;

export const PARAMS_DEFAUT = {
  rayon: 2.6,        // portée de perception
  rayonSep: 1.0,    // distance de confort
  vMin: 7,
  vMax: 12,
  kAlign: 2.6,
  kCoh: 1.4,
  kSep: 14,
  kBord: 1.6,
  maxVoisins: 10,
  kRessort: 0.3,   // attraction douce et permanente vers le dortoir
  rayonFuite: 6,
  kFuite: 70,
};

function hacher(cx, cy, cz) {
  return (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(cz, 83492791)) & MASQUE;
}

export class Murmuration {
  constructor(n = 3000, params = {}) {
    this.p = { ...PARAMS_DEFAUT, ...params };
    const M = MAX_OISEAUX;
    this.px = new Float32Array(M); this.py = new Float32Array(M); this.pz = new Float32Array(M);
    this.vx = new Float32Array(M); this.vy = new Float32Array(M); this.vz = new Float32Array(M);
    this.cle = new Int32Array(M);
    this.ordre = new Int32Array(M);
    this.debut = new Int32Array(TAILLE_TABLE + 1);
    this.temps = 0;
    this.n = 0;
    this.predateurs = []; // { x, y, z, vx, vy, vz, vie }
    this.prochainFaucon = 6;
    this.faucon = true;
    this.definirNombre(n, true);
  }

  // Rayon du « dortoir » : grandit avec la nuée pour garder une densité stable.
  get R() { return 15 * Math.cbrt(this.n / 2500); }

  centre() {
    const t = this.temps, R = this.R;
    return [
      Math.sin(t * 0.061) * R * 0.55 + Math.sin(t * 0.17) * R * 0.12,
      Math.sin(t * 0.093 + 1.3) * R * 0.22,
      Math.cos(t * 0.047) * R * 0.3,
    ];
  }

  definirNombre(n, initial = false) {
    n = Math.max(1, Math.min(MAX_OISEAUX, Math.round(n)));
    const ancien = this.n;
    this.n = n;
    if (n <= ancien && !initial) return;
    const R = this.R;
    const [cx, cy, cz] = this.centre();
    for (let i = initial ? 0 : ancien; i < n; i++) {
      if (initial || ancien === 0) {
        // Répartition aléatoire dans un ellipsoïde aplati
        let x, y, z;
        do { x = Math.random() * 2 - 1; y = Math.random() * 2 - 1; z = Math.random() * 2 - 1; }
        while (x * x + y * y + z * z > 1);
        this.px[i] = cx + x * R * 1.2; this.py[i] = cy + y * R * 0.5; this.pz[i] = cz + z * R * 0.8;
        this.vx[i] = 9 + (Math.random() - 0.5) * 3;
        this.vy[i] = (Math.random() - 0.5) * 2;
        this.vz[i] = (Math.random() - 0.5) * 3;
      } else {
        // Les nouveaux venus rejoignent un oiseau existant
        const j = (Math.random() * ancien) | 0;
        this.px[i] = this.px[j] + (Math.random() - 0.5) * 1.5;
        this.py[i] = this.py[j] + (Math.random() - 0.5) * 1.5;
        this.pz[i] = this.pz[j] + (Math.random() - 0.5) * 1.5;
        this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j]; this.vz[i] = this.vz[j];
      }
    }
  }

  // Ajoute un prédateur qui traverse la nuée (x, y, z) dans la direction donnée.
  effrayer(x, y, z, vx = 0, vy = 0, vz = 0, vie = 0.25) {
    this.predateurs.push({ x, y, z, vx, vy, vz, vie, ephemere: true });
  }

  lancerFaucon() {
    const R = this.R;
    const [cx, cy, cz] = this.centre();
    const cote = Math.random() < 0.5 ? -1 : 1;
    const x = cx + cote * R * 3, y = cy + R * (0.6 + Math.random() * 0.8), z = cz + (Math.random() - 0.5) * R;
    // Vise un point de la nuée, pas forcément son centre
    const tx = cx + (Math.random() - 0.5) * R, ty = cy + (Math.random() - 0.5) * R * 0.4, tz = cz;
    let dx = tx - x, dy = ty - y, dz = tz - z;
    const d = Math.hypot(dx, dy, dz), v = 24;
    this.predateurs.push({ x, y, z, vx: dx / d * v, vy: dy / d * v, vz: dz / d * v, vie: (R * 6) / v, ephemere: false });
  }

  construireGrille() {
    const { n, px, py, pz, cle, ordre, debut } = this;
    const inv = 1 / this.p.rayon;
    debut.fill(0);
    for (let i = 0; i < n; i++) {
      const h = hacher(Math.floor(px[i] * inv), Math.floor(py[i] * inv), Math.floor(pz[i] * inv));
      cle[i] = h;
      debut[h + 1]++;
    }
    for (let h = 0; h < TAILLE_TABLE; h++) debut[h + 1] += debut[h];
    // Placement (on réutilise une copie des débuts comme curseur)
    const curseur = this._curseur || (this._curseur = new Int32Array(TAILLE_TABLE));
    curseur.set(debut.subarray(0, TAILLE_TABLE));
    for (let i = 0; i < n; i++) ordre[curseur[cle[i]]++] = i;
  }

  pas(dt) {
    dt = Math.min(dt, 1 / 30);
    this.temps += dt;
    const P = this.p;
    const { n, px, py, pz, vx, vy, vz, ordre, debut } = this;

    // Faucon automatique
    if (this.faucon) {
      this.prochainFaucon -= dt;
      if (this.prochainFaucon <= 0) {
        this.lancerFaucon();
        this.prochainFaucon = 9 + Math.random() * 9;
      }
    }
    for (const f of this.predateurs) {
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.vie -= dt;
    }
    this.predateurs = this.predateurs.filter(f => f.vie > 0);
    const preds = this.predateurs;
    const rF = P.rayonFuite, rF2 = rF * rF;

    this.construireGrille();

    const inv = 1 / P.rayon;
    const r2 = P.rayon * P.rayon;
    const rs = P.rayonSep, rs2 = rs * rs;
    const maxV = P.maxVoisins;
    const R = this.R;
    const ax = R * 1.6, ay = R * 0.6, az = R;
    const [cx, cy, cz] = this.centre();
    const vMin = P.vMin, vMax = P.vMax;

    for (let i = 0; i < n; i++) {
      const x = px[i], y = py[i], z = pz[i];
      // Avec des cellules de la taille du rayon, la sphère de perception tient
      // dans un bloc de 2×2×2 cellules : on choisit celui du côté où se trouve l'oiseau.
      const ux0 = x * inv, uy0 = y * inv, uz0 = z * inv;
      let gx = Math.floor(ux0), gy = Math.floor(uy0), gz = Math.floor(uz0);
      if (ux0 - gx < 0.5) gx--;
      if (uy0 - gy < 0.5) gy--;
      if (uz0 - gz < 0.5) gz--;
      let nb = 0, sx = 0, sy = 0, sz = 0, mx = 0, my = 0, mz = 0, ex = 0, ey = 0, ez = 0;

      // L'ordre de visite des 8 cellules tourne d'un oiseau à l'autre pour ne
      // pas biaiser la direction quand on atteint le plafond de voisins.
      for (let k = 0; k < 8 && nb < maxV; k++) {
        const c = (k + i) & 7;
        const h = hacher(gx + (c & 1), gy + ((c >> 1) & 1), gz + (c >> 2));
        const fin = debut[h + 1];
        for (let s = debut[h]; s < fin; s++) {
          const j = ordre[s];
          if (j === i) continue;
          const dx = px[j] - x, dy = py[j] - y, dz = pz[j] - z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > r2) continue;
          if (d2 < rs2 && d2 > 1e-6) {
            const d = Math.sqrt(d2), f = (rs - d) / (rs * d);
            ex -= dx * f; ey -= dy * f; ez -= dz * f;
          }
          sx += vx[j]; sy += vy[j]; sz += vz[j];
          mx += dx; my += dy; mz += dz;
          if (++nb >= maxV) break;
        }
      }

      let fx = 0, fy = 0, fz = 0;
      if (nb > 0) {
        const q = 1 / nb;
        fx += P.kAlign * (sx * q - vx[i]) + P.kCoh * mx * q + P.kSep * ex;
        fy += P.kAlign * (sy * q - vy[i]) + P.kCoh * my * q + P.kSep * ey;
        fz += P.kAlign * (sz * q - vz[i]) + P.kCoh * mz * q + P.kSep * ez;
      }

      // Retour doux vers le dortoir (ellipsoïde aplati, large et peu épais)
      const ux = (x - cx) / ax, uy = (y - cy) / ay, uz = (z - cz) / az;
      const e = Math.sqrt(ux * ux + uy * uy + uz * uz);
      {
        const k = P.kRessort * vMax;
        fx -= ux * k * (R / ax); fy -= uy * k * (R / ay); fz -= uz * k * (R / az);
      }
      if (e > 1) {
        const k = P.kBord * (e - 1) * vMax / e;
        fx -= ux * k * (R / ax) * 2; fy -= uy * k * (R / ay); fz -= uz * k * (R / az) * 1.5;
      }

      // Fuite face aux prédateurs
      for (let m = 0; m < preds.length; m++) {
        const f = preds[m];
        const dx = x - f.x, dy = y - f.y, dz = z - f.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < rF2 && d2 > 1e-6) {
          const d = Math.sqrt(d2), k = P.kFuite * (1 - d / rF) / d;
          fx += dx * k; fy += dy * k; fz += dz * k;
        }
      }

      let nvx = vx[i] + fx * dt, nvy = vy[i] + fy * dt, nvz = vz[i] + fz * dt;
      const v = Math.sqrt(nvx * nvx + nvy * nvy + nvz * nvz) || 1e-6;
      const c = v > vMax ? vMax / v : v < vMin ? vMin / v : 1;
      vx[i] = nvx * c; vy[i] = nvy * c; vz[i] = nvz * c;
    }

    for (let i = 0; i < n; i++) {
      px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt;
    }
  }
}
