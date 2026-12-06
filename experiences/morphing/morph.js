// Moteur de morphing : n particules qui passent d'une forme à l'autre.
// Chaque particule suit une cible animée (interpolation + courbe + trajet + décalage)
// par un ressort amorti, ce qui donne l'inertie et permet de la bousculer à la souris.
// Tout avance au pas fixe donné par l'appelant (1/60 s).

import { alea } from "./formes.js";

const TAU = Math.PI * 2;

export const COURBES = {
  lineaire: (u) => u,
  doux: (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2),
  elastique: (u) => (u <= 0 ? 0 : u >= 1 ? 1 : 2 ** (-10 * u) * Math.sin((u * 10 - 0.75) * (TAU / 3)) + 1),
  rebond: (u) => {
    const n = 7.5625, d = 2.75;
    if (u < 1 / d) return n * u * u;
    if (u < 2 / d) return n * (u -= 1.5 / d) * u + 0.75;
    if (u < 2.5 / d) return n * (u -= 2.25 / d) * u + 0.9375;
    return n * (u -= 2.625 / d) * u + 0.984375;
  },
};

export class Morph {
  constructor(n = 1000) {
    this.params = {
      duree: 1.6, courbe: "doux", trajet: "tourbillon", decalage: 0.35, ordreDecalage: "hasard",
      inertie: 0.3, amplitude: 1,
    };
    this.t = 0;
    this.plan = false; // true : contour 2D (z nul)
    this.redimensionner(n);
  }

  redimensionner(n, garder) {
    const ancien = this.p, an = this.n || 0;
    this.n = n;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3);
    this.s = new Float32Array(n * 3); this.c = new Float32Array(n * 3);
    this.base = new Float32Array(n * 3);
    this.hasard = new Float32Array(n); this.retard = new Float32Array(n);
    const r = alea(91);
    for (let i = 0; i < n; i++) this.hasard[i] = r();
    // Variante douce le long du tracé, pour les contours : des points voisins gardent des valeurs voisines,
    // sinon le trait se brouille pendant la transition
    this.lisse = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; this.lisse[i] = 0.5 + 0.3 * Math.sin(a * 2 + 1.3) + 0.2 * Math.sin(a * 5 + 0.4); }
    if (garder && ancien && an) for (let i = 0; i < n * 3; i++) this.p[i] = ancien[i % (an * 3)];
    this.s.set(this.p); this.c.set(this.p); this.base.set(this.p);
    this.t = 1e9;
  }

  // Lance une transition vers la cible (même nombre de points, déjà ordonnée).
  vers(cible) {
    const { n } = this;
    this.s.set(this.p);
    this.c.set(cible);
    this.t = 0;
    // Retard de chaque particule, entre 0 et 1, selon l'ordre de décalage choisi
    const o = this.params.ordreDecalage, R = this.retard;
    if (o === "hasard") R.set(this.plan ? this.lisse : this.hasard);
    else {
      let min = Infinity, max = -Infinity;
      for (let i = 0; i < n; i++) {
        const x = cible[i * 3], y = cible[i * 3 + 1], z = cible[i * 3 + 2];
        const k = o === "balayage" ? x + y * 0.35 : Math.hypot(x, y, z);
        R[i] = k; if (k < min) min = k; if (k > max) max = k;
      }
      const e = max - min || 1;
      for (let i = 0; i < n; i++) R[i] = (R[i] - min) / e;
    }
  }

  get progression() { return Math.min(1, this.t / Math.max(0.05, this.params.duree)); }
  get enCours() { return this.t < this.params.duree; }

  pas(dt) {
    const P = this.params, { n, p, v, s, c, base, retard } = this;
    const hasard = this.plan ? this.lisse : this.hasard;
    this.t += dt;
    const courbe = COURBES[P.courbe] || COURBES.doux;
    const g = this.t / Math.max(0.05, P.duree), dec = Math.min(0.92, P.decalage), A = P.amplitude;
    const trajet = P.trajet, plan = this.plan;
    for (let i = 0; i < n; i++) {
      let u = (g - retard[i] * dec) / (1 - dec);
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const e = courbe(u), k = i * 3;
      let x = s[k] + (c[k] - s[k]) * e, y = s[k + 1] + (c[k + 1] - s[k + 1]) * e, z = s[k + 2] + (c[k + 2] - s[k + 2]) * e;
      const m = Math.sin(Math.PI * u); // 0 au départ et à l'arrivée, 1 à mi-chemin
      if (m > 1e-4) {
        if (trajet === "tourbillon") {
          const a = m * A * (2.2 + hasard[i] * 1.6), ca = Math.cos(a), sa = Math.sin(a);
          if (plan) { const nx = x * ca - y * sa; y = x * sa + y * ca; x = nx; } // 2D : rotation dans le plan
          else { const nx = x * ca - z * sa; z = x * sa + z * ca; x = nx; } // 3D : autour de l'axe vertical
        } else if (trajet === "explosion") {
          const f = 1 + m * A * (0.6 + hasard[i] * 1.4);
          x *= f; y *= f; z *= f;
          if (Math.abs(x) + Math.abs(y) + Math.abs(z) < 0.05) { const a = hasard[i] * TAU; x += Math.cos(a) * m * A * 0.8; y += Math.sin(a) * m * A * 0.8; }
        } else if (trajet === "onde") {
          const ph = (x * 2.4 + this.t * 5) + hasard[i] * 0.6;
          y += Math.sin(ph) * m * A * 0.35; if (!plan) z += Math.cos(ph * 0.8) * m * A * 0.2;
        }
      }
      base[k] = x; base[k + 1] = y; base[k + 2] = z;
    }
    // Ressort vers la cible animée : raide sans inertie, souple et rebondissant avec
    const raideur = 900 * Math.pow(0.02, P.inertie), w = Math.sqrt(raideur);
    const amort = 2 * w * (1 - 0.65 * P.inertie);
    for (let k = 0; k < n * 3; k++) {
      v[k] += (raideur * (base[k] - p[k]) - amort * v[k]) * dt;
      p[k] += v[k] * dt;
    }
  }

  // Pousse les particules proches du pointeur. R : matrice de rotation 3×3 (vue), mx, my : pointeur en unités de forme.
  pousser(R, mx, my, rayon, force, dt) {
    const { n, p, v } = this, r2 = rayon * rayon;
    for (let i = 0; i < n; i++) {
      const k = i * 3, x = p[k], y = p[k + 1], z = p[k + 2];
      const qx = R[0] * x + R[1] * y + R[2] * z, qy = R[3] * x + R[4] * y + R[5] * z;
      const dx = qx - mx, dy = qy - my, d2 = dx * dx + dy * dy;
      if (d2 >= r2 || d2 < 1e-8) continue;
      const d = Math.sqrt(d2), f = force * (1 - d / rayon) / d * dt;
      const fx = dx * f, fy = dy * f;
      v[k] += R[0] * fx + R[3] * fy; v[k + 1] += R[1] * fx + R[4] * fy; v[k + 2] += R[2] * fx + R[5] * fy;
    }
  }
}

// Matrice de vue : inclinaison autour de X puis rotation autour de Y (3D), ou rotation dans le plan (2D).
export function matrice(ax, ay, plan) {
  if (plan) { const c = Math.cos(ay), s = Math.sin(ay); return [c, -s, 0, s, c, 0, 0, 0, 1]; }
  const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay);
  // R = Rx(ax) · Ry(ay)
  return [cy, 0, sy, sx * sy, cx, -sx * cy, -cx * sy, sx, cx * cy];
}
