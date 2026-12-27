// Le terrain : une grille d'altitudes N × N sur le carré [-1, 1]², calculée sur le processeur.
// Altitudes sans unité : 0 = niveau de la mer d'origine, 1 = ALTITUDE mètres.
// Le relief évolue sans à-coups : trois terrains-clés sont mélangés par une courbe B-spline, et le suivant
// est calculé quelques rangées à la fois. La sculpture (outils) est une couche à part, ajoutée par-dessus.

export const ALTITUDE = 2400;

export function alea(graine) {
  let s = graine >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const borne = (v, a, b) => (v < a ? a : v > b ? b : v);
const lisse = (a, b, v) => { const t = borne((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- Bruit de Perlin 3D (x, y, temps) ----------
function creerBruit(graine) {
  const r = alea(graine), P = new Uint8Array(512);
  for (let i = 0; i < 256; i++) P[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = P[i]; P[i] = P[j]; P[j] = t; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const grad = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
  function n(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), X = xi & 255, Y = yi & 255, Z = zi & 255;
    x -= xi; y -= yi; z -= zi;
    const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
    const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
    const a = grad(P[AA], x, y, z), b = grad(P[BA], x - 1, y, z), c = grad(P[AB], x, y - 1, z), d = grad(P[BB], x - 1, y - 1, z);
    const e = grad(P[AA + 1], x, y, z - 1), f = grad(P[BA + 1], x - 1, y, z - 1), g = grad(P[AB + 1], x, y - 1, z - 1), h = grad(P[BB + 1], x - 1, y - 1, z - 1);
    const p = a + (b - a) * u, q = c + (d - c) * u, s = e + (f - e) * u, t = g + (h - g) * u;
    const k = p + (q - p) * v, l = s + (t - s) * v;
    return k + (l - k) * w;
  }
  // Somme d'octaves, environ entre -1 et 1
  const fbm = (x, y, z, o) => { let s = 0, a = 0.62, f = 1; for (let i = 0; i < o; i++) { s += a * n(x * f + i * 17.3, y * f - i * 9.1, z); a *= 0.47; f *= 2.03; } return s * 1.45; };
  // Crêtes : le bruit replié donne des arêtes vives
  const cretes = (x, y, z, o) => { let s = 0, a = 0.55, f = 1, p = 1; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(n(x * f + i * 31.7, y * f + i * 11.9, z)) * 1.7; v = v < 0 ? 0 : v * v; s += a * v * p; p = v; a *= 0.5; f *= 2.1; } return s; };
  return { n, fbm, cretes };
}

// ---------- Terrains ----------
// h(x, y, t, bruit) avec x et y entre -1 et 1. mer : niveau de l'eau au départ.
export const TERRAINS = {
  massif: {
    nom: "Massif", mer: -0.4,
    h(x, y, t, b) {
      const wx = x + b.fbm(x * 1.5, y * 1.5, t, 2) * 0.3, wy = y + b.fbm(x * 1.5 + 9, y * 1.5 + 4, t, 2) * 0.3;
      const r = Math.hypot(wx * 0.92, wy * 1.3);
      const flanc = lisse(0.95, 0.24, r);
      return 0.14 + 0.6 * flanc + b.fbm(x * 2.6, y * 2.6, t + 3, 4) * (0.09 + 0.1 * flanc) + b.fbm(x * 1.1 + 5, y * 1.1, t, 2) * 0.12;
    },
  },
  montagnes: {
    nom: "Montagnes", mer: -0.4,
    h(x, y, t, b) {
      const m = 0.6 + 0.55 * b.fbm(x * 0.9 + 3, y * 0.9, t * 0.7, 2);
      return -0.03 + b.cretes(x * 1.5, y * 1.5, t * 0.7, 4) * 1.15 * m;
    },
  },
  collines: {
    nom: "Collines", mer: -0.4,
    h(x, y, t, b) { return 0.32 + b.fbm(x * 2.1, y * 2.1, t, 3) * 0.44; },
  },
  archipel: {
    nom: "Archipel", mer: 0,
    h(x, y, t, b) {
      const g = b.fbm(x * 1.7, y * 1.7, t, 5), c = b.cretes(x * 2.2 + 4, y * 2.2, t * 0.7, 3);
      const v = g * 0.85 - 0.02;
      return v > 0 ? v * (0.55 + c * 0.9) : v * 0.75;
    },
  },
  volcan: {
    nom: "Volcan", mer: 0,
    h(x, y, t, b) {
      const a = Math.atan2(y, x), r = Math.hypot(x, y) * (1 + b.fbm(x * 1.4, y * 1.4, t, 3) * 0.28);
      const ravines = b.n(Math.cos(a) * 4.5, Math.sin(a) * 4.5, t + r * 0.8) * lisse(0.12, 0.35, r) * lisse(0.95, 0.4, r);
      const cone = 1.2 * Math.exp(-Math.max(r, 0.16) * 2.5) - 0.16, cratere = 0.34 * lisse(0.17, 0.02, r);
      return cone - cratere + ravines * 0.1 + b.fbm(x * 4, y * 4, t, 3) * 0.045;
    },
  },
  canyon: {
    nom: "Canyon", mer: 0.05,
    h(x, y, t, b) {
      const wx = x + b.fbm(x * 1.3, y * 1.3, t * 0.6, 3) * 0.34, wy = y + b.fbm(x * 1.3 + 7, y * 1.3 + 2, t * 0.6, 3) * 0.4;
      const d = Math.min(Math.abs(wy + 0.34 * Math.sin(wx * 3.1)), 0.07 + Math.abs(wx - 0.25 + 0.25 * Math.sin(wy * 3.4)) * (wy > -0.1 ? 1 : 1 + (-0.1 - wy) * 9));
      let v = 0.72 * lisse(0.01, 0.36, d) + b.fbm(x * 2.4, y * 2.4, t, 3) * 0.12;
      // Paliers : les couches dures font des marches
      const p = v * 6, q = Math.floor(p), f = p - q; v = (q + lisse(0.2, 0.8, f) * 0.65 + f * 0.35) / 6;
      return v;
    },
  },
  dunes: {
    nom: "Dunes", mer: -0.4,
    h(x, y, t, b) {
      const w = b.fbm(x * 1.2, y * 1.2, t * 0.6, 2);
      let p = (x * 0.55 + y * 1.0) * 3.4 + w * 2.6 + t * 0.5; p -= Math.floor(p);
      const pr = p < 0.74 ? lisse(0, 0.74, p) : 1 - lisse(0.74, 1, p);
      return 0.08 + pr * (0.3 + 0.28 * b.fbm(x * 1.5 + 8, y * 1.5, t, 2)) + b.fbm(x * 1.0, y * 1.0 + 5, t, 2) * 0.2;
    },
  },
};

export class Relief {
  constructor(N = 256) {
    this.N = N;
    const n = N * N;
    this.H = new Float32Array(n);      // altitudes affichées
    this.S = new Float32Array(n);      // sculpture
    this.K = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    this.suivante = new Float32Array(n); this.rangee = 0;
    this.avant = new Float32Array(n); this.fondu = 1;
    this.cle = "massif"; this.graine = 1; this.t = 0; this.u = 0;
    this.version = 0;
  }
  remplir(K, t, j0 = 0, j1 = this.N) {
    const { N } = this, f = TERRAINS[this.cle].h, b = this.bruit;
    for (let j = j0; j < j1; j++) { const y = (j / (N - 1)) * 2 - 1; for (let i = 0; i < N; i++) K[j * N + i] = f((i / (N - 1)) * 2 - 1, y, t, b); }
  }
  // ECART : distance dans le temps du bruit entre deux terrains-clés
  charger(cle, graine, fondu = true) {
    this.avant.set(this.H); this.fondu = fondu ? 0 : 1;
    this.cle = cle; this.graine = graine; this.bruit = creerBruit(graine * 7919 + 13);
    this.t = 0; this.u = 0; this.rangee = 0;
    for (let k = 0; k < 3; k++) this.remplir(this.K[k], k * Relief.ECART);
    this.composer();
  }
  pas(dt, vitesse) {
    if (this.fondu < 1) this.fondu = Math.min(1, this.fondu + dt / 1.3);
    if (vitesse > 0) {
      this.u += dt * vitesse / 9;
      const but = Math.min(this.N, Math.ceil((this.u / 0.94) * this.N));
      if (but > this.rangee) { this.remplir(this.suivante, (this.t + 3) * Relief.ECART, this.rangee, but); this.rangee = but; }
      if (this.u >= 1 && this.rangee >= this.N) {
        const v = this.K.shift(); this.K.push(this.suivante); this.suivante = v;
        this.u -= 1; this.t++; this.rangee = 0;
      }
    }
    this.composer();
  }
  composer() {
    const { H, S, avant } = this, [a, b, c] = this.K, u = this.u, n = H.length;
    const wa = (1 - u) * (1 - u) / 2, wc = u * u / 2, wb = 1 - wa - wc;
    if (this.fondu < 1) {
      const f = lisse(0, 1, this.fondu), g = 1 - f;
      for (let i = 0; i < n; i++) H[i] = (a[i] * wa + b[i] * wb + c[i] * wc + S[i]) * f + avant[i] * g;
    } else for (let i = 0; i < n; i++) H[i] = a[i] * wa + b[i] * wb + c[i] * wc + S[i];
    this.version++;
  }
  // Altitude au point (x, y), interpolée
  h(x, y) {
    const { N, H } = this, fx = borne((x + 1) / 2 * (N - 1), 0, N - 1.001), fy = borne((y + 1) / 2 * (N - 1), 0, N - 1.001);
    const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * N + i;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + N] * (1 - u) + H[k + N + 1] * u) * v;
  }
  // Pente (dh/dx, dh/dy), écrite dans g
  pente(x, y, g) {
    const e = 3 / this.N;
    g[0] = (this.h(x + e, y) - this.h(x - e, y)) / (2 * e); g[1] = (this.h(x, y + e) - this.h(x, y - e)) / (2 * e);
    return g;
  }
  // Pinceau rond de rayon r : f(ancienne valeur affichée, force 0 à 1) renvoie ce qu'il faut ajouter
  peindre(x, y, r, f) {
    const { N, S, H } = this, c = (N - 1) / 2, R = r * c, X = (x + 1) * c, Y = (y + 1) * c;
    for (let j = Math.max(0, Math.ceil(Y - R)); j <= Math.min(N - 1, Y + R); j++) for (let i = Math.max(0, Math.ceil(X - R)); i <= Math.min(N - 1, X + R); i++) {
      const d = ((i - X) ** 2 + (j - Y) ** 2) / (R * R);
      if (d >= 1) continue;
      const k = j * N + i; S[k] = borne(S[k] + f(H[k], (1 - d) ** 2), -1.6, 1.6);
    }
  }
}
Relief.ECART = 0.42;
