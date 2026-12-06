// Générateurs de formes, à l'échelle unité (environ [-1, 1]).
// Contours 2D : n points répartis à pas constant sur le tracé, dans le sens trigonométrique.
// Nuages 3D : n points sur une surface (ou dans un volume), triés pour que deux nuages
// consécutifs se correspondent (bandes de latitude, puis longitude).

const TAU = Math.PI * 2;

export function alea(graine) {
  let s = graine >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(TAU * r()); }

// ---------- Contours 2D ----------
export const CONTOURS = {
  cercle: { nom: "Cercle", f: (t) => [Math.cos(t), Math.sin(t)] },
  carre: { nom: "Carré", poly: [[0.82, 0], [0.82, 0.82], [-0.82, 0.82], [-0.82, -0.82], [0.82, -0.82]] },
  triangle: { nom: "Triangle", poly: [90, 210, 330].map((a) => [Math.cos(a * Math.PI / 180) * 1.05, Math.sin(a * Math.PI / 180) * 1.05 - 0.14]) },
  etoile: { nom: "Étoile", poly: Array.from({ length: 10 }, (_, k) => { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.42 : 1.02; return [Math.cos(a) * r, Math.sin(a) * r - 0.06]; }) },
  coeur: { nom: "Cœur", f: (t) => { const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); return [x / 16.5, y / 16.5 + 0.12]; } },
  fleur: { nom: "Fleur", f: (t) => { const r = 0.68 + 0.3 * Math.cos(6 * t); return [Math.cos(t) * r, Math.sin(t) * r]; } },
  infini: { nom: "Infini", f: (t) => { const d = 1 + Math.sin(t) ** 2; return [1.15 * Math.cos(t) / d, 1.15 * Math.sin(t) * Math.cos(t) / d]; } },
  hasard: { nom: "Hasard", hasard: true },
};

function tracerDense(def, graine) {
  const pts = [];
  if (def.poly) {
    const P = def.poly;
    for (let k = 0; k < P.length; k++) {
      const [x0, y0] = P[k], [x1, y1] = P[(k + 1) % P.length];
      for (let j = 0; j < 60; j++) pts.push([x0 + (x1 - x0) * j / 60, y0 + (y1 - y0) * j / 60]);
    }
  } else if (def.hasard) {
    // Forme organique : quelques harmoniques tirées au hasard
    const r = alea(graine), h = [];
    for (let k = 2; k <= 6; k++) h.push([k, (r() - 0.5) * 0.5 / (k * 0.6), r() * TAU]);
    for (let j = 0; j < 720; j++) {
      const t = j / 720 * TAU;
      let rr = 0.78; for (const [k, a, p] of h) rr += a * Math.cos(k * t + p);
      pts.push([Math.cos(t) * rr, Math.sin(t) * rr]);
    }
  } else {
    for (let j = 0; j < 720; j++) pts.push(def.f(j / 720 * TAU));
  }
  return pts;
}

export function contour(cle, n, graine = 1) {
  const dense = tracerDense(CONTOURS[cle], graine);
  const m = dense.length, cum = new Float64Array(m + 1);
  for (let k = 0; k < m; k++) {
    const [x0, y0] = dense[k], [x1, y1] = dense[(k + 1) % m];
    cum[k + 1] = cum[k] + Math.hypot(x1 - x0, y1 - y0);
  }
  const L = cum[m], out = new Float32Array(n * 3);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = (i / n) * L;
    while (cum[k + 1] < s) k++;
    const u = (s - cum[k]) / (cum[k + 1] - cum[k] || 1);
    const [x0, y0] = dense[k], [x1, y1] = dense[(k + 1) % m];
    out[i * 3] = x0 + (x1 - x0) * u; out[i * 3 + 1] = y0 + (y1 - y0) * u; out[i * 3 + 2] = 0;
  }
  return out;
}

// Décalage circulaire (et sens) de la cible qui minimise le trajet total depuis les positions actuelles.
export function aligner(actuel, cible, n) {
  let best = Infinity, bs = 0, bd = 1;
  const pas = n > 240 ? 2 : 1;
  for (const d of [1, -1]) for (let s = 0; s < n; s += pas) {
    let tot = 0;
    for (let i = 0; i < n && tot < best; i += 2) {
      const j = ((s + d * i) % n + n) % n;
      const dx = actuel[i * 3] - cible[j * 3], dy = actuel[i * 3 + 1] - cible[j * 3 + 1];
      tot += dx * dx + dy * dy;
    }
    if (tot < best) { best = tot; bs = s; bd = d; }
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const j = ((bs + bd * i) % n + n) % n;
    out[i * 3] = cible[j * 3]; out[i * 3 + 1] = cible[j * 3 + 1]; out[i * 3 + 2] = cible[j * 3 + 2];
  }
  return out;
}

// ---------- Nuages 3D ----------
export const NUAGES = {
  sphere: { nom: "Sphère" }, cube: { nom: "Cube" }, tore: { nom: "Tore" }, noeud: { nom: "Nœud" },
  helice: { nom: "Hélice" }, galaxie: { nom: "Galaxie" }, coeur: { nom: "Cœur" }, texte: { nom: "Texte" },
};

function genererBrut(cle, n, r, mot) {
  const P = new Float32Array(n * 3);
  const mettre = (i, x, y, z) => { P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; };
  if (cle === "sphere") {
    const g = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, rr = Math.sqrt(1 - y * y), a = g * i; mettre(i, Math.cos(a) * rr, y, Math.sin(a) * rr); }
  } else if (cle === "cube") {
    const c = 0.72;
    for (let i = 0; i < n; i++) {
      const f = Math.floor(r() * 6), a = (r() * 2 - 1) * c, b = (r() * 2 - 1) * c, s = f & 1 ? c : -c;
      if (f < 2) mettre(i, s, a, b); else if (f < 4) mettre(i, a, s, b); else mettre(i, a, b, s);
    }
  } else if (cle === "tore") {
    const R = 0.78, rr = 0.32;
    for (let i = 0; i < n; i++) {
      let u, v;
      do { u = r() * TAU; v = r() * TAU; } while (r() * (R + rr) > R + rr * Math.cos(v)); // densité uniforme
      mettre(i, (R + rr * Math.cos(v)) * Math.cos(u), rr * Math.sin(v), (R + rr * Math.cos(v)) * Math.sin(u));
    }
  } else if (cle === "noeud") {
    const c = (t) => [(2 + Math.cos(3 * t)) * Math.cos(2 * t) * 0.32, (2 + Math.cos(3 * t)) * Math.sin(2 * t) * 0.32, Math.sin(3 * t) * 0.36];
    for (let i = 0; i < n; i++) {
      const t = r() * TAU, [x, y, z] = c(t);
      const [x2, y2, z2] = c(t + 0.001), tx = x2 - x, ty = y2 - y, tz = z2 - z, tl = Math.hypot(tx, ty, tz);
      // vecteur aléatoire projeté perpendiculairement à la tangente : un tube
      let ax = gauss(r), ay = gauss(r), az = gauss(r);
      const d = (ax * tx + ay * ty + az * tz) / tl; ax -= d * tx / tl; ay -= d * ty / tl; az -= d * tz / tl;
      const al = Math.hypot(ax, ay, az) || 1, rt = 0.13;
      mettre(i, x + ax / al * rt, y + ay / al * rt, z + az / al * rt);
    }
  } else if (cle === "helice") {
    for (let i = 0; i < n; i++) {
      const t = r(), y = (t - 0.5) * 2.3, a = t * TAU * 2.2;
      if (r() < 0.78) {
        const brin = r() < 0.5 ? 0 : Math.PI, j = 0.03;
        mettre(i, Math.cos(a + brin) * 0.55 + gauss(r) * j, y + gauss(r) * j, Math.sin(a + brin) * 0.55 + gauss(r) * j);
      } else {
        // barreaux entre les deux brins
        const k = Math.round(t * 22) / 22, ak = k * TAU * 2.2, s = r() * 2 - 1;
        mettre(i, Math.cos(ak) * 0.55 * s, (k - 0.5) * 2.3, Math.sin(ak) * 0.55 * s);
      }
    }
  } else if (cle === "galaxie") {
    for (let i = 0; i < n; i++) {
      if (r() < 0.16) { mettre(i, gauss(r) * 0.12, gauss(r) * 0.08, gauss(r) * 0.12); continue; }
      const bras = Math.floor(r() * 3), d = Math.pow(r(), 0.7) * 1.15 + 0.06;
      const a = bras * TAU / 3 + d * 3.1 + gauss(r) * 0.22 / (d + 0.4);
      mettre(i, Math.cos(a) * d, gauss(r) * 0.045 * (1.3 - d), Math.sin(a) * d);
    }
  } else if (cle === "coeur") {
    // Coquille d'un cœur implicite : dedans, mais dehors une fois légèrement agrandi
    const f = (x, y, z) => { const a = x * x + 2.25 * z * z + y * y - 1; return a * a * a - x * x * y * y * y - 0.1125 * z * z * y * y * y; };
    let i = 0, essais = 0;
    while (i < n && essais < n * 400) {
      essais++;
      const x = (r() * 2 - 1) * 1.25, y = (r() * 2 - 1) * 1.3, z = (r() * 2 - 1) * 0.85;
      if (f(x, y, z) <= 0 && f(x * 1.07, y * 1.07, z * 1.07) > 0) { mettre(i, x * 0.86, y * 0.86 + 0.08, z * 0.86); i++; }
    }
    for (; i < n; i++) mettre(i, 0, 0, 0);
  } else if (cle === "texte") {
    const pts = echantillonTexte(mot || "Morph");
    for (let i = 0; i < n; i++) {
      const k = Math.floor(r() * pts.length / 2) * 2;
      mettre(i, pts[k] + (r() - 0.5) * 0.012, pts[k + 1] + (r() - 0.5) * 0.012, (r() - 0.5) * 0.18);
    }
  }
  return P;
}

let cacheTexte = { mot: "", pts: null };
function echantillonTexte(mot) {
  if (cacheTexte.mot === mot) return cacheTexte.pts;
  const c = document.createElement("canvas"), ctx = c.getContext("2d", { willReadFrequently: true });
  const T = 160;
  ctx.font = `italic 900 ${T}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  const w = Math.ceil(ctx.measureText(mot).width) + 40;
  c.width = w; c.height = T + 40;
  ctx.font = `italic 900 ${T}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  ctx.textBaseline = "middle"; ctx.fillStyle = "#fff";
  ctx.fillText(mot, 20, c.height / 2);
  const d = ctx.getImageData(0, 0, c.width, c.height).data, pts = [];
  const echelle = 2.5 / Math.max(w, c.height * 1.6);
  for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2)
    if (d[(y * c.width + x) * 4 + 3] > 128) pts.push((x - c.width / 2) * echelle, -(y - c.height / 2) * echelle);
  if (!pts.length) pts.push(0, 0);
  cacheTexte = { mot, pts };
  return pts;
}

export function nuage(cle, n, graine = 1, mot = "") {
  const P = genererBrut(cle, n, alea(graine), mot);
  return P;
}

// Ordonne un nuage pour que les particules voisines dans l'index soient voisines dans l'espace.
export function ordonner(P, n) {
  const bandes = Math.max(4, Math.round(Math.sqrt(n / 3))), cles = new Float64Array(n), idx = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const lat = Math.atan2(y, Math.hypot(x, z)) / Math.PI + 0.5, lon = (Math.atan2(z, x) / TAU + 0.5);
    const b = Math.min(bandes - 1, Math.floor(lat * bandes));
    cles[i] = b + (b & 1 ? 1 - lon : lon) * 0.999; // serpentin : bande paire dans un sens, impaire dans l'autre
    idx[i] = i;
  }
  idx.sort((a, b) => cles[a] - cles[b]);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const j = idx[i]; out[i * 3] = P[j * 3]; out[i * 3 + 1] = P[j * 3 + 1]; out[i * 3 + 2] = P[j * 3 + 2]; }
  return out;
}

export function melanger(P, n, r) {
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    for (let k = 0; k < 3; k++) { const t = P[i * 3 + k]; P[i * 3 + k] = P[j * 3 + k]; P[j * 3 + k] = t; }
  }
  return P;
}
