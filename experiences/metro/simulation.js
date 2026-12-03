// Réseau de métro : stations, lignes, rames et voyageurs.
// Les positions des stations sont stockées en coordonnées normalisées (u, v) dans une zone de l'écran,
// pour que la carte s'adapte quand la fenêtre change de taille.
//
// Itinéraires : pour chaque type de destination, on calcule par un parcours en largeur le nombre d'arrêts
// qui sépare chaque station de la station de ce type la plus proche. Un voyageur monte dans une rame
// si l'arrêt suivant le rapproche de sa destination, et descend dès que rester à bord ne le rapproche plus
// (arrivée, ou correspondance). Le nombre d'arrêts restant diminue à chaque trajet : pas de boucle sans fin.

export const TYPES = ["habitat", "bureaux", "parc", "sante", "monument"];
export const NOMS_TYPES = { habitat: "Habitat", bureaux: "Bureaux", parc: "Parc", sante: "Santé", monument: "Monument" };
export const COULEURS = ["#ff4b5c", "#ffa62b", "#ffd84a", "#33d17a", "#25c4e8", "#4f7dff", "#a66bff", "#ff62b5"];
const POIDS_TYPES = { habitat: 0.4, bureaux: 0.24, parc: 0.14, sante: 0.11, monument: 0.11 };

export const R_STATION = 11;
const ECART_LIGNES = 7;

export function tirerType(r = Math.random) {
  let x = r();
  for (const t of TYPES) { x -= POIDS_TYPES[t]; if (x <= 0) return t; }
  return "habitat";
}

// Tracé à 45° et 90° entre deux points : un bout droit, une diagonale, un bout droit (symétrique).
function trace(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, adx = Math.abs(dx), ady = Math.abs(dy);
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const pts = [{ x: a.x, y: a.y }];
  if (adx > ady) {
    const h = (adx - ady) / 2;
    pts.push({ x: a.x + sx * h, y: a.y }, { x: a.x + sx * (h + ady), y: b.y });
  } else {
    const h = (ady - adx) / 2;
    pts.push({ x: a.x, y: a.y + sy * h }, { x: b.x, y: a.y + sy * (h + adx) });
  }
  pts.push({ x: b.x, y: b.y });
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const p = out[out.length - 1];
    if (Math.abs(pts[i].x - p.x) + Math.abs(pts[i].y - p.y) > 0.01) out.push(pts[i]);
  }
  return out;
}

// Décalage latéral d'une polyligne (raccords en onglet), pour les lignes qui partagent un tronçon.
function decaler(pts, d) {
  if (!d || pts.length < 2) return pts;
  const n = pts.length, out = [];
  const norm = (p, q) => { const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1; return { x: -dy / l, y: dx / l }; };
  for (let i = 0; i < n; i++) {
    const n1 = i > 0 ? norm(pts[i - 1], pts[i]) : null, n2 = i < n - 1 ? norm(pts[i], pts[i + 1]) : null;
    let m = n1 && n2 ? { x: n1.x + n2.x, y: n1.y + n2.y } : n1 || n2;
    const l = Math.hypot(m.x, m.y) || 1; m = { x: m.x / l, y: m.y / l };
    const ref = n1 || n2, k = d / Math.max(0.35, m.x * ref.x + m.y * ref.y);
    out.push({ x: pts[i].x + m.x * k, y: pts[i].y + m.y * k });
  }
  return out;
}

function mesurer(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, cum, len: cum[cum.length - 1] };
}

export function pointSur(seg, d) {
  const { pts, cum, len } = seg;
  d = Math.max(0, Math.min(len, d));
  let i = 1;
  while (i < pts.length - 1 && cum[i] < d) i++;
  const a = pts[i - 1], b = pts[i], l = cum[i] - cum[i - 1] || 1, t = (d - cum[i - 1]) / l;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}

export function distSegment(px, py, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2));
  return Math.hypot(px - a.x - dx * t, py - a.y - dy * t);
}

export function dansPolygone(x, y, poly) {
  let dedans = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) dedans = !dedans;
  }
  return dedans;
}

export class Reseau {
  constructor() {
    this.stations = [];
    this.lignes = [];
    this.trains = [];
    this.id = 1;
    this.t = 0;
    this.params = { affluence: 1, croissance: true, capacite: 6, vitesse: 115, attenteMax: 12, maxStations: 44 };
    this.stats = { arrives: 0, sommeTrajet: 0, recents: [] };
    this.zone = { x: 0, y: 0, l: 800, h: 600 };
    this.eauN = null; this.eau = null;
    this.sale = true;
    this.geo = new Map();
    this.dist = {};
    this.prochaineStation = 8;
    this.ecouteurs = [];
  }

  // ---------- Cadre et coordonnées ----------
  cadrer(x, y, l, h) {
    this.zone = { x, y, l: Math.max(80, l), h: Math.max(80, h) };
    for (const s of this.stations) this.placer(s);
    this.eau = this.eauN ? this.eauN.map(([u, v]) => this.versEcran(u, v)) : null;
    this.sale = true;
  }
  versEcran(u, v) { const z = this.zone; return { x: z.x + u * z.l, y: z.y + v * z.h }; }
  versNorm(x, y) { const z = this.zone; return { u: (x - z.x) / z.l, v: (y - z.y) / z.h }; }
  placer(s) { const p = this.versEcran(s.u, s.v); s.x = p.x; s.y = p.y; }

  // ---------- Stations ----------
  ajouterStation(u, v, type, naiss = this.t) {
    const s = { id: this.id++, u, v, x: 0, y: 0, type, attente: [], naiss, prochainVoyageur: this.t + 1 + Math.random() * 3 };
    this.placer(s);
    this.stations.push(s);
    this.sale = true;
    return s;
  }
  station(id) { return this.stations.find((s) => s.id === id); }
  deplacerStation(s, x, y) {
    const n = this.versNorm(x, y);
    s.u = Math.max(-0.05, Math.min(1.05, n.u)); s.v = Math.max(-0.05, Math.min(1.05, n.v));
    this.placer(s); this.sale = true;
  }
  retirerStation(s) {
    this.stations = this.stations.filter((x) => x !== s);
    for (const l of this.lignes) {
      if (!l.stations.includes(s.id)) continue;
      l.stations = l.stations.filter((id) => id !== s.id);
      if (l.boucle && l.stations.length < 3) l.boucle = false;
    }
    this.lignes = this.lignes.filter((l) => l.stations.length >= 2);
    this.sale = true;
    this.synchroniser();
  }
  stationProche(x, y, r = R_STATION + 9, exclu = null) {
    let best = null, bd = r;
    for (const s of this.stations) {
      if (s === exclu) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  placeLibre(x, y, ecart) {
    if (this.eau && dansPolygone(x, y, this.eau)) return false;
    for (const s of this.stations) if (Math.hypot(s.x - x, s.y - y) < ecart) return false;
    return true;
  }

  // ---------- Lignes ----------
  couleurLibre() { return COULEURS.find((c) => !this.lignes.some((l) => l.couleur === c)) || null; }
  creerLigne(ids, couleur = this.couleurLibre(), rames = 1) {
    if (!couleur) return null;
    const l = { id: this.id++, couleur, stations: ids.slice(), boucle: false, rames };
    this.lignes.push(l);
    this.sale = true;
    return l;
  }
  ligne(id) { return this.lignes.find((l) => l.id === id); }
  retirerLigne(l) {
    this.lignes = this.lignes.filter((x) => x !== l);
    this.sale = true;
    this.synchroniser();
  }
  nbSegments(l) { return l.stations.length < 2 ? 0 : l.boucle ? l.stations.length : l.stations.length - 1; }

  // ---------- Géométrie (tracés à 45°, lignes parallèles décalées) ----------
  calculer() {
    if (!this.sale) return;
    this.sale = false;
    const parStation = new Map(this.stations.map((s) => [s.id, s]));
    // Tronçons partagés : chaque ligne qui passe entre deux mêmes stations prend sa propre voie.
    const partage = new Map();
    for (const l of this.lignes) {
      const ns = this.nbSegments(l);
      for (let k = 0; k < ns; k++) {
        const a = l.stations[k], b = l.stations[(k + 1) % l.stations.length];
        const cle = a < b ? a + "-" + b : b + "-" + a;
        if (!partage.has(cle)) partage.set(cle, []);
        const t = partage.get(cle);
        if (!t.includes(l.id)) t.push(l.id);
      }
    }
    this.geo = new Map();
    for (const l of this.lignes) {
      const segs = [], ns = this.nbSegments(l);
      for (let k = 0; k < ns; k++) {
        const ia = l.stations[k], ib = l.stations[(k + 1) % l.stations.length];
        const A = parStation.get(ia), B = parStation.get(ib);
        if (!A || !B) continue;
        const cle = ia < ib ? ia + "-" + ib : ib + "-" + ia;
        const t = partage.get(cle), rang = t.indexOf(l.id);
        const dec = (rang - (t.length - 1) / 2) * ECART_LIGNES;
        // Tracé calculé dans le sens canonique (petit id vers grand id) pour que le décalage soit cohérent
        let pts = ia < ib ? trace(A, B) : trace(B, A);
        pts = decaler(pts, dec);
        if (ia > ib) pts = pts.slice().reverse();
        segs.push(mesurer(pts));
      }
      this.geo.set(l.id, segs);
    }
    // Distances en nombre d'arrêts vers chaque type
    const voisins = new Map(this.stations.map((s) => [s.id, new Set()]));
    for (const l of this.lignes) {
      const ns = this.nbSegments(l);
      for (let k = 0; k < ns; k++) {
        const a = l.stations[k], b = l.stations[(k + 1) % l.stations.length];
        voisins.get(a)?.add(b); voisins.get(b)?.add(a);
      }
    }
    this.dist = {};
    for (const type of TYPES) {
      const d = new Map(), file = [];
      for (const s of this.stations) if (s.type === type) { d.set(s.id, 0); file.push(s.id); }
      for (let i = 0; i < file.length; i++) {
        const c = file[i], dc = d.get(c);
        for (const v of voisins.get(c) || []) if (!d.has(v)) { d.set(v, dc + 1); file.push(v); }
      }
      this.dist[type] = d;
    }
  }
  distance(type, id) { const d = this.dist[type]?.get(id); return d === undefined ? Infinity : d; }

  // ---------- Rames ----------
  // Prochain tronçon d'une rame arrêtée à l'indice i de sa ligne.
  prochain(l, i, dir) {
    const n = l.stations.length;
    if (l.boucle) {
      if (dir > 0) return { seg: i % n, dir: 1, vers: l.stations[(i + 1) % n] };
      return { seg: (i - 1 + n) % n, dir: -1, vers: l.stations[(i - 1 + n) % n] };
    }
    if (dir > 0 && i >= n - 1) dir = -1;
    else if (dir < 0 && i <= 0) dir = 1;
    return dir > 0 ? { seg: i, dir: 1, vers: l.stations[i + 1] } : { seg: i - 1, dir: -1, vers: l.stations[i - 1] };
  }

  arreter(tr, l, i) {
    tr.arret = l.stations[i];
    tr.v = 0; tr.d = 0;
    tr.suite = this.prochain(l, i, tr.dir);
    tr.minuteur = 0.35;
    tr.echange = 0;
  }

  nouvelleRame(l, i = Math.floor(Math.random() * l.stations.length)) {
    const tr = { id: this.id++, ligne: l.id, seg: 0, dir: Math.random() < 0.5 ? 1 : -1, d: 0, v: 0, de: 0, vers: 0, arret: null, suite: null, minuteur: 0, echange: 0, passagers: [] };
    this.arreter(tr, l, i);
    this.trains.push(tr);
    return tr;
  }

  deposer(tr, stationId) {
    const s = this.station(stationId);
    if (s) for (const p of tr.passagers) if (s.type !== p.dest && s.attente.length < this.params.attenteMax) s.attente.push(p);
    tr.passagers = [];
  }

  // Remet les rames en accord avec les lignes après une modification du tracé.
  synchroniser() {
    this.calculer();
    const garde = [];
    for (const tr of this.trains) {
      const l = this.ligne(tr.ligne);
      if (!l || l.stations.length < 2) continue;
      const n = l.stations.length, ns = this.nbSegments(l);
      if (tr.arret != null) {
        const i = l.stations.indexOf(tr.arret);
        if (i >= 0) { tr.suite = this.prochain(l, i, tr.suite ? tr.suite.dir : tr.dir); garde.push(tr); continue; }
      } else {
        let ok = false;
        for (let k = 0; k < ns; k++) {
          const a = l.stations[k], b = l.stations[(k + 1) % n];
          if (a === tr.de && b === tr.vers) { tr.seg = k; tr.dir = 1; ok = true; break; }
          if (a === tr.vers && b === tr.de) { tr.seg = k; tr.dir = -1; ok = true; break; }
        }
        if (ok) { const seg = this.geo.get(l.id)[tr.seg]; tr.d = Math.min(tr.d, seg.len); garde.push(tr); continue; }
      }
      // Tronçon disparu : la rame se replace à la station de la ligne la plus proche
      const pos = this.positionRame(tr) || { x: 0, y: 0 };
      let bi = 0, bd = Infinity;
      l.stations.forEach((id, i) => { const s = this.station(id); const d = Math.hypot(s.x - pos.x, s.y - pos.y); if (d < bd) { bd = d; bi = i; } });
      this.arreter(tr, l, bi);
      garde.push(tr);
    }
    this.trains = garde;
    // Nombre de rames demandé par ligne
    for (const l of this.lignes) {
      const siens = this.trains.filter((t) => t.ligne === l.id);
      for (let k = siens.length; k < l.rames; k++) {
        const i = Math.floor(((k + 0.5) / l.rames) * l.stations.length) % l.stations.length;
        const tr = this.nouvelleRame(l, i); tr.pos = this.positionRame(tr);
      }
      for (let k = siens.length - 1; k >= l.rames; k--) {
        const tr = siens[k];
        this.deposer(tr, tr.arret ?? tr.vers);
        this.trains = this.trains.filter((t) => t !== tr);
      }
    }
  }

  positionRame(tr) {
    const l = this.ligne(tr.ligne);
    if (!l) return null;
    if (tr.arret != null) {
      const s = this.station(tr.arret);
      if (!s) return null;
      // Rame à quai : posée sur sa voie, dans l'axe du tronçon qu'elle va prendre
      const segs = this.geo.get(l.id) || [];
      const seg = tr.suite && segs[tr.suite.seg];
      if (seg) {
        const p = tr.suite.dir > 0 ? pointSur(seg, 0) : pointSur(seg, seg.len);
        const q = tr.suite.dir > 0 ? pointSur(seg, 1) : pointSur(seg, seg.len - 1);
        return { x: p.x, y: p.y, angle: Math.atan2(q.y - p.y, q.x - p.x) };
      }
      return { x: s.x, y: s.y, angle: tr.pos ? tr.pos.angle : 0 };
    }
    const seg = this.geo.get(l.id)?.[tr.seg];
    if (!seg) return null;
    const p = pointSur(seg, tr.dir > 0 ? tr.d : seg.len - tr.d);
    if (tr.dir < 0) p.angle += Math.PI;
    return p;
  }

  // ---------- Pas de simulation ----------
  pas(dt) {
    this.calculer();
    this.t += dt;
    const P = this.params;

    // Nouvelles stations
    if (P.croissance && this.t > this.prochaineStation) {
      this.prochaineStation = this.t + 9 + Math.random() * 6;
      if (this.stations.length < P.maxStations) this.pousser();
    }

    // Voyageurs qui arrivent dans les stations
    const presents = new Set(this.stations.map((s) => s.type));
    for (const s of this.stations) {
      if (this.t < s.prochainVoyageur) continue;
      s.prochainVoyageur = this.t + (4 + Math.random() * 10) / Math.max(0.05, P.affluence);
      if (s.attente.length >= P.attenteMax) continue;
      const choix = TYPES.filter((t) => t !== s.type && presents.has(t));
      if (!choix.length) continue;
      s.attente.push({ dest: choix[Math.floor(Math.random() * choix.length)], t0: this.t });
    }

    // Rames
    for (const tr of this.trains) {
      const l = this.ligne(tr.ligne);
      if (!l) continue;
      if (tr.arret != null) this.quai(tr, l, dt);
      else this.rouler(tr, l, dt);
      tr.pos = this.positionRame(tr) || tr.pos;
    }

    // Moyenne glissante du temps de trajet
    const r = this.stats.recents;
    while (r.length && this.t - r[0].t > 60) r.shift();
  }

  quai(tr, l, dt) {
    tr.minuteur -= dt;
    tr.echange -= dt;
    if (tr.echange > 0) return;
    const s = this.station(tr.arret);
    if (!s) { tr.arret = null; return; }
    const N = tr.suite.vers;
    // Une personne à la fois : d'abord ceux qui descendent, puis ceux qui montent
    const idx = tr.passagers.findIndex((p) => p.dest === s.type || !(this.distance(p.dest, N) < this.distance(p.dest, s.id)));
    if (idx >= 0) {
      const [p] = tr.passagers.splice(idx, 1);
      if (p.dest === s.type) {
        this.stats.arrives++;
        this.stats.sommeTrajet += this.t - p.t0;
        this.stats.recents.push({ t: this.t, duree: this.t - p.t0 });
        s.livres = this.t;
        for (const e of this.ecouteurs) e.arrivee?.(s, p);
      } else if (s.attente.length < this.params.attenteMax) s.attente.push(p);
      tr.echange = 0.11; tr.minuteur = Math.max(tr.minuteur, 0.2);
      return;
    }
    if (tr.passagers.length < this.params.capacite) {
      const j = s.attente.findIndex((p) => this.distance(p.dest, N) < this.distance(p.dest, s.id));
      if (j >= 0) {
        tr.passagers.push(s.attente.splice(j, 1)[0]);
        tr.echange = 0.11; tr.minuteur = Math.max(tr.minuteur, 0.2);
        return;
      }
    }
    if (tr.minuteur > 0) return;
    // Départ
    tr.de = tr.arret; tr.vers = tr.suite.vers;
    tr.seg = tr.suite.seg; tr.dir = tr.suite.dir;
    tr.arret = null; tr.d = 0; tr.v = 0;
  }

  rouler(tr, l, dt) {
    const seg = this.geo.get(l.id)?.[tr.seg];
    if (!seg) return;
    const P = this.params, acc = 150;
    const reste = seg.len - tr.d;
    const vFrein = Math.sqrt(2 * acc * Math.max(0, reste)) + 6;
    tr.v = Math.min(P.vitesse, tr.v + acc * dt, vFrein);
    tr.d += tr.v * dt;
    if (tr.d >= seg.len) {
      const i = tr.dir > 0 ? (tr.seg + 1) % l.stations.length : tr.seg;
      this.arreter(tr, l, i);
    }
  }

  // Une nouvelle station apparaît dans un endroit libre de la carte.
  pousser() {
    const ecart = Math.max(56, Math.min(this.zone.l, this.zone.h) * 0.11);
    for (let essai = 0; essai < 60; essai++) {
      const u = 0.04 + Math.random() * 0.92, v = 0.04 + Math.random() * 0.92;
      const p = this.versEcran(u, v);
      if (this.placeLibre(p.x, p.y, ecart)) return this.ajouterStation(u, v, tirerType());
    }
    return null;
  }

  // ---------- Sauvegarde (annuler) ----------
  instantane() {
    return JSON.stringify({ s: this.stations.map(({ id, u, v, type }) => ({ id, u, v, type })), l: this.lignes });
  }
  restaurer(json) {
    const { s, l } = JSON.parse(json);
    const avant = new Map(this.stations.map((x) => [x.id, x]));
    this.stations = s.map((x) => {
      const old = avant.get(x.id);
      if (old) { old.u = x.u; old.v = x.v; old.type = x.type; this.placer(old); return old; }
      const n = { ...x, x: 0, y: 0, attente: [], naiss: this.t, prochainVoyageur: this.t + 2 };
      this.placer(n); return n;
    });
    this.lignes = l;
    this.sale = true;
    this.synchroniser();
  }

  vider() {
    this.stations = []; this.lignes = []; this.trains = [];
    this.stats = { arrives: 0, sommeTrajet: 0, recents: [] };
    this.eauN = null; this.eau = null;
    this.sale = true;
  }
}
