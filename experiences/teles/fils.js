// Physique des câbles, sans rendu : tracé, contacts avec les télés, mouvement.
// 1. Chaque câble part du dos de sa télé et cherche un chemin libre entre les autres (plus court chemin sur une grille).
// 2. Le chemin devient une corde (Verlet) avec sa longueur, son mou et sa raideur, qui repose sur les coques.
// 3. Un câble qui traverserait encore une télé une fois posé est retracé autrement, ou retiré.
// Repère : centre de l'amas. Tout est calculé pour les télés visibles, donc à refaire quand leur nombre change.
import { alea } from "./disposition.js";

const PMAX = 72, PAS_CORDE = 0.072, MARGE = 0.021;
export const PLAFOND = 3.75, NOEUD = [0, 2.35, -0.12];

// Types de câbles : rayon, brins (nombre, écart à l'axe, torsion en rad/m), raideur
export const TYPES = {
  secteur: { r: 0.0108, brins: 1, e: 0, tors: 0, raide: 0.32 },
  gaine: { r: 0.0155, brins: 1, e: 0, tors: 0, raide: 0.45 },
  coaxial: { r: 0.0072, brins: 1, e: 0, tors: 0, raide: 0.3 },
  tresse: { r: 0.0095, brins: 1, e: 0, tors: 0, raide: 0.15 },
  torsade: { r: 0.0058, brins: 2, e: 0.0062, tors: 62, raide: 0.15 },
  nappe: { r: 0.0043, brins: 3, e: 0.0058, tors: 5, raide: 0.12 },
  spirale: { r: 0.0042, brins: 1, e: 0.019, tors: 330, raide: 0.05 },
};
const COULEURS = ["#1b1b1e", "#151517", "#26262a", "#17294a", "#541c24", "#1c3b2c", "#46301f", "#2f2444", "#173a41", "#403a20"];
const SALE = "#77705f"; // un vieux gris jauni, rare

// ---------- Coques ----------
// Trois boîtes par télé, qui enveloppent la coque réelle : façade, épaule, fuselage
function coque(T) {
  const { w, h, d } = T, zc = d * 0.08, z3 = -d * 0.2;
  return [[0, 0, (d / 2 + zc) / 2, w / 2, h / 2, (d / 2 - zc) / 2], [0, -h * 0.01, (zc + z3) / 2, w * 0.465, h * 0.465, (zc - z3) / 2], [0, -h * 0.035, (z3 - d / 2) / 2, w * 0.362, h * 0.355, (z3 + d / 2) / 2]];
}
const sortie = [0, 0, 0];
// Sort un point de la coque d'une télé. Renvoie vrai s'il y avait contact ; le déplacement est dans `sortie`.
function ecarter(c, x, y, z, m) {
  const p = c.p, A = c.A, X = x - p[0], Y = y - p[1], Z = z - p[2];
  if (X * X + Y * Y + Z * Z > c.R2) return false;
  const a = X * A[0][0] + Y * A[0][1] + Z * A[0][2], b = X * A[1][0] + Y * A[1][1] + Z * A[1][2], g = X * A[2][0] + Y * A[2][1] + Z * A[2][2];
  for (let k = 0; k < 3; k++) {
    const B = c.B[k], u = a - B[0], v = b - B[1], w = g - B[2], ex = B[3] + m - Math.abs(u), ey = B[4] + m - Math.abs(v), ez = B[5] + m - Math.abs(w);
    if (ex <= 0 || ey <= 0 || ez <= 0) continue;
    let mieux = ex, axe = 0, s = u < 0 ? -1 : 1;
    if (ey < mieux) { mieux = ey; axe = 1; s = v < 0 ? -1 : 1; }
    if (k === 0) { // façade : par l'avant à regret (l'écran), par l'arrière seulement là où elle déborde
      const av = B[5] + m - w; if (av + 0.12 < mieux) { mieux = av; axe = 2; s = 1; }
      if (Math.abs(a) > c.B[1][3] || Math.abs(b) > c.B[1][4]) { const ar = B[5] + m + w; if (ar < mieux) { mieux = ar; axe = 2; s = -1; } }
    } else if (k === 2) { const ar = B[5] + m + w; if (ar < mieux) { mieux = ar; axe = 2; s = -1; } }
    else if (Math.abs(a) > c.B[2][3] || Math.abs(b) > c.B[2][4]) { const ar = B[5] + m + w; if (ar < mieux) { mieux = ar; axe = 2; s = -1; } }
    const V = A[axe]; sortie[0] = V[0] * s * mieux; sortie[1] = V[1] * s * mieux; sortie[2] = V[2] * s * mieux;
    return true;
  }
  return false;
}
const dedans = (c, x, y, z, m) => ecarter(c, x, y, z, m);
const local = (c, l) => [0, 1, 2].map((k) => c.p[k] + c.A[0][k] * l[0] + c.A[1][k] * l[1] + c.A[2][k] * l[2]);

// ---------- Grille de recherche ----------
const G = { o: [-2.3, -2.25, -1.9], n: [47, 48, 33], h: 0.1 };
const [NX, NY, NZ] = G.n, NC = NX * NY * NZ, VOIS = [];
for (let z = -1; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const l = Math.abs(x) + Math.abs(y) + Math.abs(z); if (l === 1 || l === 2) VOIS.push([x, y, z, x + NX * (y + NY * z), Math.sqrt(l)]); }
const centre = (i) => { const x = i % NX, y = Math.floor(i / NX) % NY, z = Math.floor(i / (NX * NY)); return [G.o[0] + x * G.h, G.o[1] + y * G.h, G.o[2] + z * G.h]; };
const cellule = (p) => { const c = [0, 1, 2].map((k) => Math.max(1, Math.min(G.n[k] - 2, Math.round((p[k] - G.o[k]) / G.h)))); return c[0] + NX * (c[1] + NY * c[2]); };

function grille(C) {
  const cout = new Float32Array(NC).fill(1);
  for (let z = 0; z < NZ; z++) for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const i = x + NX * (y + NY * z);
    if (!x || !y || !z || x === NX - 1 || y === NY - 1 || z === NZ - 1) { cout[i] = Infinity; continue; }
    const Z = G.o[2] + z * G.h; if (Z > 0.35) cout[i] = 2.5; // plutôt derrière ou dedans que devant
  }
  for (const c of C) {
    const R = c.R + 0.75, a = [0, 1, 2].map((k) => Math.max(1, Math.floor((c.p[k] - R - G.o[k]) / G.h))), b = [0, 1, 2].map((k) => Math.min(G.n[k] - 2, Math.ceil((c.p[k] + R - G.o[k]) / G.h)));
    for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++) {
      const i = x + NX * (y + NY * z), X = G.o[0] + x * G.h, Y = G.o[1] + y * G.h, Z = G.o[2] + z * G.h;
      if (dedans(c, X, Y, Z, 0.034)) { cout[i] = Infinity; continue; }
      const u = [X - c.p[0], Y - c.p[1], Z - c.p[2]], q = c.A.map((v) => v[0] * u[0] + v[1] * u[1] + v[2] * u[2]);
      if (q[2] > c.T.d / 2 && Math.abs(q[0]) < c.T.w * 0.52 && Math.abs(q[1]) < c.T.h * 0.52) cout[i] += 9; // devant un écran : à éviter
    }
  }
  return cout;
}

// Dijkstra depuis une ou plusieurs cases ; s'arrête à `but` s'il est donné. bruit : préférences au hasard, pour varier les trajets.
const dist = new Float32Array(NC), parent = new Int32Array(NC);
function propager(cout, sources, bruit, but = -1) {
  dist.fill(Infinity); parent.fill(-1);
  const tas = [], cle = []; let n = 0;
  const pousser = (i, d) => { let k = n++; while (k > 0) { const p = (k - 1) >> 1; if (cle[p] <= d) break; cle[k] = cle[p]; tas[k] = tas[p]; k = p; } cle[k] = d; tas[k] = i; };
  for (const s of sources) if (cout[s] < Infinity) { dist[s] = 0; pousser(s, 0); }
  while (n) {
    const i = tas[0], d = cle[0]; n--;
    if (n) { const I = tas[n], D = cle[n]; let k = 0; for (;;) { let f = 2 * k + 1; if (f >= n) break; if (f + 1 < n && cle[f + 1] < cle[f]) f++; if (cle[f] >= D) break; cle[k] = cle[f]; tas[k] = tas[f]; k = f; } cle[k] = D; tas[k] = I; }
    if (d > dist[i]) continue; if (i === but) return;
    for (const v of VOIS) { const j = i + v[3], c = cout[j]; if (!(c < Infinity)) continue; const e = d + v[4] * (c + bruit[j]); if (e < dist[j]) { dist[j] = e; parent[j] = i; pousser(j, e); } }
  }
}
function remonterChemin(par, dep) { const l = []; for (let i = dep, k = 0; i >= 0 && k < 400; i = par[i], k++) l.push(centre(i)); return l; }
function libreProche(cout, p) {
  const c = cellule(p); if (cout[c] < Infinity) return c;
  let m = -1, dm = 0.27 * 0.27; const o = centre(c);
  for (let z = -2; z <= 2; z++) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const j = c + x + NX * (y + NY * z); if (j < 0 || j >= NC || !(cout[j] < Infinity)) continue; const d = (o[0] + x * G.h - p[0]) ** 2 + (o[1] + y * G.h - p[1]) ** 2 + (o[2] + z * G.h - p[2]) ** 2; if (d < dm) { dm = d; m = j; } }
  return m;
}

// Redécoupe une ligne en n points à pas constant
function redecouper(L, n) {
  const s = [0]; for (let i = 1; i < L.length; i++) s.push(s[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1], L[i][2] - L[i - 1][2]));
  const T = s[s.length - 1], o = []; let k = 0;
  for (let i = 0; i < n; i++) { const t = (i / (n - 1)) * T; while (k < L.length - 2 && s[k + 1] < t) k++; const f = Math.min(1, (t - s[k]) / (s[k + 1] - s[k] || 1)); o.push([0, 1, 2].map((c) => L[k][c] + (L[k + 1][c] - L[k][c]) * f)); }
  return { pts: o, longueur: T };
}

// ---------- Construction ----------
// teles : [{ T, p, A }] visibles. mode : "libre" ou "noeud".
export function creerFils(teles, mode, graine) {
  const rnd = alea(graine * 31 + 5), C = teles.map((e) => { const R = Math.hypot(e.T.w, e.T.h, e.T.d) / 2 + 0.04; return { T: e.T, p: [...e.p], A: e.A.map((a) => [...a]), B: coque(e.T), R, R2: R * R }; });
  const cout = grille(C), sommet = Math.max(...C.map((c) => c.p[1] + c.T.h * 0.5));
  const bruiter = (f) => { const b = new Float32Array(NC), ph = [rnd() * 9, rnd() * 9, rnd() * 9]; for (let i = 0; i < NC; i++) { const x = i % NX, y = Math.floor(i / NX) % NY, z = Math.floor(i / (NX * NY)); b[i] = f * (1 + Math.sin(x * 0.55 + ph[0] + y * 0.2) * Math.sin(y * 0.4 + ph[1]) * Math.sin(z * 0.6 + ph[2] + x * 0.23)); } return b; };

  // Cartes de trajets : vers le haut (plusieurs départs possibles), vers le bas pour les câbles qui pendent
  const haut = [], etageH = NY - 2, etageB = 1, V = mode === "noeud" ? 3 : 5;
  for (let v = 0; v < V; v++) {
    let src;
    if (mode === "noeud") src = [cellule([NOEUD[0], NOEUD[1] - 0.12, NOEUD[2]])];
    else { src = []; const cx = (v / (V - 1) - 0.5) * 2.5 + (rnd() - 0.5) * 0.3, cz = -0.55 + (rnd() - 0.5) * 0.9; for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (x * x + z * z < 10) src.push(cellule([cx + x * G.h, G.o[1] + etageH * G.h, cz + z * G.h])); }
    propager(cout, src, bruiter(0.7)); haut.push({ d: dist.slice(), par: parent.slice() });
  }
  const bas = []; { const src = []; for (let x = 6; x < NX - 6; x++) for (let z = 6; z < NZ - 6; z++) src.push(x + NX * (etageB + NY * z)); propager(cout, src, bruiter(0.5)); bas.push({ d: dist.slice(), par: parent.slice() }); }
  const bruitV = bruiter(1);

  // Prises possibles au dos d'une télé : celles dont la sortie n'est pas bouchée par une voisine
  const prises = C.map((c, i) => {
    const { w, h, d } = c.T, l = [];
    for (const [x, y] of [[-0.17, -0.2], [0.17, -0.2], [0, -0.22], [-0.18, 0], [0.18, 0], [0, 0.05], [-0.15, 0.16], [0.15, 0.16]]) l.push({ a: [x * w, y * h, -d / 2 - 0.002], n: [0, 0, -1] });
    for (const s of [-1, 1]) l.push({ a: [s * w * 0.3, -h * 0.05, -d * 0.4], n: [s * 0.8, 0, -0.6] }, { a: [s * w * 0.1, s > 0 ? h * 0.27 : -h * 0.35, -d * 0.4], n: [0, s * 0.8, -0.6] });
    return l.map((q) => ({ ...q, b: q.a.map((v, k) => v + q.n[k] * 0.055), pris: 0, ordre: rnd() })).filter((q) => { const b = local(c, q.b), b2 = local(c, q.a.map((v, k) => v + q.n[k] * 0.1)); return !C.some((o, j) => j !== i && (dedans(o, ...b, 0.024) || dedans(o, ...b2, 0.02))) && libreProche(cout, b2) >= 0; }).sort((a, b) => a.ordre - b.ordre);
  });
  const prendre = (i, evite) => { const l = prises[i].filter((q) => q !== evite); if (!l.length) return null; l.sort((a, b) => a.pris - b.pris); return l[0]; };

  const cables = [];
  const deborde = (pts, m = 0.004, fin = pts.length) => { // points (et milieux) dans une coque
    for (let i = 2; i < fin; i++) for (let k = 0; k < 3; k++) { const f = k / 3, a = pts[i - 1], b = pts[i]; if (i === 2 && k < 2) continue; const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f; for (const c of C) if (dedans(c, x, y, z, m)) return true; }
    return false;
  };
  // Nombre de points qui passent devant l'écran d'une télé (vu à peu près de face)
  const devant = (pts) => { let n = 0; for (const p of pts) for (const c of C) { const x = p[0] - c.p[0], y = p[1] - c.p[1], z = p[2] - c.p[2]; if (z < 0 || z > 1.6) continue; const A = c.A, E = c.T.ecran, g = x * A[2][0] + y * A[2][1] + z * A[2][2] - c.T.d / 2; if (g < 0) continue; const a = x * A[0][0] + y * A[0][1] - E.x, b = x * A[1][0] + y * A[1][1] + z * 0.12 - E.y; if (Math.abs(a) < E.w * 0.5 && Math.abs(b) < E.h * 0.5) { n++; break; } } return n; };
  function poser(chemin, o) {
    // Tend le chemin de la grille contre les coques, mesure sa longueur, puis lui donne son mou
    const n0 = Math.max(10, Math.min(PMAX, Math.ceil(redecouper(chemin, 2).longueur / 0.09)));
    let P = redecouper(chemin, n0).pts; const fixeFin = o.vers !== "pend";
    for (let it = 0; it < 70; it++) {
      for (let i = 2; i < P.length - (fixeFin ? (o.vers === "voisine" ? 2 : 1) : 1); i++) {
        const p = P[i], a = P[i - 1], b = P[i + 1]; for (let k = 0; k < 3; k++) p[k] += ((a[k] + b[k]) / 2 - p[k]) * 0.75;
        for (const c of C) if (ecarter(c, p[0], p[1], p[2], MARGE)) { p[0] += sortie[0]; p[1] += sortie[1]; p[2] += sortie[2]; }
      }
    }
    const L = redecouper(P, 2).longueur * o.mou, n = Math.max(10, Math.min(PMAX, Math.ceil(L / PAS_CORDE)));
    P = redecouper(P, n).pts;
    const c = { ...o, n, l: L / (n - 1), pos: new Float32Array(n * 3), av: new Float32Array(n * 3), proches: [] };
    P.forEach((p, i) => { c.pos.set(p, i * 3); });
    c.av.set(c.pos); voisinage(c);
    for (let i = 0; i < 110; i++) avancer(c, 0.9, 5, 0, 0);
    return c;
  }
  const lire = (c) => Array.from({ length: c.n }, (_, i) => [c.pos[i * 3], c.pos[i * 3 + 1], c.pos[i * 3 + 2]]);

  function voisinage(c) {
    c.proches.length = 0;
    for (const t of C) { const R = (t.R + 0.3) ** 2; for (let i = 0; i < c.n; i += 2) { const x = c.pos[i * 3] - t.p[0], y = c.pos[i * 3 + 1] - t.p[1], z = c.pos[i * 3 + 2] - t.p[2]; if (x * x + y * y + z * z < R) { c.proches.push(t); break; } } }
  }
  function bouts(c) {
    const P = c.pos, t = C[c.i]; P.set(local(t, c.qi.a), 0); P.set(local(t, c.qi.b), 3);
    if (c.vers === "voisine") { const u = C[c.j]; P.set(local(u, c.qj.a), (c.n - 1) * 3); P.set(local(u, c.qj.b), (c.n - 2) * 3); }
    else if (c.vers === "haut") P.set(c.ancre, (c.n - 1) * 3);
  }
  // Un pas de corde : inertie, gravité, longueur, raideur, liens, contacts
  function avancer(c, amorti, iter, vx, vz) {
    const P = c.pos, Q = c.av, n = c.n, i0 = 2, i1 = c.vers === "voisine" ? n - 2 : c.vers === "haut" ? n - 1 : n, l = c.l, r = TYPES[c.type].raide, g = -0.0016;
    for (let i = i0 * 3; i < i1 * 3; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      P[i] = x + (x - Q[i]) * amorti + vx; P[i + 1] = y + (y - Q[i + 1]) * amorti + g; P[i + 2] = z + (z - Q[i + 2]) * amorti + vz;
      Q[i] = x; Q[i + 1] = y; Q[i + 2] = z;
    }
    bouts(c);
    for (let it = 0; it < iter; it++) {
      for (let k = 0; k < n - 1; k++) { // alterne le sens, sinon la tension se propage mal
        const i = (it & 1 ? n - 2 - k : k), a = i * 3, b = a + 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const wa = i >= i0 && i < i1 ? 1 : 0, wb = i + 1 >= i0 && i + 1 < i1 ? 1 : 0; if (!wa && !wb) continue;
        const e = (d - l) / d / (wa + wb) * (d > l ? 1 : 0.5);
        if (wa) { P[a] += dx * e; P[a + 1] += dy * e; P[a + 2] += dz * e; } if (wb) { P[b] -= dx * e; P[b + 1] -= dy * e; P[b + 2] -= dz * e; }
      }
      for (let i = 1; i < n - 1; i++) { // raideur : le milieu revient vers la corde de ses voisins
        const a = (i - 1) * 3, m = i * 3, b = (i + 1) * 3, ex = (P[a] + P[b]) / 2 - P[m], ey = (P[a + 1] + P[b + 1]) / 2 - P[m + 1], ez = (P[a + 2] + P[b + 2]) / 2 - P[m + 2], s = r * 0.5;
        if (i >= i0 && i < i1) { P[m] += ex * s; P[m + 1] += ey * s; P[m + 2] += ez * s; }
        if (i - 1 >= i0) { P[a] -= ex * s * 0.5; P[a + 1] -= ey * s * 0.5; P[a + 2] -= ez * s * 0.5; }
        if (i + 1 < i1) { P[b] -= ex * s * 0.5; P[b + 1] -= ey * s * 0.5; P[b + 2] -= ez * s * 0.5; }
      }
      if (c.liens) for (const k of c.liens) { const i = k.i * 3; for (let e = 0; e < 3; e++) P[i + e] += (k.g.c[e] + k.o[e] - P[i + e]) * 0.6; }
      if (it === iter - 1 || it === iter - 3) for (let i = i0; i < i1; i++) {
        const a = i * 3;
        for (const t of c.proches) {
          if (ecarter(t, P[a], P[a + 1], P[a + 2], MARGE)) { P[a] += sortie[0]; P[a + 1] += sortie[1]; P[a + 2] += sortie[2]; Q[a] += (P[a] - Q[a]) * 0.6; Q[a + 1] += (P[a + 1] - Q[a + 1]) * 0.6; Q[a + 2] += (P[a + 2] - Q[a + 2]) * 0.6; }
          if (i > i0) { const b = a - 3; if (ecarter(t, (P[a] + P[b]) / 2, (P[a + 1] + P[b + 1]) / 2, (P[a + 2] + P[b + 2]) / 2, MARGE * 0.7)) { P[a] += sortie[0]; P[a + 1] += sortie[1]; P[a + 2] += sortie[2]; P[b] += sortie[0]; P[b + 1] += sortie[1]; P[b + 2] += sortie[2]; } }
        }
      }
    }
  }

  const couleur = () => (rnd() < 0.05 ? SALE : COULEURS[Math.floor(rnd() ** 1.35 * COULEURS.length)]);
  let numero = 0;
  function tenter(i, vers, type, mou = 0) {
    for (let essai = 0; essai < 6; essai++) {
      const qi = prendre(i); if (!qi) return false; const c = C[i], dep = local(c, qi.a), dep2 = local(c, qi.b), o = { i, qi, vers, type, coul: couleur(), num: numero };
      let ch;
      if (vers === "haut") {
        const s = libreProche(cout, local(c, qi.a.map((v, k) => v + qi.n[k] * 0.1)));
        // La carte la moins chère d'habitude, une autre au hasard sinon : les câbles se croisent
        const cartes = haut.map((m, k) => [m.d[s] * (0.8 + rnd() * 0.55), k]).sort((a, b) => a[0] - b[0]); if (!(cartes[0][0] < Infinity)) { qi.pris += 5; continue; }
        const l = remonterChemin(haut[cartes[essai % cartes.length][1]].par, s), f = l[l.length - 1];
        if (mode === "noeud") { const a = numero * 2.4, r = 0.014 + 0.0085 * Math.sqrt(numero); o.ancre = [NOEUD[0] + Math.cos(a) * r, NOEUD[1] - 0.03, NOEUD[2] + Math.sin(a) * r]; }
        else { const k = rnd() < 0.3 ? 2.6 : 1.1; o.ancre = [Math.max(-2, Math.min(2, f[0] + (rnd() - 0.5) * k)), PLAFOND, f[2] + (rnd() - 0.5) * 0.7]; } // les montants se croisent
        ch = [dep, dep2, ...l, o.ancre]; o.mou = type === "secteur" ? 1.004 + rnd() * 0.012 : 1.015 + rnd() ** 2 * 0.13;
      } else if (vers === "pend") {
        const s = libreProche(cout, local(c, qi.a.map((v, k) => v + qi.n[k] * 0.1))); if (!(bas[0].d[s] < Infinity)) { qi.pris += 5; continue; }
        const l = remonterChemin(bas[0].par, s), max = Math.ceil((c.p[1] + 1.35 + 0.12 + rnd() ** 1.6 * 0.8) / G.h); ch = [dep, dep2, ...l.slice(0, Math.max(5, Math.min(max, 26)))]; o.mou = 1;
      } else {
        const pr = C.map((t, j) => [Math.hypot(...t.p.map((v, k) => v - c.p[k])) * (0.6 + rnd()), j]).filter(([d, j]) => j !== i && d < 1.5 && prises[j].length).sort((a, b) => a[0] - b[0])[0]; if (!pr) return false;
        o.j = pr[1]; o.qj = prendre(o.j); const t = C[o.j], a = libreProche(cout, local(c, qi.a.map((v, k) => v + qi.n[k] * 0.1))), b = libreProche(cout, local(t, o.qj.a.map((v, k) => v + o.qj.n[k] * 0.1)));
        propager(cout, [b], bruitV, a); if (!(dist[a] < Infinity)) { o.qj.pris += 5; qi.pris += 5; continue; }
        ch = [dep, dep2, ...remonterChemin(parent, a), local(t, o.qj.b), local(t, o.qj.a)]; o.mou = type === "spirale" ? 1.05 : mou || 1.08 + rnd() * 0.75;
      }
      const k = poser(ch, o), pts = lire(k), fin = vers === "voisine" ? k.n - 1 : k.n;
      if (deborde(pts, 0.004, fin) || pts.some((p) => p[1] < -2.35) || devant(pts) > (essai < 3 ? 1 : essai < 5 ? 3 : vers === "haut" && type === "secteur" ? 99 : 3)) { qi.pris += 1.5; if (o.qj) o.qj.pris++; continue; }
      qi.pris++; if (o.qj) o.qj.pris++; numero++; cables.push(k); return true;
    }
    return false;
  }

  const autres = ["gaine", "coaxial", "tresse", "torsade", "nappe", "secteur", "coaxial", "torsade"]; let spirales = 0;
  C.forEach((c, i) => {
    tenter(i, "haut", "secteur") || tenter(i, "haut", "coaxial") || tenter(i, "voisine", "secteur");
    const u = rnd(), extra = u < 0.2 ? 0 : u < 0.55 ? 1 : u < 0.86 ? 2 : 3;
    for (let k = 0; k < extra; k++) {
      const v = rnd(), type = autres[Math.floor(rnd() * autres.length)];
      if (v < 0.4) tenter(i, "haut", type);
      else if (v < 0.82) { const sp = spirales < 2 && rnd() < 0.2; if (tenter(i, "voisine", sp ? "spirale" : type) && sp) spirales++; }
      else tenter(i, "pend", type === "gaine" ? "secteur" : type);
    }
  });
  for (const { i } of C.map((c, i) => ({ y: c.p[1], i })).sort((a, b) => a.y - b.y).slice(0, Math.max(2, Math.round(C.length / 7)))) tenter(i, "pend", rnd() < 0.6 ? "secteur" : "torsade");

  // Boucles molles sous la grappe et sur les côtés, là où elles ne cachent aucun écran
  C.map((c, i) => ({ v: c.p[1] - Math.abs(c.p[0]) * 0.7 + rnd() * 0.4, i })).sort((a, b) => a.v - b.v).slice(0, Math.max(3, Math.round(C.length * 0.36))).forEach(({ i }) => tenter(i, "voisine", ["torsade", "tresse", "coaxial", "nappe", "secteur"][Math.floor(rnd() * 5)], 1.4 + rnd() * 1.1));

  // ---------- Colliers : des câbles voisins attachés par paquets, qui s'enroulent d'un collier au suivant ----------
  const colliers = [], montants = cables.filter((c) => c.vers === "haut");
  const indexA = (c, y) => { for (let i = c.n - 2; i > 4; i--) if (c.pos[i * 3 + 1] <= y) return i; return -1; };
  const nbC = Math.max(1, Math.round(montants.length / (mode === "noeud" ? 9 : 6)));
  const libres = new Set(montants);
  for (let k = 0; k < nbC; k++) {
    const l = [...libres]; if (l.length < 3) break;
    const y0 = sommet + 0.16 + rnd() * 0.45, chef = l[Math.floor(rnd() * l.length)], i0 = indexA(chef, y0); if (i0 < 0) continue;
    const ou = (c) => { const i = indexA(c, y0); return i < 0 ? null : [c.pos[i * 3], c.pos[i * 3 + 1], c.pos[i * 3 + 2]]; }, r = ou(chef);
    const g = l.map((c) => { const p = ou(c); return [p ? Math.hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2]) : 9, c]; }).filter(([d]) => d < 0.42).sort((a, b) => a[0] - b[0]).slice(0, 3 + Math.floor(rnd() * 4)).map((x) => x[1]);
    if (g.length < 2) continue; g.forEach((c) => libres.delete(c));
    const tour = rnd() * 6, sens = rnd() < 0.5 ? -1 : 1, hauts = mode === "noeud" ? [y0] : [y0, y0 + 0.32 + rnd() * 0.25, y0 + 0.95 + rnd() * 0.3];
    hauts.forEach((y, m) => {
      const mem = g.map((c) => ({ c, i: indexA(c, y) })).filter((x) => x.i > 4 && x.i < x.c.n - 3); if (mem.length < 2) return;
      const G2 = { c: [0, 0, 0], dir: [0, 1, 0], r: 0.0115 * Math.sqrt(mem.length) + 0.009, mem };
      mem.forEach((x, q) => { const a = tour + sens * m * 2.2 + q / mem.length * 6.283, e = mem.length > 2 ? G2.r * 0.72 : 0.011; (x.c.liens ||= []).push({ i: x.i, g: G2, o: [Math.cos(a) * e, 0, Math.sin(a) * e] }); });
      colliers.push(G2);
    });
  }
  const centrer = () => { for (const g of colliers) { g.c.fill(0); g.dir.fill(0); for (const { c, i } of g.mem) for (let k = 0; k < 3; k++) { g.c[k] += c.pos[i * 3 + k] / g.mem.length; g.dir[k] += c.pos[(i + 1) * 3 + k] - c.pos[(i - 1) * 3 + k]; } const l = Math.hypot(...g.dir) || 1; for (let k = 0; k < 3; k++) g.dir[k] /= l; } };
  for (let i = 0; i < 130; i++) { centrer(); for (const c of cables) if (c.liens) avancer(c, 0.9, 5, 0, 0); if (i % 30 === 0) cables.forEach(voisinage); }
  for (const c of cables) { c.av.set(c.pos); c.repos = c.pos.slice(); c.coince = 0; }

  let tour = 0, t = 0;
  return {
    cables, colliers, coques: C,
    // poses : position et axes courants de chaque télé ; vent : 0 à 3 ; rot : rotation de la grappe pendant ce pas
    pas(dt, vent, rot) {
      t += dt; centrer(); const k = tour++ % 12;
      // Un câble resté coincé à travers une télé (après une grosse secousse) reprend son tracé de repos
      if (cables.length) { const c = cables[tour % cables.length]; c.coince = deborde(lire(c), -0.004, c.vers === "voisine" ? c.n - 1 : c.n) ? c.coince + 1 : 0; if (c.coince > 1) { c.pos.set(c.repos); c.av.set(c.repos); c.coince = 0; } }
      cables.forEach((c, m) => {
        if (m % 12 === k) voisinage(c);
        const f = c.vers === "pend" ? 1 : 0.4, w = vent * 0.00007 * f, zm = c.pos[(c.n >> 1) * 3 + 2], xm = c.pos[(c.n >> 1) * 3];
        avancer(c, 0.965, 5, Math.sin(t * 0.8 + c.num * 1.7) * w - rot * zm * 0.02, Math.cos(t * 0.63 + c.num) * w + rot * xm * 0.02);
      });
    },
    // Points d'un câble qui traversent une coque réelle (contrôle)
    traversees() { return cables.filter((c) => deborde(lire(c), -0.004, c.vers === "voisine" ? c.n - 1 : c.n)).length; },
  };
}
