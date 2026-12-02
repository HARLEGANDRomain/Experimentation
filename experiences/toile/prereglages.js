// Préréglages de toile. Chaque fil posé est enregistré dans l'ordre où une araignée
// le tisserait (amarres, cadre, rayons, moyeu, spirale gluante de l'extérieur vers
// l'intérieur), ce qui permet de rejouer la construction.

import { TYPE, JAMAIS } from "./physique.js";

const AMARRE = 24; // les longues amarres ont des segments plus longs (plus raides)
const DUREES = { cadre: 1.8, rayons: 2.6, moyeu: 0.6, spirale: 7, chaos: 7, pieges: 1.5 };

function alea(graine) {
  let s = graine >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const PREREGLAGES = {
  orbe: {
    nom: "Orbe",
    construire(T, D, W, H, rec) {
      const R = Math.min(W * 0.36, H * 0.34);
      return [orbe(T, D, rec, { cx: W * 0.5, cy: H * 0.43, R, radiaux: 30, cadre: 6, asym: 0.15, graine: 11, groupe: 0 })];
    },
  },
  secteur: {
    nom: "Secteur ouvert",
    construire(T, D, W, H, rec) {
      const R = Math.min(W * 0.32, H * 0.3);
      return [orbe(T, D, rec, { cx: W * 0.5, cy: H * 0.4, R, radiaux: 26, cadre: 5, asym: 0.35, graine: 4, groupe: 0, secteur: -Math.PI * 0.32 })];
    },
  },
  deux: {
    nom: "Deux orbes",
    construire(T, D, W, H, rec) {
      const large = W > H;
      const R = large ? Math.min(W * 0.2, H * 0.26) : Math.min(W * 0.34, H * 0.17);
      const a = orbe(T, D, rec, { cx: large ? W * 0.3 : W * 0.5, cy: large ? H * 0.42 : H * 0.28, R, radiaux: 22, cadre: 5, asym: 0.2, graine: 21, groupe: 0 });
      const b = orbe(T, D, rec, { cx: large ? W * 0.68 : W * 0.5, cy: large ? H * 0.5 : H * 0.66, R: R * 0.85, radiaux: 20, cadre: 5, asym: 0.2, graine: 8, groupe: 1 });
      return [a, b];
    },
  },
  chaos: {
    nom: "Toile chaotique",
    construire(T, D, W, H, rec) { return [chaotique(T, D, rec, W, H)]; },
  },
};

function enregistrer(rec, f, phase, groupe) { rec.push({ ...f, phase, groupe }); return f; }

function orbe(T, D, rec, o) {
  const r = alea(o.graine);
  const { cx, cy, R } = o;
  const M = o.radiaux, nC = o.cadre;
  const rot = r() * Math.PI * 2;
  const g = o.groupe;

  // Moyeu (figé jusqu'à la fin de la construction)
  const moyeu = T.particule(cx, cy, false);
  const noeuds = [moyeu];

  // Amarres et cadre
  const V = [];
  for (let k = 0; k < nC; k++) {
    const ang = rot + (k + (r() - 0.5) * 0.35) * Math.PI * 2 / nC;
    const rr = R * (0.92 + r() * 0.22) * (1 + o.asym * Math.max(0, Math.sin(ang)));
    const centre = D.rayon(cx, cy, ang);
    if (centre.d < rr * 1.12) { V.push(T.particule(centre.x, centre.y, true)); continue; }
    // le coin du cadre s'amarre au support le plus proche dans sa direction (amarres courtes)
    const vx = cx + Math.cos(ang) * rr, vy = cy + Math.sin(ang) * rr;
    let hit = null;
    for (let e = -5; e <= 5; e++) { const h = D.rayon(vx, vy, ang + e * 0.12); if (!hit || h.d < hit.d) hit = h; }
    const pin = T.particule(hit.x, hit.y, true);
    const v = T.particule(vx, vy, false);
    noeuds.push(v);
    enregistrer(rec, T.fil(pin, v, TYPE.SEC, AMARRE), "cadre", g);
    V.push(v);
  }
  const bords = [];
  for (let k = 0; k < nC; k++) {
    const a = V[k], b = V[(k + 1) % nC];
    const ax = T.x[a], ay = T.y[a], bx = T.x[b], by = T.y[b];
    bords.push({ ax, ay, bx, by, f: enregistrer(rec, T.fil(a, b, TYPE.SEC), "cadre", g) });
  }

  // Rayons : on calcule d'abord où la spirale croise chaque rayon
  const rIn = R * 0.17, ecart = Math.max(7, R / 19);
  const rH = [R * 0.05, R * 0.1];
  const sautes = new Set(); // segments de spirale absents (secteur ouvert)
  let mSecteur = -1;
  if (o.secteur !== undefined) {
    let a = ((o.secteur - rot) / (Math.PI * 2 / M)) % M; if (a < 0) a += M;
    mSecteur = Math.floor(a);
    sautes.add(mSecteur); sautes.add((mSecteur + 1) % M);
  }
  const croisements = [];
  const rayons = [];
  for (let m = 0; m < M; m++) {
    const ang = rot + (m + (r() - 0.5) * 0.25) * Math.PI * 2 / M;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    // intersection avec le cadre
    let best = null;
    for (const b of bords) {
      const sx = b.bx - b.ax, sy = b.by - b.ay, den = dx * sy - dy * sx;
      if (Math.abs(den) < 1e-9) continue;
      const qx = b.ax - cx, qy = b.ay - cy;
      const t = (qx * sy - qy * sx) / den, u = (qx * dy - qy * dx) / den;
      if (t > 0 && u >= 0 && u <= 1 && (!best || t < best.t)) best = { t, u, b };
    }
    if (!best) { croisements.push(new Map()); continue; }
    const parts = best.b.f.parts;
    const fin = parts[Math.round(best.u * (parts.length - 1))];
    const L = Math.hypot(T.x[fin] - cx, T.y[fin] - cy);
    const rayonsCroises = new Map();
    const interieur = mSecteur >= 0 && m === (mSecteur + 1) % M;
    if (!interieur) for (let j = 0; ; j++) {
      const rs = rIn + ecart * (j + m / M);
      if (rs > L * 0.9) break;
      rayonsCroises.set(j, rs);
    }
    rayons.push({ m, dx, dy, fin, L, rayonsCroises });
    croisements.push(new Map());
  }

  // Rayons posés dans un ordre mélangé, comme le fait l'araignée
  const ordre = rayons.slice().sort(() => r() - 0.5);
  const anneaux = [[], []];
  for (const ry of ordre) {
    let prev = moyeu;
    const etapes = [...rH.map((rr, i) => ({ rr, anneau: i })), ...[...ry.rayonsCroises].map(([j, rr]) => ({ rr, j }))];
    for (const e of etapes) {
      const p = T.particule(cx + ry.dx * e.rr, cy + ry.dy * e.rr, false);
      enregistrer(rec, T.fil(prev, p, TYPE.SEC), "rayons", g);
      if (e.anneau !== undefined) anneaux[e.anneau][ry.m] = p;
      else croisements[ry.m].set(e.j, p);
      prev = p;
    }
    enregistrer(rec, T.fil(prev, ry.fin, TYPE.SEC), "rayons", g);
  }
  // Petit maillage du moyeu
  for (const an of anneaux) for (let m = 0; m < M; m++) {
    const a = an[m], b = an[(m + 1) % M];
    if (a !== undefined && b !== undefined) enregistrer(rec, T.fil(a, b, TYPE.SEC), "moyeu", g);
  }

  // Spirale de capture, de l'extérieur vers l'intérieur
  let gMax = 0;
  for (const c of croisements) for (const j of c.keys()) gMax = Math.max(gMax, (j + 1) * M);
  for (let gi = gMax; gi >= 0; gi--) {
    const m = gi % M, j = Math.floor(gi / M);
    const m2 = (gi + 1) % M, j2 = Math.floor((gi + 1) / M);
    if (sautes.has(m)) continue;
    const a = croisements[m]?.get(j), b = croisements[m2]?.get(j2);
    if (a === undefined || b === undefined) continue;
    enregistrer(rec, T.fil(a, b, TYPE.GLU), "spirale", g);
  }

  // Fil de signal à travers le secteur ouvert, jusqu'à la retraite de l'araignée
  if (mSecteur >= 0) {
    const ang = rot + (mSecteur + 1) * Math.PI * 2 / M;
    const hit = D.rayon(cx, cy, ang);
    const pin = T.particule(hit.x, hit.y, true);
    enregistrer(rec, T.fil(moyeu, pin, TYPE.SEC), "moyeu", g);
  }
  return { moyeu, noeuds };
}

function chaotique(T, D, rec, W, H) {
  const r = alea(5);
  const cx = W * 0.5, cy = H * 0.36, Rx = Math.min(W * 0.38, H * 0.4), Ry = H * 0.26;
  const jonctions = [];
  const noeuds = [];
  for (let i = 0; i < 22; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    const p = T.particule(cx + Math.cos(a) * Rx * d, cy + Math.sin(a) * Ry * d, false);
    jonctions.push(p); noeuds.push(p);
  }
  // Amarres vers les branches et les bords
  for (const p of jonctions) {
    for (let k = 0; k < 1 + (r() < 0.5); k++) {
      const hit = D.rayon(T.x[p], T.y[p], r() * Math.PI * 2);
      if (hit.d > Math.max(W, H) * 0.55) continue;
      enregistrer(rec, T.fil(T.particule(hit.x, hit.y, true), p, TYPE.SEC, AMARRE), "chaos", 0);
    }
  }
  // Fils entre jonctions voisines
  for (const p of jonctions) {
    const voisins = jonctions.filter(q => q !== p).sort((a, b) => dist(T, p, a) - dist(T, p, b));
    for (let k = 0; k < 3; k++) {
      const q = voisins[k + Math.floor(r() * 3)];
      if (q !== undefined && p < q) enregistrer(rec, T.fil(p, q, TYPE.SEC), "chaos", 0);
    }
  }
  // Quelques fils posés sur d'autres fils, pour l'enchevêtrement
  for (let i = 0; i < 26; i++) {
    const f = rec[Math.floor(r() * rec.length)], f2 = rec[Math.floor(r() * rec.length)];
    if (!f || !f2 || f === f2) continue;
    const a = f.parts[1 + Math.floor(r() * Math.max(1, f.parts.length - 2))];
    const b = f2.parts[1 + Math.floor(r() * Math.max(1, f2.parts.length - 2))];
    if (a === undefined || b === undefined || a === b || dist(T, a, b) < 30) continue;
    enregistrer(rec, T.fil(a, b, TYPE.SEC), "chaos", 0);
  }
  // Fils pièges qui descendent vers le sol, gluants à leur base
  for (let i = 0; i < 9; i++) {
    const p = jonctions[Math.floor(r() * jonctions.length)];
    const hit = D.rayon(T.x[p], T.y[p], Math.PI / 2 + (r() - 0.5) * 0.25);
    enregistrer(rec, T.fil(p, T.particule(hit.x, hit.y, true), TYPE.GLU), "pieges", 0);
  }
  return { moyeu: jonctions[0], noeuds };
}

function dist(T, a, b) { return Math.hypot(T.x[a] - T.x[b], T.y[a] - T.y[b]); }

// Construit un préréglage. Si `anime`, chaque fil reçoit une date de naissance.
export function chargerPrereglage(cle, T, D, W, H, anime) {
  T.vider();
  T.W = W; T.H = H;
  const rec = [];
  const res = PREREGLAGES[cle].construire(T, D, W, H, rec);
  T.moyeu = res[0].moyeu;
  if (!anime) { T.version++; return; }

  for (let i = 0; i < T.n; i++) T.naiss[i] = JAMAIS;
  for (let c = 0; c < T.m; c++) T.cnaiss[c] = JAMAIS;
  // Longueur totale de chaque phase, pour lui donner une durée fixe
  const totaux = new Map(), cle2 = (f) => f.groupe + ":" + f.phase;
  for (const f of rec) totaux.set(cle2(f), (totaux.get(cle2(f)) || 0) + f.len);
  const echelle = res.length > 1 ? 0.65 : 1;
  let t = 0.4;
  const trajet = [];
  for (const f of rec) {
    const dur = DUREES[f.phase] * echelle * f.len / totaux.get(cle2(f));
    const n = f.parts.length - 1;
    // Le fil apparaît progressivement, mais ses points restent figés jusqu'à ce qu'il
    // soit posé d'un bout à l'autre (sinon la tension le ferait se rétracter en cours de route).
    for (let k = 0; k <= n; k++) {
      const p = f.parts[k], tp = t + dur * k / n;
      if (t + dur < T.naiss[p]) T.naiss[p] = t + dur;
      if (k > 0) T.cnaiss[f.cons[k - 1]] = tp;
      trajet.push(tp, p);
    }
    t += dur;
  }
  // Pendant le tissage, toute la toile reste figée à sa place : les fils apparaissent un à un
  // exactement où l'araignée les pose. La physique démarre d'un coup à la fin, quand la
  // toile est complète (une toile à moitié finie, simulée, se déforme dans tous les sens).
  for (let i = 0; i < T.n; i++) T.naiss[i] = t;
  T.trajet = trajet;
  T.finConstruction = t;
  T.version++;
}
