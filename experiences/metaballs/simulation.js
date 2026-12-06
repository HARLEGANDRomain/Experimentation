// Scène des metaballs : formes posées par l'utilisateur, mouvement libre ou règles de grille.
// Tout se passe en pixels CSS, avec un pas fixe de 1/60 s.
//
// Règles de grille :
//  - aucune : la grille est affichée, les formes restent libres ;
//  - aimant : chaque forme est tirée par un ressort vers le centre de la case la plus proche,
//             et sa rotation vers un quart de tour ; la dérive peut la faire sauter de case en case ;
//  - marche : à chaque battement, chaque forme avance d'une case ; bloquée par un bord ou une autre forme,
//             elle tourne à droite, puis à gauche, puis fait demi-tour ;
//  - chute  : les formes tombent case par case et glissent en diagonale comme du sable ;
//             une rangée complète se dissout ;
//  - vie    : automate de Conway (naît avec 3 voisines, survit avec 2 ou 3, bords qui se rejoignent) ;
//             une forme qui naît prend la forme la plus fréquente parmi ses voisines.

import { ETENDUE, distance } from "./formes.js";

export const REGLES = ["aucune", "aimant", "marche", "chute", "vie"];
const DISCRETES = new Set(["marche", "chute", "vie"]);
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export function alea(g) { let s = g >>> 0 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

let idSuivant = 1;

export class Scene {
  constructor(graine = 11) {
    this.formes = [];
    this.L = 800; this.H = 600;
    this.params = {
      fusion: 22, derive: 0.5, attraction: 0.2, taille: 32, noyau: 1.5,
      grille: false, regle: "aucune", case: 64, cadence: 3, metamorphose: false, pluie: true,
    };
    this.r = alea(graine);
    this.t = 0;
    this.battement = 0; // chrono du battement en cours
    this.generation = 0;
    this.max = 900;
    this.cols = 1; this.rows = 1; this.ox = 0; this.oy = 0;
  }

  get discrete() { return this.params.grille && DISCRETES.has(this.params.regle); }
  get regle() { return this.params.grille ? this.params.regle : "libre"; }

  // ---------- Grille ----------
  redimensionner(L, H) {
    this.L = L; this.H = H;
    this.calculerGrille();
    if (this.params.grille && this.params.regle !== "aucune") this.caser();
  }
  calculerGrille() {
    const c = this.params.case;
    this.cols = Math.max(1, Math.floor(this.L / c));
    this.rows = Math.max(1, Math.floor(this.H / c));
    this.ox = (this.L - this.cols * c) / 2;
    this.oy = (this.H - this.rows * c) / 2;
  }
  centreX(i) { return this.ox + (i + 0.5) * this.params.case; }
  centreY(j) { return this.oy + (j + 0.5) * this.params.case; }
  caseDe(x, y) {
    const c = this.params.case;
    return [Math.min(this.cols - 1, Math.max(0, Math.floor((x - this.ox) / c))), Math.min(this.rows - 1, Math.max(0, Math.floor((y - this.oy) / c)))];
  }
  // En grille, une forme garde sa propre taille, plafonnée aux trois quarts de la case
  rayonCase(r = this.params.taille) { return Math.min(r, this.params.case * 0.75); }

  occupation(sauf = null) {
    const occ = new Map();
    for (const f of this.formes) if (f !== sauf && !f.mort && !f.tenue) occ.set(f.ci + f.cj * this.cols, f);
    return occ;
  }
  // Case libre la plus proche (recherche en anneaux carrés)
  caseLibre(i0, j0, occ) {
    const max = Math.max(this.cols, this.rows);
    for (let d = 0; d <= max; d++) {
      let meilleur = null, md = Infinity;
      for (let j = j0 - d; j <= j0 + d; j++) for (let i = i0 - d; i <= i0 + d; i++) {
        if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== d) continue;
        if (i < 0 || j < 0 || i >= this.cols || j >= this.rows || occ.has(i + j * this.cols)) continue;
        const dd = (i - i0) ** 2 + (j - j0) ** 2;
        if (dd < md) { md = dd; meilleur = [i, j]; }
      }
      if (meilleur) return meilleur;
    }
    return null;
  }
  // Range toutes les formes dans une case (changement de règle, de taille de case, d'écran)
  caser() {
    this.calculerGrille();
    if (!this.discrete) return;
    const occ = new Map(), garder = [];
    const tri = [...this.formes].filter((f) => !f.mort).sort((a, b) => b.y - a.y);
    for (const f of tri) {
      const [i, j] = this.caseDe(f.x, f.y);
      const c = this.caseLibre(i, j, occ);
      if (!c) continue;
      this.envoyer(f, c[0], c[1]);
      occ.set(c[0] + c[1] * this.cols, f);
      f.rc = this.rayonCase(f.libreR);
      f.rotC = Math.round(f.rot / (Math.PI / 2)) * (Math.PI / 2);
      f.vx = f.vy = 0;
      garder.push(f);
    }
    this.formes = garder;
  }
  // Démarre une glissade de la position actuelle vers le centre d'une case
  envoyer(f, i, j) {
    f.ci = i; f.cj = j; f.x0 = f.x; f.y0 = f.y; f.u = 0;
  }

  changerRegle(regle) {
    this.params.regle = regle;
    this.battement = 0; this.generation = 0;
    for (const f of this.formes) { f.vx = f.vy = 0; f.rc = f.libreR || f.r; }
    if (this.params.grille && regle !== "aucune") {
      for (const f of this.formes) if (!f.libreR) f.libreR = f.r;
      if (DISCRETES.has(regle)) this.caser();
    }
    if (!this.discrete) for (const f of this.formes) if (f.libreR) { f.rc = f.libreR; }
  }
  changerGrille(oui) {
    this.params.grille = oui;
    this.changerRegle(this.params.regle);
  }
  changerCase(c) {
    this.params.case = c;
    this.calculerGrille();
    if (this.discrete) this.caser();
  }

  // ---------- Formes ----------
  creer(x, y, type, r) {
    return {
      id: idSuivant++, x, y, vx: 0, vy: 0, r: 0, rc: r, libreR: r, rot: 0, rotC: 0, vr: (this.r() - 0.5) * 0.6,
      a: type, b: type, m: 0, morph: false,
      nuance: 0.35 + this.r() * 0.65, e: 0, ec: 1, mort: false, tenue: false,
      phase: this.r() * 100, prochaineMeta: 3 + this.r() * 6,
      ci: 0, cj: 0, x0: x, y0: y, u: 1, dir: Math.floor(this.r() * 4),
    };
  }

  // Pose une forme ; en mode discret, dans la case visée si elle est libre. Renvoie la forme ou null.
  ajouter(x, y, type, rayon = this.params.taille) {
    if (this.formes.length >= this.max) return null;
    if (this.discrete) {
      const [i, j] = this.caseDe(x, y);
      if (this.occupation().has(i + j * this.cols)) return null;
      const f = this.creer(this.centreX(i), this.centreY(j), type, this.rayonCase(rayon));
      f.libreR = rayon; f.ci = i; f.cj = j; f.r = f.rc;
      this.formes.push(f);
      return f;
    }
    const f = this.creer(x, y, type, rayon);
    f.r = rayon;
    if (this.params.grille && this.params.regle === "aimant") f.rotC = 0;
    this.formes.push(f);
    return f;
  }

  retirer(f) { f.mort = true; f.ec = 0; }
  vider() { for (const f of this.formes) this.retirer(f); }

  // Forme sous le point (x, y), la plus « profonde » d'abord
  toucher(x, y, marge = 4) {
    let meilleur = null, md = marge;
    for (const f of this.formes) {
      if (f.mort) continue;
      const d = distance(f, x, y);
      if (d < md) { md = d; meilleur = f; }
    }
    return meilleur;
  }

  metamorphoser(f, type) {
    if (f.morph) { f.a = f.b; f.m = 0; }
    if (type === f.a) return;
    f.b = type; f.m = 0; f.morph = true;
  }

  // Prise et relâche au pointeur
  prendre(f) { f.tenue = true; f.vx = f.vy = 0; }
  lacher(f, vx = 0, vy = 0) {
    f.tenue = false;
    if (this.discrete) {
      const [i, j] = this.caseDe(f.x, f.y);
      const c = this.caseLibre(i, j, this.occupation(f));
      if (!c) { this.retirer(f); return; }
      this.envoyer(f, c[0], c[1]);
    } else { f.vx = vx; f.vy = vy; }
  }

  // Remplit la scène au hasard selon la règle en cours
  semer(types = [0, 1, 2, 3, 4, 5]) {
    const choisir = () => types[Math.floor(this.r() * types.length)];
    if (this.discrete) {
      const occ = this.occupation();
      const densite = this.params.regle === "vie" ? 0.3 : this.params.regle === "chute" ? 0.18 : 0.1;
      // En vie, on sème une zone centrale pour laisser l'automate respirer
      const zi = this.params.regle === "vie" ? Math.floor(this.cols * 0.2) : 0, zj = this.params.regle === "vie" ? Math.floor(this.rows * 0.2) : 0;
      for (let j = zj; j < this.rows - zj; j++) for (let i = zi; i < this.cols - zi; i++) {
        if (occ.has(i + j * this.cols) || this.r() > densite) continue;
        const f = this.ajouter(this.centreX(i), this.centreY(j), choisir());
        if (!f) return;
        f.r = 0; f.e = 0;
      }
      return;
    }
    const n = 7 + Math.floor(this.r() * 5);
    for (let k = 0; k < n; k++) {
      const x = this.L * (0.15 + this.r() * 0.6), y = this.H * (0.2 + this.r() * 0.6);
      const f = this.ajouter(x, y, choisir(), this.params.taille * (0.6 + this.r() * 0.8));
      if (!f) return;
      f.vx = (this.r() - 0.5) * 120; f.vy = (this.r() - 0.5) * 120; f.rot = this.r() * Math.PI * 2;
    }
  }

  // ---------- Pas de simulation ----------
  pas(dt) {
    this.t += dt;
    const P = this.params;
    const regle = this.regle;

    // Apparition, disparition, taille cible, métamorphose
    const lisse = 1 - Math.exp(-10 * dt), lisseR = 1 - Math.exp(-8 * dt);
    for (const f of this.formes) {
      f.e += (f.ec - f.e) * lisse;
      f.r += (f.rc - f.r) * lisseR;
      if (f.morph) {
        f.m = Math.min(1, f.m + dt / 0.9);
        if (f.m >= 1) { f.a = f.b; f.m = 0; f.morph = false; }
      } else if (P.metamorphose && !f.mort) {
        f.prochaineMeta -= dt;
        if (f.prochaineMeta <= 0) {
          f.prochaineMeta = 3 + this.r() * 6;
          this.metamorphoser(f, (f.a + 1 + Math.floor(this.r() * 5)) % 6);
        }
      }
    }
    this.formes = this.formes.filter((f) => !(f.mort && f.e < 0.02));

    if (this.discrete) this.pasDiscret(dt);
    else this.pasContinu(dt, regle);
  }

  pasContinu(dt, regle) {
    const P = this.params, F = this.formes, n = F.length;
    const aimant = regle === "aimant";
    const ax = new Float32Array(n), ay = new Float32Array(n);

    // Attraction douce entre formes proches, et un léger écart quand elles se recouvrent trop
    const att = P.attraction * 260, portee = 3.2;
    for (let i = 0; i < n; i++) {
      const a = F[i]; if (a.mort) continue;
      for (let j = i + 1; j < n; j++) {
        const b = F[j]; if (b.mort) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) + 1e-3;
        const somme = a.r + b.r, D = somme * portee;
        if (d > D) continue;
        let f = att * (1 - d / D) * Math.min(1, d / somme);
        if (d < somme * 0.95) f -= 1100 * (1 - d / (somme * 0.95));
        const fx = (dx / d) * f, fy = (dy / d) * f;
        ax[i] += fx; ay[i] += fy; ax[j] -= fx; ay[j] -= fy;
      }
    }

    const c = P.case;
    for (let i = 0; i < n; i++) {
      const f = F[i];
      if (f.tenue || f.mort) continue;
      // Dérive : un courant lent propre à chaque forme
      const t = this.t * 0.35 + f.phase;
      const ang = Math.sin(t * 1.3) * 2.1 + Math.sin(t * 0.71 + 1.7) * 1.6 + f.phase;
      const dv = P.derive * 90;
      ax[i] += Math.cos(ang) * dv; ay[i] += Math.sin(ang) * dv;
      f.vr += Math.sin(t * 0.9 + f.phase) * P.derive * 0.8 * dt;

      let amort = 1.1;
      if (aimant) {
        const [ci, cj] = this.caseDe(f.x, f.y);
        const kx = this.centreX(ci) - f.x, ky = this.centreY(cj) - f.y;
        ax[i] += kx * 70; ay[i] += ky * 70;
        amort = 6;
        const q = Math.PI / 2, cible = Math.round(f.rot / q) * q;
        f.vr += (cible - f.rot) * 30 * dt; f.vr *= Math.exp(-6 * dt);
      }
      f.vx += ax[i] * dt; f.vy += ay[i] * dt;
      const fr = Math.exp(-amort * dt);
      f.vx *= fr; f.vy *= fr;
      const v = Math.hypot(f.vx, f.vy), vmax = 900;
      if (v > vmax) { f.vx *= vmax / v; f.vy *= vmax / v; }
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.vr *= Math.exp(-0.6 * dt);
      f.rot += f.vr * dt;

      // Rebonds sur les bords
      const m = f.r * 0.9;
      if (f.x < m) { f.x = m; f.vx = Math.abs(f.vx) * 0.7; }
      if (f.x > this.L - m) { f.x = this.L - m; f.vx = -Math.abs(f.vx) * 0.7; }
      if (f.y < m) { f.y = m; f.vy = Math.abs(f.vy) * 0.7; }
      if (f.y > this.H - m) { f.y = this.H - m; f.vy = -Math.abs(f.vy) * 0.7; }
    }
  }

  pasDiscret(dt) {
    const P = this.params, regle = P.regle;
    const duree = 1 / P.cadence;
    // Glissade vers la case cible pendant 75 % du battement, puis repos
    const glisse = Math.max(0.06, duree * 0.75);
    for (const f of this.formes) {
      f.rc = this.rayonCase(f.libreR);
      if (f.tenue) continue;
      f.u = Math.min(1, f.u + dt / glisse);
      const e = f.u * f.u * (3 - 2 * f.u);
      f.x = f.x0 + (this.centreX(f.ci) - f.x0) * e;
      f.y = f.y0 + (this.centreY(f.cj) - f.y0) * e;
      f.rot += (f.rotC - f.rot) * (1 - Math.exp(-12 * dt));
    }
    this.battement += dt;
    if (this.battement < duree) return;
    this.battement -= duree;
    if (this.battement > duree) this.battement = 0;
    this.generation++;
    if (regle === "marche") this.battreMarche();
    else if (regle === "chute") this.battreChute();
    else if (regle === "vie") this.battreVie();
  }

  battreMarche() {
    const occ = this.occupation(), C = this.cols;
    const ordre = this.formes.filter((f) => !f.mort && !f.tenue).sort(() => this.r() - 0.5);
    for (const f of ordre) {
      occ.delete(f.ci + f.cj * C);
      if (this.r() < 0.06) f.dir = (f.dir + (this.r() < 0.5 ? 1 : 3)) % 4; // virage spontané, rare
      let bouge = false;
      for (const virage of [0, 1, 3, 2]) {
        const d = (f.dir + virage) % 4, i = f.ci + DIRS[d][0], j = f.cj + DIRS[d][1];
        if (i < 0 || j < 0 || i >= C || j >= this.rows || occ.has(i + j * C)) continue;
        if (virage) { f.rotC += virage === 3 ? -Math.PI / 2 : virage === 1 ? Math.PI / 2 : Math.PI; f.dir = d; }
        this.envoyer(f, i, j); bouge = true;
        break;
      }
      if (!bouge) f.u = 1;
      occ.set(f.ci + f.cj * C, f);
    }
  }

  battreChute() {
    const occ = this.occupation(), C = this.cols, R = this.rows;
    const vivantes = this.formes.filter((f) => !f.mort && !f.tenue).sort((a, b) => b.cj - a.cj);
    const bougees = new Set();
    for (const f of vivantes) {
      const libre = (i, j) => i >= 0 && i < C && j < R && !occ.has(i + j * C);
      let cible = null;
      if (libre(f.ci, f.cj + 1)) cible = [f.ci, f.cj + 1];
      else {
        const cotes = this.r() < 0.5 ? [-1, 1] : [1, -1];
        for (const s of cotes) if (libre(f.ci + s, f.cj + 1) && libre(f.ci + s, f.cj)) { cible = [f.ci + s, f.cj + 1]; break; }
      }
      if (!cible) continue;
      occ.delete(f.ci + f.cj * C);
      this.envoyer(f, cible[0], cible[1]);
      occ.set(f.ci + f.cj * C, f);
      bougees.add(f);
    }
    // Rangée complète et immobile : elle se dissout
    for (let j = 0; j < R; j++) {
      let pleine = true;
      for (let i = 0; i < C && pleine; i++) { const f = occ.get(i + j * C); if (!f || bougees.has(f)) pleine = false; }
      if (pleine) for (let i = 0; i < C; i++) this.retirer(occ.get(i + j * C));
    }
    // Pluie : une forme tombe du haut de temps en temps
    if (this.params.pluie && this.generation % 3 === 0) {
      const i = Math.floor(this.r() * C);
      if (!occ.has(i)) {
        const types = this.typesPluie || [0, 1, 2, 3, 4, 5];
        const f = this.ajouter(this.centreX(i), this.centreY(0) - this.params.case, types[Math.floor(this.r() * types.length)]);
        if (f) { f.ci = i; f.cj = 0; f.x0 = f.x; f.y0 = f.y; f.u = 0; f.e = 0.4; }
      }
    }
  }

  battreVie() {
    const C = this.cols, R = this.rows, occ = this.occupation();
    const voisins = new Map(); // case -> liste des voisines vivantes
    for (const [k, f] of occ) {
      const i = k % C, j = (k - i) / C;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ii = (i + di + C) % C, jj = (j + dj + R) % R, kk = ii + jj * C;
        let l = voisins.get(kk); if (!l) voisins.set(kk, (l = []));
        l.push(f);
      }
    }
    // Survie
    for (const [k, f] of occ) {
      const n = voisins.get(k)?.length || 0;
      if (n < 2 || n > 3) this.retirer(f);
    }
    // Naissances
    for (const [k, l] of voisins) {
      if (l.length !== 3 || occ.has(k) || this.formes.length >= this.max) continue;
      const i = k % C, j = (k - i) / C;
      const compte = [0, 0, 0, 0, 0, 0];
      let nu = 0;
      for (const v of l) { compte[v.morph ? v.b : v.a]++; nu += v.nuance; }
      let t = l[0].a; for (let q = 0; q < 6; q++) if (compte[q] > compte[t]) t = q;
      let lr = 0; for (const v of l) lr += v.libreR;
      const f = this.creer(this.centreX(i), this.centreY(j), t, this.rayonCase(lr / 3));
      f.r = f.rc; f.ci = i; f.cj = j; f.nuance = nu / 3; f.vr = 0;
      f.libreR = lr / 3;
      this.formes.push(f);
    }
  }
}

// Rayon englobant utile au rendu
export function rayonInfluence(f, portee) { return f.r * f.e * ETENDUE + portee; }
