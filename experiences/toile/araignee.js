// L'araignée (déplacement sur le graphe des fils, pattes procédurales) et les mouches.

const VITESSE = 62;
const POIDS = 2.6;      // poids de l'araignée, en équivalent de particules
const S = 1.45;         // échelle du dessin
const ANGLES = [0.5, 1.15, 1.9, 2.55];
const PORTEE = [1.05, 0.85, 0.8, 1.0].map(v => v * 21 * S);

function lerp(a, b, t) { return a + (b - a) * t; }
function angleVers(a, b, k) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; }

export class Araignee {
  constructor(T) {
    this.T = T;
    this.active = true;
    T.ecouteurs.push(this);
    this.reinit();
  }

  reinit() {
    this.mode = "absente";
    this.x = this.y = 0; this.vx = this.vy = 0;
    this.angle = Math.PI / 2;
    this.but = "repos"; this.repos = 3; this.errance = 0;
    this.proie = null; this.champ = null;
    this.pattes = null;
    this.plaies = []; this.tensions = []; this.rep = null;
    if (this.retisse === undefined) this.retisse = true;
  }

  // ---------- Retissage des fils cassés ----------
  signalerPlaie(c) {
    const T = this.T;
    if (!this.retisse) return;
    this.plaies.push({ a: T.ca[c], b: T.cb[c], L0: T.L0[c], type: T.ctype[c], t: T.t, essais: 0, attente: 0 });
    if (this.but === "reparer") this.champ = null;
  }
  plaiesPretes() {
    const T = this.T;
    this.plaies = this.plaies.filter((p) => T.estVivante(p.a) && T.estVivante(p.b) && p.essais < 4);
    return this.plaies.filter((p) => T.t >= p.attente);
  }
  commencerReparation(p, n) {
    const T = this.T, m = p.a === n ? p.b : p.a;
    this.plaies.splice(this.plaies.indexOf(p), 1);
    const d = Math.hypot(T.x[m] - T.x[n], T.y[m] - T.y[n]);
    this.mode = "retisse";
    this.rep = { p, de: n, vers: m, k: 0, dur: Math.max(0.3, d / 110) };
    this.x = T.x[n]; this.y = T.y[n];
  }
  retisser(dt) {
    const T = this.T, r = this.rep;
    if (!T.estVivante(r.de) || !T.estVivante(r.vers)) { this.rep = null; this.tomber(-1); return; }
    r.k = Math.min(1, r.k + dt / r.dur);
    // Elle traverse le vide en tirant sa soie derrière elle
    const e = r.k * r.k * (3 - 2 * r.k);
    this.x = lerp(T.x[r.de], T.x[r.vers], e); this.y = lerp(T.y[r.de], T.y[r.vers], e);
    if (r.k < 1) return;
    const d = Math.max(1, Math.hypot(T.x[r.vers] - T.x[r.de], T.y[r.vers] - T.y[r.de]));
    // Nouveau fil posé à la longueur actuelle, puis retendu peu à peu jusqu'à sa longueur d'origine
    const c = T.contrainte(r.de, r.vers, r.p.type, d);
    T.cnaiss[c] = T.t;
    this.tensions.push({ c, cible: r.p.L0 });
    this.rep = null;
    this.mode = "marche"; this.mettreSur(c, r.vers); this.position();
    this.but = "repos"; this.repos = 0.25; this.champ = null;
  }
  retendre(dt) {
    const T = this.T;
    this.tensions = this.tensions.filter((r) => {
      if (T.vivant[r.c] !== 1) return false;
      const d = r.cible - T.L0[r.c];
      // On raccourcit progressivement pour que la toile suive sans casser
      const pas = Math.sign(d) * Math.min(Math.abs(d), Math.max(4, Math.abs(d) * 2.2) * dt);
      T.L0[r.c] += pas;
      return Math.abs(r.cible - T.L0[r.c]) > 0.05;
    });
  }

  // ---------- Évènements de la toile ----------
  scission(c, u, c1, c2) {
    if (this.mode !== "marche" && this.mode !== "emballe") return;
    if (this.c !== c) return;
    if (this.t < u) { this.c = c1; this.t = this.t / u; } else { this.c = c2; this.t = (this.t - u) / (1 - u); }
    this.champ = null;
  }
  coupe(c) {
    if ((this.mode === "marche" || this.mode === "emballe") && this.c === c) this.tomber();
    this.champ = null;
  }

  placer(c, t) {
    this.mode = "marche"; this.c = c; this.t = t; this.dir = Math.random() < 0.5 ? 1 : -1;
    this.position();
    if (!this.pattes) this.initPattes();
  }

  mettreSur(c, n) {
    this.c = c;
    if (this.T.ca[c] === n) { this.t = 0; this.dir = 1; } else { this.t = 1; this.dir = -1; }
  }

  position() {
    const T = this.T, a = T.ca[this.c], b = T.cb[this.c];
    this.x = lerp(T.x[a], T.x[b], this.t); this.y = lerp(T.y[a], T.y[b], this.t);
  }

  tomber(ancre) {
    const T = this.T;
    if (ancre === undefined) {
      ancre = -1;
      if (this.mode === "marche" || this.mode === "emballe") ancre = this.t < 0.5 ? T.ca[this.c] : T.cb[this.c];
    }
    this.mode = "chute";
    this.sx = this.x; this.sy = this.y; this.osx = this.x - this.vx / 60; this.osy = this.y - this.vy / 60;
    this.ancre = ancre >= 0 && T.estVivante(ancre) ? ancre : -1;
    this.longueur = this.ancre >= 0 ? Math.max(4, Math.hypot(T.x[this.ancre] - this.x, T.y[this.ancre] - this.y)) : 0;
    this.chrono = 0;
    if (this.proie && this.proie.mode === "emballage") this.proie.mode = "prise";
  }

  saisir(x, y) {
    if (this.mode === "absente") return false;
    const T = this.T;
    let ancre = -1;
    if (this.mode === "marche" || this.mode === "emballe") ancre = this.t < 0.5 ? T.ca[this.c] : T.cb[this.c];
    else if (this.mode === "chute") ancre = this.ancre;
    if (this.proie && this.proie.mode === "emballage") this.proie.mode = "prise";
    this.mode = "tenue"; this.ancreTenue = ancre; this.cx = x; this.cy = y;
    return true;
  }
  deplacerTenue(x, y) { this.cx = x; this.cy = y; }
  lacher() {
    if (this.mode !== "tenue") return;
    const seg = this.T.plusProcheSegment(this.x, this.y, 22);
    if (seg) { this.placer(seg.c, seg.u); this.but = "repos"; this.repos = 1.5; return; }
    this.tomber(this.ancreTenue);
  }

  // ---------- Forces sur la toile ----------
  appliquerForces() {
    const T = this.T, g = T.params.gravite;
    if (this.mode === "marche" || this.mode === "emballe") {
      const a = T.ca[this.c], b = T.cb[this.c];
      T.fy[a] += g * POIDS * (1 - this.t);
      T.fy[b] += g * POIDS * this.t;
    } else if (this.mode === "chute" && this.ancre >= 0) {
      const dx = this.sx - T.x[this.ancre], dy = this.sy - T.y[this.ancre], d = Math.hypot(dx, dy);
      if (d >= this.longueur * 0.98 && d > 0) {
        T.fx[this.ancre] += dx / d * g * POIDS * 1.2;
        T.fy[this.ancre] += dy / d * g * POIDS * 1.2;
      }
    }
  }

  // ---------- Comportement ----------
  update(dt, mouches) {
    const T = this.T;
    const x0 = this.x, y0 = this.y;
    this.retendre(dt);
    if (!this.active) { this.mode = "absente"; return; }

    if (this.mode === "absente") {
      if (T.enConstruction()) { this.mode = "tisse"; this.initPattes(); this.ti = 0; }
      else {
        const n = T.noeudCentral();
        if (n >= 0) {
          const A = T.adjacence();
          this.placer(A.liste[A.debut[n]], 0);
          this.mettreSur(A.liste[A.debut[n]], n);
          this.position(); this.initPattes();
          this.but = "repos"; this.repos = 2;
        }
      }
      if (this.mode === "absente") return;
    }

    if (this.mode === "tisse") this.tisser(dt);
    else if (this.mode === "retisse") this.retisser(dt);
    else if (this.mode === "marche") this.marcher(dt, mouches);
    else if (this.mode === "emballe") {
      this.position();
      this.chrono -= dt;
      if (!this.proie || this.proie.mode !== "emballage") { this.mode = "marche"; this.but = "moyeu"; }
      else if (this.chrono <= 0) { this.proie.mode = "cocon"; this.proie = null; this.mode = "marche"; this.but = "moyeu"; this.champ = null; }
    } else if (this.mode === "chute") this.chuter(dt);
    else if (this.mode === "tenue") {
      this.x += (this.cx - this.x) * Math.min(1, dt * 25); this.y += (this.cy - this.y) * Math.min(1, dt * 25);
    }
    if (this.mode === "absente") return;

    const ivx = (this.x - x0) / Math.max(dt, 1e-4), ivy = (this.y - y0) / Math.max(dt, 1e-4);
    this.vx = lerp(this.vx, ivx, 0.3); this.vy = lerp(this.vy, ivy, 0.3);
    this.orienter(dt);
    this.majPattes(dt);
  }

  tisser(dt) {
    const T = this.T;
    if (!T.enConstruction()) {
      this.mode = "absente"; this.but = "repos"; this.repos = 3;
      const n = T.noeudCentral();
      if (n >= 0 && T.degre(n) > 0) {
        const A = T.adjacence(); const c = A.liste[A.debut[n]];
        this.mode = "marche"; this.mettreSur(c, n); this.position();
      }
      return;
    }
    const tr = T.trajet;
    let lo = 0, hi = tr.length / 2 - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (tr[mid * 2] <= T.t) lo = mid; else hi = mid - 1; }
    const p = tr[lo * 2 + 1];
    const dx = T.x[p] - this.x, dy = T.y[p] - this.y, d = Math.hypot(dx, dy);
    const vmax = 2600 * dt;
    if (d > vmax) { this.x += dx / d * vmax; this.y += dy / d * vmax; } else { this.x = T.x[p]; this.y = T.y[p]; }
  }

  calculerChamp() {
    const T = this.T;
    let sources;
    if (this.but === "proie" && this.proie) sources = [T.ca[this.proie.c], T.cb[this.proie.c]];
    else if (this.but === "reparer") { sources = []; for (const p of this.plaiesPretes()) sources.push(p.a, p.b); }
    else { const h = T.noeudCentral(); this.cible = h; sources = [h]; }
    this.champ = { ...T.champ(sources), version: T.version, but: this.but, proie: this.proie, t: T.t };
    if (this.but === "reparer") {
      // Plaies hors d'atteinte (morceau détaché) : on réessaiera un peu plus tard
      const a = T.ca[this.c], b = T.cb[this.c];
      if (!isFinite(this.champ.dist[a]) && !isFinite(this.champ.dist[b])) {
        for (const p of this.plaiesPretes()) { p.essais++; p.attente = T.t + 2; }
        this.but = "moyeu"; this.champ = null;
      }
    }
  }

  marcher(dt, mouches) {
    const T = this.T;
    if (!T.estActive(this.c)) { this.position(); this.tomber(); return; }

    // Une proie à emballer ?
    if (this.proie && this.proie.mode !== "prise") this.proie = null;
    if (!this.proie) {
      let best = null, bd = Infinity;
      for (const mo of mouches.liste) if (mo.mode === "prise") { const d = Math.hypot(mo.x - this.x, mo.y - this.y); if (d < bd) { bd = d; best = mo; } }
      if (best) { this.proie = best; this.but = "proie"; this.champ = null; }
      else if (this.but === "proie") { this.but = "moyeu"; this.champ = null; }
    }
    // Des fils cassés à réparer ? On laisse la toile se calmer un instant avant d'y aller.
    if (!this.proie && this.retisse) {
      const pretes = this.plaiesPretes().filter((p) => T.t - p.t > 0.8);
      if (pretes.length && this.but !== "reparer") { this.but = "reparer"; this.champ = null; }
      else if (!pretes.length && this.but === "reparer") { this.but = "moyeu"; this.champ = null; }
    }
    if (this.but === "repos") {
      this.repos -= dt;
      if (this.repos <= 0) { this.but = "errer"; this.errance = 5 + Math.random() * 8; }
      this.position();
      return;
    }
    if (this.but === "errer") { this.errance -= dt; if (this.errance <= 0) { this.but = "moyeu"; this.champ = null; } }
    if (this.but !== "errer" && (!this.champ || this.champ.version !== T.version || this.champ.but !== this.but || this.champ.proie !== this.proie || T.t - this.champ.t > 1.5)) this.calculerChamp();

    const a = T.ca[this.c], b = T.cb[this.c];
    const len = Math.max(0.5, Math.hypot(T.x[b] - T.x[a], T.y[b] - T.y[a]));
    const vit = VITESSE * (this.but === "proie" ? 1.7 : this.but === "reparer" ? 1.5 : this.but === "errer" ? 0.75 : 1);

    if (this.proie && this.proie.c === this.c) {
      const d = this.proie.u - this.t;
      if (Math.abs(d) * len < 6) { this.mode = "emballe"; this.chrono = 2.6; this.proie.mode = "emballage"; this.position(); return; }
      this.dir = Math.sign(d);
    }
    this.t += this.dir * vit * dt / len;
    if (this.t >= 1 || this.t <= 0) {
      const noeud = this.t >= 1 ? b : a;
      this.t = this.t >= 1 ? 1 : 0;
      this.choisirSuite(noeud, this.c);
    }
    this.position();
  }

  choisirSuite(n, venu) {
    const T = this.T, A = T.adjacence();
    if (this.but === "proie" && this.proie) {
      const pc = this.proie.c;
      if (T.ca[pc] === n || T.cb[pc] === n) { this.mettreSur(pc, n); return; }
    }
    if (this.but === "reparer") {
      const p = this.plaiesPretes().find((p) => p.a === n || p.b === n);
      if (p) { this.commencerReparation(p, n); return; }
    }
    if (this.but === "moyeu" && n === this.cible) { this.but = "repos"; this.repos = 4 + Math.random() * 7; return; }
    if (this.champ && this.but !== "errer") {
      const c = this.champ.prev[n];
      if (c >= 0 && T.estActive(c)) { this.mettreSur(c, n); return; }
    }
    // Errance : un fil au hasard, en évitant de revenir sur ses pas et de longer les branches
    const choix = [];
    for (let j = A.debut[n]; j < A.debut[n + 1]; j++) {
      const c = A.liste[j];
      if (c === venu) continue;
      const o = T.autre(c, n);
      if (T.etat[o] === 1) continue;
      choix.push(c);
    }
    if (choix.length) this.mettreSur(choix[Math.floor(Math.random() * choix.length)], n);
    else if (T.estActive(venu)) this.mettreSur(venu, n);
  }

  chuter(dt) {
    const T = this.T, g = T.params.gravite;
    this.chrono += dt;
    if (this.ancre >= 0 && !T.estVivante(this.ancre)) this.ancre = -1;
    const h = dt / 2;
    for (let s = 0; s < 2; s++) {
      const vx = (this.sx - this.osx) * 0.995, vy = (this.sy - this.osy) * 0.995;
      this.osx = this.sx; this.osy = this.sy;
      this.sx += vx; this.sy += vy + g * h * h;
      if (this.ancre >= 0) {
        const ax = T.x[this.ancre], ay = T.y[this.ancre];
        const dx = this.sx - ax, dy = this.sy - ay, d = Math.hypot(dx, dy);
        if (d > this.longueur) { this.sx = ax + dx / d * this.longueur; this.sy = ay + dy / d * this.longueur; }
      }
    }
    // D'abord elle file sa soie, puis elle remonte
    if (this.ancre >= 0) {
      if (this.chrono < 0.9) this.longueur += 70 * dt;
      else if (this.chrono > 2.2) this.longueur = Math.max(2, this.longueur - 38 * dt);
      if (this.longueur <= 3 && T.degre(this.ancre) > 0) {
        const A = T.adjacence();
        let c = -1;
        for (let j = A.debut[this.ancre]; j < A.debut[this.ancre + 1]; j++) { const o = T.autre(A.liste[j], this.ancre); if (T.etat[o] !== 1) { c = A.liste[j]; break; } }
        if (c < 0) c = A.liste[A.debut[this.ancre]];
        this.mode = "marche"; this.mettreSur(c, this.ancre); this.but = "moyeu"; this.champ = null; this.position();
        return;
      }
    }
    this.x = this.sx; this.y = this.sy;
    if (this.chrono > 0.4) {
      const ex = this.ancre >= 0 ? (c) => T.ca[c] === this.ancre || T.cb[c] === this.ancre : null;
      const seg = T.plusProcheSegment(this.x, this.y, 5, ex);
      if (seg) { this.placer(seg.c, seg.u); this.but = "repos"; this.repos = 1; return; }
    }
    if (this.y > T.H + 120) this.reinit();
  }

  orienter(dt) {
    let cible;
    const v = Math.hypot(this.vx, this.vy);
    if (this.mode === "marche" && this.but === "repos") cible = Math.PI / 2; // tête en bas, comme les épeires
    else if (this.mode === "chute") cible = this.ancre >= 0 ? Math.atan2(this.T.y[this.ancre] - this.y, this.T.x[this.ancre] - this.x) : this.angle;
    else if (v > 8) cible = Math.atan2(this.vy, this.vx);
    else cible = this.angle;
    this.angle = angleVers(this.angle, cible, Math.min(1, dt * 7));
  }

  // ---------- Pattes ----------
  initPattes() {
    this.pattes = [];
    for (let i = 0; i < 8; i++) {
      const cote = i < 4 ? 1 : -1, k = i % 4;
      const [x, y] = this.repos_(cote, k);
      this.pattes.push({ cote, k, groupe: (k + (cote > 0 ? 0 : 1)) % 2, x, y, p: -1, phase: 1, ox: x, oy: y, tx: x, ty: y });
    }
  }

  repos_(cote, k) {
    const hx = Math.cos(this.angle), hy = Math.sin(this.angle);
    const bx = this.x + hx * 3.5 * S, by = this.y + hy * 3.5 * S;
    const a = this.angle + cote * ANGLES[k];
    return [bx + Math.cos(a) * PORTEE[k] + this.vx * 0.12, by + Math.sin(a) * PORTEE[k] + this.vy * 0.12];
  }

  majPattes(dt) {
    const T = this.T;
    if (!this.pattes) this.initPattes();
    const enAir = this.mode === "chute" || this.mode === "tenue" || this.mode === "retisse";
    const enCours = [0, 0];
    for (const p of this.pattes) if (p.phase < 1) enCours[p.groupe]++;
    for (const p of this.pattes) {
      const [rx, ry] = this.repos_(p.cote, p.k);
      if (enAir) {
        const w = Math.sin(T.t * 14 + p.k * 1.7 + p.cote) * 4;
        p.x = lerp(p.x, rx + w, Math.min(1, dt * 12)); p.y = lerp(p.y, ry - Math.abs(w), Math.min(1, dt * 12)); p.p = -1; p.phase = 1;
        continue;
      }
      if (p.phase < 1) {
        p.phase = Math.min(1, p.phase + dt / 0.085);
        const tx = p.p >= 0 ? T.x[p.p] : p.tx, ty = p.p >= 0 ? T.y[p.p] : p.ty;
        p.x = lerp(p.ox, tx, p.phase); p.y = lerp(p.oy, ty, p.phase);
        continue;
      }
      if (p.p >= 0) { if (T.estVivante(p.p)) { p.x = T.x[p.p]; p.y = T.y[p.p]; } else p.p = -1; }
      const d = Math.hypot(p.x - rx, p.y - ry);
      const seuil = PORTEE[p.k] * 0.5;
      if ((d > seuil && enCours[1 - p.groupe] === 0) || d > PORTEE[p.k] * 1.6) {
        p.ox = p.x; p.oy = p.y; p.phase = 0; enCours[p.groupe]++;
        const q = T.plusProcheParticule(rx, ry, 10 * S);
        if (q >= 0) { p.p = q; } else { p.p = -1; p.tx = rx; p.ty = ry; }
      }
    }
  }

  dessiner(ctx) {
    if (this.mode === "absente" || !this.pattes) return;
    const T = this.T;
    // Fil de soie pendant une chute
    if (this.mode === "chute" && this.ancre >= 0) {
      ctx.strokeStyle = "rgba(235, 240, 248, 0.55)"; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(T.x[this.ancre], T.y[this.ancre]); ctx.lineTo(this.x, this.y); ctx.stroke();
    }
    const hx = Math.cos(this.angle), hy = Math.sin(this.angle);
    const cx = this.x + hx * 3.5 * S, cy = this.y + hy * 3.5 * S;
    // Pattes (IK à deux segments)
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const p of this.pattes) {
      const a = this.angle + p.cote * ANGLES[p.k] * 0.55;
      const bx = cx + Math.cos(a) * 2.2 * S, by = cy + Math.sin(a) * 2.2 * S;
      let fx = p.x, fy = p.y;
      if (p.phase < 1) { const lev = Math.sin(p.phase * Math.PI) * 3; fx -= hy * lev * p.cote; fy += hx * lev * p.cote; }
      const L = PORTEE[p.k] * 0.68;
      let dx = fx - bx, dy = fy - by, d = Math.hypot(dx, dy) || 1;
      if (d > 2 * L * 0.98) { fx = bx + dx / d * 2 * L * 0.98; fy = by + dy / d * 2 * L * 0.98; dx = fx - bx; dy = fy - by; d = 2 * L * 0.98; }
      const ux = dx / d, uy = dy / d, hh = Math.sqrt(Math.max(0, L * L - (d / 2) ** 2));
      let kx = bx + dx / 2 - uy * hh, ky = by + dy / 2 + ux * hh;
      const k2x = bx + dx / 2 + uy * hh, k2y = by + dy / 2 - ux * hh;
      if (Math.hypot(k2x - this.x, k2y - this.y) > Math.hypot(kx - this.x, ky - this.y)) { kx = k2x; ky = k2y; }
      ctx.strokeStyle = "#2b1d12"; ctx.lineWidth = 1.9 * S;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(kx, ky); ctx.stroke();
      ctx.lineWidth = 1.15 * S;
      ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
      // anneaux plus clairs aux articulations
      ctx.fillStyle = "rgba(214, 170, 120, 0.55)";
      ctx.beginPath(); ctx.arc(kx, ky, 0.9 * S, 0, Math.PI * 2); ctx.fill();
    }
    ctx.save();
    ctx.translate(this.x, this.y); ctx.rotate(this.angle);
    // Abdomen
    const g = ctx.createRadialGradient(-6 * S, -2.5 * S, 1, -5.5 * S, 0, 9 * S);
    g.addColorStop(0, "#8a6238"); g.addColorStop(0.6, "#4a3019"); g.addColorStop(1, "#21140b");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(-6 * S, 0, 7.8 * S, 6.4 * S, 0, 0, Math.PI * 2); ctx.fill();
    // Motif en croix de l'épeire
    ctx.fillStyle = "rgba(240, 228, 205, 0.85)";
    for (const [px, py, r] of [[-3.2, 0, 1.1], [-5.8, 0, 1.25], [-8.6, 0, 1.0], [-5.8, -2.6, 0.9], [-5.8, 2.6, 0.9], [-10.8, 0, 0.6]]) {
      ctx.beginPath(); ctx.arc(px * S, py * S, r * S, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = "rgba(240, 228, 205, 0.25)"; ctx.lineWidth = 0.7 * S;
    ctx.beginPath(); ctx.ellipse(-6.5 * S, 0, 5 * S, 3.8 * S, 0, 0, Math.PI * 2); ctx.stroke();
    // Céphalothorax
    const g2 = ctx.createRadialGradient(3 * S, -1.2 * S, 0.5, 3.5 * S, 0, 4.5 * S);
    g2.addColorStop(0, "#6a4a2c"); g2.addColorStop(1, "#24170d");
    ctx.fillStyle = g2;
    ctx.beginPath(); ctx.ellipse(3.6 * S, 0, 4.2 * S, 3.5 * S, 0, 0, Math.PI * 2); ctx.fill();
    // Pédipalpes et yeux
    ctx.strokeStyle = "#2b1d12"; ctx.lineWidth = 1 * S;
    ctx.beginPath(); ctx.moveTo(7 * S, -1.2 * S); ctx.lineTo(9.3 * S, -2 * S); ctx.moveTo(7 * S, 1.2 * S); ctx.lineTo(9.3 * S, 2 * S); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath(); ctx.arc(6.6 * S, -0.7 * S, 0.45 * S, 0, Math.PI * 2); ctx.arc(6.6 * S, 0.7 * S, 0.45 * S, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  touche(x, y) { return this.mode !== "absente" && Math.hypot(x - this.x, y - this.y) < 16 * S; }
}

// ---------- Mouches ----------
export class Mouches {
  constructor(T) { this.T = T; this.liste = []; T.ecouteurs.push(this); }

  vider() { this.liste = []; }

  ajouter(x, y) {
    if (this.liste.length >= 10) {
      const i = this.liste.findIndex(m => m.mode !== "prise" && m.mode !== "emballage");
      this.liste.splice(i >= 0 ? i : 0, 1);
    }
    const cap = Math.random() * Math.PI * 2;
    this.liste.push({ x, y, px: x, py: y, cap, mode: "vol", age: 0, c: -1, u: 0, lutte: 0, choc: 0, fxl: 0, fyl: 0, graine: Math.random() * 100 });
  }

  scission(c, u, c1, c2) {
    for (const m of this.liste) if (m.c === c && m.mode !== "vol" && m.mode !== "tombe") {
      if (m.u < u) { m.c = c1; m.u = m.u / u; } else { m.c = c2; m.u = (m.u - u) / (1 - u); }
    }
  }
  coupe(c) {
    for (const m of this.liste) if (m.c === c) {
      if (m.mode === "prise" || m.mode === "emballage") { m.mode = "vol"; m.age = 10; m.cap = -Math.PI / 2 + (Math.random() - 0.5); }
      else if (m.mode === "cocon") { m.mode = "tombe"; m.vy = 0; }
      m.c = -1;
    }
  }

  appliquerForces() {
    const T = this.T, g = T.params.gravite;
    for (const m of this.liste) {
      if (m.c < 0 || (m.mode !== "prise" && m.mode !== "emballage" && m.mode !== "cocon")) continue;
      const a = T.ca[m.c], b = T.cb[m.c];
      let fx = 0, fy = g * (m.mode === "cocon" ? 0.9 : 0.6);
      if (m.mode === "prise" && m.lutte > 0) { fx += m.fxl; fy += m.fyl; }
      T.fx[a] += fx * (1 - m.u); T.fy[a] += fy * (1 - m.u);
      T.fx[b] += fx * m.u; T.fy[b] += fy * m.u;
    }
  }

  update(dt) {
    const T = this.T;
    for (const m of this.liste) {
      m.age += dt;
      if (m.mode === "vol") {
        m.cap += (Math.random() - 0.5) * 7 * dt;
        // les premières secondes elle reste dans le cadre, ensuite elle repart
        if (m.age < 9) {
          const vx = T.W / 2 - m.x, vy = T.H * 0.45 - m.y, d = Math.hypot(vx, vy);
          if (d > Math.min(T.W, T.H) * 0.3) m.cap = angleVers(m.cap, Math.atan2(vy, vx), dt * 1.8);
        }
        const v = 150 + Math.sin(m.age * 9 + m.graine) * 40;
        m.px = m.x; m.py = m.y;
        m.x += Math.cos(m.cap) * v * dt + Math.sin(m.age * 31 + m.graine) * 0.6;
        m.y += Math.sin(m.cap) * v * dt + Math.cos(m.age * 27 + m.graine) * 0.6;
        if (m.age > 0.25) {
          let pris = null;
          T.segmentsCroises(m.px, m.py, m.x, m.y, (c, u) => { pris = { c, u }; return false; });
          if (pris) { m.mode = "prise"; m.c = pris.c; m.u = pris.u; m.lutte = 5 + Math.random() * 4; }
        }
      } else if (m.mode === "prise" || m.mode === "emballage" || m.mode === "cocon") {
        if (m.c < 0 || !T.estActive(m.c)) { m.mode = m.mode === "cocon" ? "tombe" : "vol"; m.c = -1; m.vy = 0; continue; }
        const a = T.ca[m.c], b = T.cb[m.c];
        m.x = lerp(T.x[a], T.x[b], m.u); m.y = lerp(T.y[a], T.y[b], m.u);
        if (m.mode === "prise") {
          m.lutte -= dt; m.choc -= dt;
          if (m.choc <= 0) {
            m.choc = 0.05 + Math.random() * 0.1;
            const f = 3200 * Math.min(1, Math.max(0.15, m.lutte / 5)), an = Math.random() * Math.PI * 2;
            m.fxl = Math.cos(an) * f; m.fyl = Math.sin(an) * f;
          }
        }
      } else if (m.mode === "tombe") {
        m.vy = (m.vy || 0) + T.params.gravite * dt; m.y += m.vy * dt;
      }
    }
    this.liste = this.liste.filter(m => {
      const dehors = m.x < -60 || m.x > T.W + 60 || m.y < -60 || m.y > T.H + 60;
      return !(dehors && (m.mode === "tombe" || m.age > 9));
    });
  }

  dessiner(ctx, t) {
    for (const m of this.liste) {
      ctx.save(); ctx.translate(m.x, m.y); ctx.scale(1.35, 1.35);
      if (m.mode === "cocon" || m.mode === "tombe") {
        const g = ctx.createRadialGradient(-1, -1.5, 0.5, 0, 0, 6);
        g.addColorStop(0, "#fbf6ec"); g.addColorStop(1, "#b9b1a2");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(0, 1.5, 3.6, 5.4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(120,110,95,0.5)"; ctx.lineWidth = 0.5;
        for (let i = -3; i <= 4; i += 1.6) { ctx.beginPath(); ctx.moveTo(-3.4, i); ctx.lineTo(3.4, i + 1.2); ctx.stroke(); }
        ctx.restore(); continue;
      }
      const vol = m.mode === "vol";
      const ang = vol ? m.cap : Math.sin(t * 20 + m.graine) * (m.lutte > 0 ? 0.5 : 0.05) + Math.PI / 2;
      ctx.rotate(ang);
      const battre = vol || m.lutte > 0 ? Math.abs(Math.sin(t * (vol ? 90 : 55) + m.graine)) : 0.2;
      const emb = m.mode === "emballage" ? 0.55 : 1;
      ctx.fillStyle = `rgba(215, 228, 240, ${0.35 * emb})`;
      for (const c of [-1, 1]) {
        ctx.beginPath(); ctx.ellipse(-1.2, c * (2 + battre * 1.6), 4.2, 1.7 + battre, c * 0.35, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "#151515";
      ctx.beginPath(); ctx.ellipse(-0.5, 0, 3.6, 2.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#3a2a24";
      ctx.beginPath(); ctx.arc(3, 0, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#8a2a1e";
      ctx.beginPath(); ctx.arc(3.6, -0.9, 0.7, 0, Math.PI * 2); ctx.arc(3.6, 0.9, 0.7, 0, Math.PI * 2); ctx.fill();
      if (m.mode === "emballage") {
        ctx.fillStyle = "rgba(245, 240, 230, 0.6)";
        ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 3, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }
}
