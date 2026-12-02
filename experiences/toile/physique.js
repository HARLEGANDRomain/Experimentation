// Physique de la toile : intégration de Verlet et contraintes de distance (les fils).
// Un fil est une chaîne de petits segments. Un segment ne résiste qu'à l'étirement
// (comme un vrai fil, il se détend s'il est comprimé) et casse s'il est trop étiré.

export const TYPE = { SEC: 0, GLU: 1 };
export const SEG = 12; // longueur visée d'un segment, en pixels CSS
const JAMAIS = 1e9;

export class Toile {
  constructor() {
    this.params = { elasticite: 0.45, tension: 0.04, vent: 0.15, gravite: 520 };
    this.ecouteurs = [];
    this.version = 0;
    this.W = 800; this.H = 600;
    this.vider();
  }

  vider() {
    this.n = 0; this.m = 0; this.capP = 0; this.capC = 0;
    this._agrandirP(2048);
    this._agrandirC(4096);
    this.t = 0;
    this.version++;
    this.moyeu = -1;
    this.trajet = null;          // chemin de l'araignée pendant une construction animée
    this.finConstruction = 0;
    this.saisie = null;
    this._adjVersion = -1;
  }

  _agrandirP(cap) {
    const vieux = this.capP ? { x: this.x, y: this.y, ox: this.ox, oy: this.oy, fx: this.fx, fy: this.fy, etat: this.etat, ptype: this.ptype, naiss: this.naiss, invm: this.invm } : null;
    this.x = new Float64Array(cap); this.y = new Float64Array(cap);
    this.ox = new Float64Array(cap); this.oy = new Float64Array(cap);
    this.fx = new Float32Array(cap); this.fy = new Float32Array(cap);
    this.etat = new Uint8Array(cap);   // 0 libre, 1 fixe (support), 2 mort, 3 tenu
    this.ptype = new Uint8Array(cap);
    this.naiss = new Float64Array(cap);
    this.invm = new Float32Array(cap);
    if (vieux) for (const k in vieux) this[k].set(vieux[k]);
    this.capP = cap;
  }

  _agrandirC(cap) {
    const vieux = this.capC ? { ca: this.ca, cb: this.cb, L0: this.L0, ctype: this.ctype, vivant: this.vivant, cnaiss: this.cnaiss } : null;
    this.ca = new Int32Array(cap); this.cb = new Int32Array(cap);
    this.L0 = new Float32Array(cap);
    this.ctype = new Uint8Array(cap);
    this.vivant = new Uint8Array(cap);
    this.cnaiss = new Float64Array(cap);
    if (vieux) for (const k in vieux) this[k].set(vieux[k]);
    this.capC = cap;
  }

  particule(x, y, fixe = false, type = TYPE.SEC) {
    if (this.n >= this.capP) this._agrandirP(this.capP * 2);
    const i = this.n++;
    this.x[i] = this.ox[i] = x; this.y[i] = this.oy[i] = y;
    this.fx[i] = this.fy[i] = 0;
    this.etat[i] = fixe ? 1 : 0;
    this.ptype[i] = type;
    this.naiss[i] = 0;
    return i;
  }

  contrainte(a, b, type = TYPE.SEC, L0) {
    if (this.m >= this.capC) this._agrandirC(this.capC * 2);
    const c = this.m++;
    this.ca[c] = a; this.cb[c] = b;
    this.L0[c] = L0 ?? Math.hypot(this.x[b] - this.x[a], this.y[b] - this.y[a]);
    this.ctype[c] = type;
    this.vivant[c] = 1;
    this.cnaiss[c] = 0;
    this.version++;
    return c;
  }

  // Tend un fil subdivisé entre deux particules existantes.
  fil(a, b, type = TYPE.SEC, seg = SEG) {
    const ax = this.x[a], ay = this.y[a], bx = this.x[b], by = this.y[b];
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(len / seg));
    const parts = [a], cons = [];
    let prev = a;
    for (let k = 1; k < n; k++) {
      const p = this.particule(ax + (bx - ax) * k / n, ay + (by - ay) * k / n, false, type);
      cons.push(this.contrainte(prev, p, type));
      parts.push(p); prev = p;
    }
    cons.push(this.contrainte(prev, b, type));
    parts.push(b);
    return { parts, cons, len };
  }

  autre(c, i) { return this.ca[c] === i ? this.cb[c] : this.ca[c]; }
  estActive(c) { return this.vivant[c] === 1 && this.cnaiss[c] <= this.t; }
  estVivante(i) { return this.etat[i] !== 2; }

  _emettre(nom, ...args) { for (const e of this.ecouteurs) e[nom]?.(...args); }

  // Coupe le segment c en deux à la position u (0..1) et renvoie la nouvelle particule.
  scinder(c, u) {
    u = Math.min(0.97, Math.max(0.03, u));
    const a = this.ca[c], b = this.cb[c], type = this.ctype[c];
    const p = this.particule(this.x[a] + (this.x[b] - this.x[a]) * u, this.y[a] + (this.y[b] - this.y[a]) * u, false, type);
    this.ox[p] = this.ox[a] + (this.ox[b] - this.ox[a]) * u;
    this.oy[p] = this.oy[a] + (this.oy[b] - this.oy[a]) * u;
    this.naiss[p] = this.cnaiss[c];
    this.vivant[c] = 0;
    const c1 = this.contrainte(a, p, type, this.L0[c] * u);
    const c2 = this.contrainte(p, b, type, this.L0[c] * (1 - u));
    this.cnaiss[c1] = this.cnaiss[c2] = this.cnaiss[c];
    this._emettre("scission", c, u, c1, c2, p);
    return p;
  }

  couper(c) {
    if (!this.vivant[c]) return;
    this.vivant[c] = 0;
    this.version++;
    this._emettre("coupe", c);
  }

  tuerParticule(i) { this.etat[i] = 2; }

  // Termine immédiatement une construction animée.
  terminerConstruction() {
    const t = this.t;
    for (let i = 0; i < this.n; i++) if (this.naiss[i] > t) this.naiss[i] = t;
    for (let c = 0; c < this.m; c++) if (this.cnaiss[c] > t) this.cnaiss[c] = t;
    this.finConstruction = t;
    this.version++;
  }

  enConstruction() { return this.trajet && this.t < this.finConstruction; }

  pas(dt) {
    const P = this.params;
    const SOUS = 3, ITERS = 9;
    const h = dt / SOUS, h2 = h * h;
    const k = 0.92 - 0.82 * P.elasticite;       // raideur par itération
    const tens = 1 - P.tension;                  // longueur au repos raccourcie = fils tendus
    const rupture = 1.7 + P.elasticite * 1.3;    // étirement maximum avant de casser
    const amort = 1 - 0.9 * h;
    const { x, y, ox, oy, fx, fy, etat, naiss, invm, ca, cb, L0, vivant, cnaiss } = this;
    const n = this.n, m = this.m, g = P.gravite, V = P.vent;
    const limite = this.H + 300;

    for (let s = 0; s < SOUS; s++) {
      this.t += h;
      const t = this.t;
      const rafale = 0.55 + 0.45 * Math.sin(t * 0.8) * Math.sin(t * 0.33 + 1);
      const sz = this.saisie;
      for (let i = 0; i < n; i++) {
        const e = etat[i];
        if (e !== 0 || naiss[i] > t) { invm[i] = 0; continue; }
        invm[i] = 1;
        const vx = (x[i] - ox[i]) * amort, vy = (y[i] - oy[i]) * amort;
        ox[i] = x[i]; oy[i] = y[i];
        let ax = fx[i], ay = fy[i] + g;
        if (V > 0) {
          ax += V * (rafale * 260 + 70 * Math.sin(y[i] * 0.012 + t * 2.3 + x[i] * 0.003));
          ay += V * 45 * Math.sin(x[i] * 0.01 - t * 1.9);
        }
        x[i] += vx + ax * h2;
        y[i] += vy + ay * h2;
        if (y[i] > limite) { etat[i] = 2; invm[i] = 0; }
      }
      if (sz) {
        const i = sz.i;
        ox[i] = x[i]; oy[i] = y[i];
        x[i] += (sz.x - x[i]) * 0.5; y[i] += (sz.y - y[i]) * 0.5;
        invm[i] = 0;
      }
      for (let it = 0; it < ITERS; it++) {
        const dernier = s === SOUS - 1 && it === ITERS - 1;
        for (let c = 0; c < m; c++) {
          if (vivant[c] !== 1 || cnaiss[c] > t) continue;
          const a = ca[c], b = cb[c];
          if (etat[a] === 2 || etat[b] === 2) { this.couper(c); continue; }
          const dx = x[b] - x[a], dy = y[b] - y[a];
          const d2 = dx * dx + dy * dy;
          const rest = L0[c] * tens;
          if (d2 <= rest * rest) continue;
          const d = Math.sqrt(d2);
          if (dernier && d > rest * rupture) { this.couper(c); continue; }
          const wa = invm[a], wb = invm[b], w = wa + wb;
          if (w === 0) continue;
          const corr = k * (d - rest) / (d * w);
          x[a] += dx * corr * wa; y[a] += dy * corr * wa;
          x[b] -= dx * corr * wb; y[b] -= dy * corr * wb;
        }
      }
    }
    fx.fill(0, 0, n); fy.fill(0, 0, n);
    this.construireGrille();
  }

  // ---------- Recherche spatiale ----------
  construireGrille() {
    const CELL = 24, M = 200;
    const cols = Math.ceil((this.W + 2 * M) / CELL), rows = Math.ceil((this.H + 2 * M) / CELL);
    const nc = cols * rows;
    if (!this._g || this._g.nc !== nc || this._g.items.length < this.n) {
      this._g = { nc, debut: new Int32Array(nc + 1), items: new Int32Array(Math.max(this.capP, 1)), cell: new Int32Array(Math.max(this.capP, 1)) };
    }
    const G = this._g; G.cols = cols; G.rows = rows; G.CELL = CELL; G.M = M;
    const { debut, items, cell } = G;
    debut.fill(0);
    for (let i = 0; i < this.n; i++) {
      if (this.etat[i] === 2) { cell[i] = -1; continue; }
      let cx = Math.floor((this.x[i] + M) / CELL), cy = Math.floor((this.y[i] + M) / CELL);
      cx = cx < 0 ? 0 : cx >= cols ? cols - 1 : cx;
      cy = cy < 0 ? 0 : cy >= rows ? rows - 1 : cy;
      const k = cy * cols + cx; cell[i] = k; debut[k + 1]++;
    }
    for (let k = 0; k < nc; k++) debut[k + 1] += debut[k];
    const pos = debut.slice(0, nc);
    for (let i = 0; i < this.n; i++) if (cell[i] >= 0) items[pos[cell[i]]++] = i;
  }

  plusProcheParticule(px, py, r, filtre) {
    const G = this._g; if (!G) return -1;
    const { cols, rows, CELL, M, debut, items } = G;
    const x0 = Math.max(0, Math.floor((px - r + M) / CELL)), x1 = Math.min(cols - 1, Math.floor((px + r + M) / CELL));
    const y0 = Math.max(0, Math.floor((py - r + M) / CELL)), y1 = Math.min(rows - 1, Math.floor((py + r + M) / CELL));
    let best = -1, bd = r * r;
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const k = cy * cols + cx;
      for (let j = debut[k]; j < debut[k + 1]; j++) {
        const i = items[j];
        if (i >= this.n || this.naiss[i] > this.t) continue;
        const dx = this.x[i] - px, dy = this.y[i] - py, d = dx * dx + dy * dy;
        if (d < bd && (!filtre || filtre(i))) { bd = d; best = i; }
      }
    }
    return best;
  }

  plusProcheSegment(px, py, r, exclure) {
    let best = null, bd = r * r;
    const { x, y, ca, cb } = this;
    for (let c = 0; c < this.m; c++) {
      if (!this.estActive(c) || (exclure && exclure(c))) continue;
      const a = ca[c], b = cb[c];
      const ax = x[a], ay = y[a], bx = x[b], by = y[b];
      if (px < Math.min(ax, bx) - r || px > Math.max(ax, bx) + r || py < Math.min(ay, by) - r || py > Math.max(ay, by) + r) continue;
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      let u = ((px - ax) * dx + (py - ay) * dy) / l2;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const qx = ax + dx * u, qy = ay + dy * u;
      const d = (qx - px) ** 2 + (qy - py) ** 2;
      if (d < bd) { bd = d; best = { c, u, x: qx, y: qy, d: Math.sqrt(d) }; }
    }
    return best;
  }

  // Segments traversés par le trait p0-p1 (pour couper, ou pour qu'une mouche s'y prenne).
  segmentsCroises(x0, y0, x1, y1, cb) {
    const { x, y, ca, cb: B } = this;
    const minx = Math.min(x0, x1), maxx = Math.max(x0, x1), miny = Math.min(y0, y1), maxy = Math.max(y0, y1);
    for (let c = 0; c < this.m; c++) {
      if (!this.estActive(c)) continue;
      const a = ca[c], b = B[c];
      const ax = x[a], ay = y[a], bx = x[b], by = y[b];
      if (Math.max(ax, bx) < minx || Math.min(ax, bx) > maxx || Math.max(ay, by) < miny || Math.min(ay, by) > maxy) continue;
      const u = intersection(x0, y0, x1, y1, ax, ay, bx, by);
      if (u >= 0 && cb(c, u) === false) return;
    }
  }

  // ---------- Graphe (pour que l'araignée se déplace) ----------
  adjacence() {
    const construction = this.trajet && this.t < this.finConstruction + 0.2;
    if (this._adjVersion === this.version && (!construction || this.t - this._adjT < 0.3)) return this._adj;
    const n = this.n;
    const debut = new Int32Array(n + 1);
    for (let c = 0; c < this.m; c++) if (this.estActive(c)) { debut[this.ca[c] + 1]++; debut[this.cb[c] + 1]++; }
    for (let i = 0; i < n; i++) debut[i + 1] += debut[i];
    const liste = new Int32Array(debut[n]);
    const pos = debut.slice(0, n);
    for (let c = 0; c < this.m; c++) if (this.estActive(c)) { liste[pos[this.ca[c]]++] = c; liste[pos[this.cb[c]]++] = c; }
    this._adj = { debut, liste };
    this._adjVersion = this.version; this._adjT = this.t;
    return this._adj;
  }

  degre(i) { const A = this.adjacence(); return i < 0 || i >= this.n ? 0 : A.debut[i + 1] - A.debut[i]; }

  // Nœud le plus connecté (le moyeu d'une toile dessinée à la main).
  noeudCentral() {
    const A = this.adjacence();
    if (this.moyeu >= 0 && this.moyeu < this.n && this.etat[this.moyeu] !== 2 && this.degre(this.moyeu) > 0) return this.moyeu;
    let best = -1, bd = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.etat[i] !== 0) continue;
      const d = A.debut[i + 1] - A.debut[i];
      if (d > bd || (d === bd && d > 0 && this.y[i] < this.y[best])) { bd = d; best = i; }
    }
    return best;
  }

  // Plus courts chemins depuis les sources : prev[i] = segment à prendre pour s'en rapprocher.
  champ(sources) {
    const A = this.adjacence();
    const n = this.n;
    const dist = new Float32Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const tas = new TasMin();
    for (const s of sources) if (s >= 0 && s < n) { dist[s] = 0; tas.push(s, 0); }
    while (tas.taille) {
      const [u, du] = tas.pop();
      if (du > dist[u]) continue;
      if (this.etat[u] === 1 && !sources.includes(u)) continue; // on ne longe pas les branches
      for (let j = A.debut[u]; j < A.debut[u + 1]; j++) {
        const c = A.liste[j], v = this.autre(c, u);
        const nd = du + Math.hypot(this.x[v] - this.x[u], this.y[v] - this.y[u]);
        if (nd < dist[v]) { dist[v] = nd; prev[v] = c; tas.push(v, nd); }
      }
    }
    return { dist, prev };
  }
}

export { JAMAIS };

// Renvoie la position u (0..1) sur AB où le segment P0P1 le croise, ou -1.
export function intersection(x0, y0, x1, y1, ax, ay, bx, by) {
  const rx = x1 - x0, ry = y1 - y0, sx = bx - ax, sy = by - ay;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return -1;
  const qx = ax - x0, qy = ay - y0;
  const t = (qx * sy - qy * sx) / den;
  const u = (qx * ry - qy * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? u : -1;
}

class TasMin {
  constructor() { this.k = []; this.v = []; }
  get taille() { return this.k.length; }
  push(k, v) {
    const K = this.k, Vv = this.v; let i = K.length; K.push(k); Vv.push(v);
    while (i > 0) { const p = (i - 1) >> 1; if (Vv[p] <= v) break; K[i] = K[p]; Vv[i] = Vv[p]; i = p; }
    K[i] = k; Vv[i] = v;
  }
  pop() {
    const K = this.k, Vv = this.v; const rk = K[0], rv = Vv[0];
    const lk = K.pop(), lv = Vv.pop();
    if (K.length) {
      let i = 0; const n = K.length;
      while (true) {
        let l = 2 * i + 1; if (l >= n) break;
        if (l + 1 < n && Vv[l + 1] < Vv[l]) l++;
        if (Vv[l] >= lv) break;
        K[i] = K[l]; Vv[i] = Vv[l]; i = l;
      }
      K[i] = lk; Vv[i] = lv;
    }
    return [rk, rv];
  }
}
