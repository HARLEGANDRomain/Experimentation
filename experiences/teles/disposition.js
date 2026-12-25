// Agglutine les télés autour d'un point, une par une, de l'intérieur vers l'extérieur.
// Chaque nouvelle télé glisse jusqu'à toucher l'amas, et n'est acceptée que si tous les écrans déjà posés,
// et le sien, restent visibles à plus de moitié depuis la caméra (test par rayons, de face et de biais).
// Comme l'ordre va du centre au bord, garder les n premières donne toujours un amas compact.

export function alea(graine) {
  let a = graine >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Rotation Y puis X puis Z (lacet, tangage, roulis), axes en colonnes
export function matrice(lacet, tangage, roulis) {
  const cy = Math.cos(lacet), sy = Math.sin(lacet), cx = Math.cos(tangage), sx = Math.sin(tangage), cz = Math.cos(roulis), sz = Math.sin(roulis);
  return [[cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz], [-cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz], [sy * cx, -sx, cy * cx]];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Deux boîtes par télé : la partie pleine à l'avant, le fuselage du tube à l'arrière
export function boites(T, p, A) {
  const { w, h, d } = T, f = d * 0.42;
  const place = (z, hx, hy, hz) => ({ c: [0, 1, 2].map((k) => p[k] + A[2][k] * z), A, e: [hx, hy, hz] });
  return [place(d / 2 - f / 2, w / 2, h / 2, f / 2), place(-d / 2 + (d - f) / 2, w * 0.41, h * 0.4, (d - f) / 2)];
}
function disjointes(a, b, marge) {
  const t = [b.c[0] - a.c[0], b.c[1] - a.c[1], b.c[2] - a.c[2]];
  const R = [[], [], []], Q = [[], [], []];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { R[i][j] = dot(a.A[i], b.A[j]); Q[i][j] = Math.abs(R[i][j]) + 1e-6; }
  const ta = a.A.map((x) => dot(t, x));
  for (let i = 0; i < 3; i++) if (Math.abs(ta[i]) > a.e[i] + b.e[0] * Q[i][0] + b.e[1] * Q[i][1] + b.e[2] * Q[i][2] + marge) return true;
  for (let j = 0; j < 3; j++) if (Math.abs(dot(t, b.A[j])) > b.e[j] + a.e[0] * Q[0][j] + a.e[1] * Q[1][j] + a.e[2] * Q[2][j] + marge) return true;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const i1 = (i + 1) % 3, i2 = (i + 2) % 3, j1 = (j + 1) % 3, j2 = (j + 2) % 3;
    if (Math.abs(ta[i2] * R[i1][j] - ta[i1] * R[i2][j]) > a.e[i1] * Q[i2][j] + a.e[i2] * Q[i1][j] + b.e[j1] * Q[i][j2] + b.e[j2] * Q[i][j1] + marge) return true;
  }
  return false;
}
function touche(b, o, v) { // segment o -> o + v contre une boîte
  let t0 = 0, t1 = 1;
  const r = [b.c[0] - o[0], b.c[1] - o[1], b.c[2] - o[2]];
  for (let i = 0; i < 3; i++) {
    const e = dot(b.A[i], r), f = dot(b.A[i], v);
    if (Math.abs(f) < 1e-9) { if (Math.abs(e) > b.e[i]) return false; continue; }
    let a = (e - b.e[i]) / f, c = (e + b.e[i]) / f; if (a > c) [a, c] = [c, a];
    if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return false;
  }
  return true;
}

function points(T, p, A) {
  const E = T.ecran, l = [];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) {
    const x = E.x + ((i + 0.5) / 6 - 0.5) * E.w, y = E.y + ((j + 0.5) / 5 - 0.5) * E.h, z = T.d / 2 + 0.004;
    l.push([0, 1, 2].map((k) => p[k] + A[0][k] * x + A[1][k] * y + A[2][k] * z));
  }
  return l;
}
// Part de l'écran visible depuis un oeil
export function visible(tele, toutes, oeil) {
  let n = 0;
  const P = tele.points;
  for (const q of P) {
    const v = [oeil[0] - q[0], oeil[1] - q[1], oeil[2] - q[2]];
    if (dot(v, tele.A[2]) <= 0) continue;
    let ok = true;
    for (const u of toutes) { if (u === tele) continue; if (touche(u.b[0], q, v) || touche(u.b[1], q, v)) { ok = false; break; } }
    if (ok) n++;
  }
  return n / P.length;
}

// Remonte un amas déjà calculé (amas.js) : [rang, x, y, z, lacet, tangage, roulis] par télé
export function remonter(types, donnees) {
  return donnees.map(([rang, x, y, z, ...angles]) => {
    const T = types[rang], p = [x, y, z], A = matrice(...angles);
    return { T, p, A, b: boites(T, p, A), rayon: Math.hypot(T.w, T.h, T.d) / 2 };
  });
}

// Calcul long (quelques secondes) : fait une fois pour toutes, le résultat est dans amas.js.
// yeux[0] : point de vue de face ; les suivants : points de vue de biais
export function disposer(teles, graine, yeux) {
  const rnd = alea(graine), posees = [];
  const lisible = (e, tous) => {
    const v = [0, 1, 2].map((k) => yeux[0][k] - e.p[k]), cos = dot(v, e.A[2]) / Math.hypot(...v);
    if (visible(e, tous, yeux[0]) * Math.min(1, cos + 0.06) < 0.55) return false;
    for (let k = 1; k < yeux.length; k++) if (visible(e, tous, yeux[k]) < 0.52) return false;
    return true;
  };
  for (const T of teles) {
    const candidats = [], rayon = Math.hypot(T.w, T.h, T.d) / 2, essais = posees.length ? 520 : 1;
    for (let k = 0; k < essais; k++) {
      const a = rnd() * Math.PI * 2, z = (rnd() * 2 - 1) * 0.8, s = Math.sqrt(1 - z * z);
      const u = posees.length ? [Math.cos(a) * s, Math.sin(a) * s, z] : [0, 0, 0];
      // Orienté vers l'extérieur de l'amas, avec un peu de désordre
      const lacet = Math.max(-0.72, Math.min(0.72, u[0] * 0.42 + (rnd() - 0.5) * 0.62));
      const tangage = Math.max(-0.3, Math.min(0.42, -u[1] * 0.22 + 0.06 + (rnd() - 0.5) * 0.3));
      const roulis = (rnd() - 0.5) * 0.62, A = matrice(lacet, tangage, roulis);
      for (let r = 0; r < 2.3; r += 0.04) {
        const p = [u[0] * r * 1.06, u[1] * r, u[2] * r];
        const b = boites(T, p, A);
        let libre = true;
        for (const o of posees) {
          if (Math.hypot(o.p[0] - p[0], o.p[1] - p[1], o.p[2] - p[2]) > rayon + o.rayon) continue;
          if (!(disjointes(b[0], o.b[0], 0.004) && disjointes(b[0], o.b[1], 0.004) && disjointes(b[1], o.b[0], 0.004) && disjointes(b[1], o.b[1], 0.004))) { libre = false; break; }
        }
        if (libre) { candidats.push({ T, p, A, b, rayon, angles: [lacet, tangage, roulis], note: Math.hypot(p[0] * 0.94, p[1], p[2] * 0.8) }); break; }
      }
    }
    candidats.sort((x, y) => x.note - y.note);
    for (const c of candidats) {
      c.points = points(T, c.p, c.A);
      const tous = [...posees, c];
      if (tous.every((e) => lisible(e, tous))) { posees.push(c); break; }
    }
  }
  return posees;
}
export { touche };
