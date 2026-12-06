// Ce qu'on pose autour du blob : murs (pinceau, rectangle, cercle), flocons d'avoine, sel, gomme.
// Chaque geste est une opération gardée dans une liste (annuler, redimensionner = tout rejouer).
// Trois cibles :
//   - le milieu du calcul (résolution de la piste) : R = mur, G = avoine, B = sel, envoyé au GPU ;
//   - deux masques à la résolution de l'écran (murs, sel), composés en formes graphiques sobres ;
//   - la liste des flocons, qui sert aussi à calculer l'odeur (distance qui contourne les murs).

const RAYON_FLOCON = 6;

function toile(w = 1, h = 1) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
function alea(g) { let s = g >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

export class Objets {
  constructor(vue) {
    this.vue = vue;              // canvas affiché (px CSS × dpr)
    this.ops = [];
    this.flocons = [];
    this.L = 1; this.H = 1; this.dpr = 1; this.k = 1;
    this.mur = toile(); this.sel = toile(); this.tmp = toile();
    this.milieu = toile();
    this.sale = { milieu: true, vue: true, odeur: true };
  }

  redimensionner(L, H, dpr, k) {
    Object.assign(this, { L, H, dpr, k });
    for (const c of [this.mur, this.sel, this.tmp, this.vue]) { c.width = Math.round(L * dpr); c.height = Math.round(H * dpr); }
    this.milieu.width = Math.max(2, Math.round(L * k)); this.milieu.height = Math.max(2, Math.round(H * k));
    this.motifs = null;
    this.rejouer();
  }

  // ---------- Opérations ----------
  commencer(op) { this.ops.push(op); this.dessinerOp(op, true); return op; }
  prolonger(op, x, y) {
    const n = op.pts.length;
    if (n >= 2 && Math.hypot(x - op.pts[n - 2], y - op.pts[n - 1]) < 2) return;
    op.pts.push(x, y);
    this.segment(op, op.pts.length / 2 - 1);
  }
  ajouterFlocon(x, y, r = RAYON_FLOCON, graine = Math.random() * 1e9) {
    const op = { k: "avoine", x, y, r, graine: Math.floor(graine) };
    this.ops.push(op); this.dessinerOp(op, true); return op;
  }
  annuler() { if (!this.ops.length) return false; this.ops.pop(); this.rejouer(); return true; }
  vider() { this.ops = []; this.rejouer(); }

  rejouer() {
    const m = this.milieu.getContext("2d");
    m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = "source-over";
    m.fillStyle = "#000"; m.fillRect(0, 0, this.milieu.width, this.milieu.height);
    for (const c of [this.mur, this.sel]) { const g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); }
    this.flocons = [];
    for (const op of this.ops) this.dessinerOp(op, false);
    this.sale.milieu = this.sale.vue = this.sale.odeur = true;
  }

  // Contextes : [milieu (échelle k), masque (échelle dpr)] pour un type d'objet
  cibles(type) {
    const m = this.milieu.getContext("2d"); m.setTransform(this.k, 0, 0, this.k, 0, 0);
    const out = [];
    if (type === "mur" || type === "gomme") { const g = this.mur.getContext("2d"); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); out.push(g); }
    if (type === "sel" || type === "gomme") { const g = this.sel.getContext("2d"); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); out.push(g); }
    // Au calcul, chaque type a son canal ; on additionne (lighter) pour ne pas effacer les autres canaux.
    // La gomme efface tout : on remet du noir opaque.
    const couleurMilieu = { mur: "#ff0000", sel: "#0000ff", gomme: "#000000" }[type];
    m.globalCompositeOperation = type === "gomme" ? "source-over" : "lighter";
    m.fillStyle = m.strokeStyle = couleurMilieu;
    for (const g of out) { g.globalCompositeOperation = type === "gomme" ? "destination-out" : "source-over"; g.fillStyle = g.strokeStyle = "#fff"; }
    return [m, ...out];
  }

  dessinerOp(op, direct) {
    if (op.k === "avoine") {
      this.flocons.push(op);
      const m = this.milieu.getContext("2d");
      m.setTransform(this.k, 0, 0, this.k, 0, 0); m.globalCompositeOperation = "lighter";
      const R = op.r * 1.6, g = m.createRadialGradient(op.x, op.y, 0, op.x, op.y, R);
      g.addColorStop(0, "rgb(0,255,0)"); g.addColorStop(0.6, "rgb(0,150,0)"); g.addColorStop(1, "rgb(0,0,0)");
      m.fillStyle = g; m.beginPath(); m.arc(op.x, op.y, R, 0, Math.PI * 2); m.fill();
    } else if (op.forme === "trait") {
      if (op.k === "gomme") this.retirerFlocons(op, 0);
      for (let i = 0; i < op.pts.length / 2; i++) this.segment(op, i, true);
    } else {
      for (const g of this.cibles(op.k)) {
        g.beginPath();
        if (op.forme === "rect") g.rect(Math.min(op.x0, op.x1), Math.min(op.y0, op.y1), Math.abs(op.x1 - op.x0), Math.abs(op.y1 - op.y0));
        else g.arc(op.x, op.y, op.r, 0, Math.PI * 2);
        g.fill();
      }
    }
    this.sale.milieu = this.sale.vue = this.sale.odeur = true;
  }

  segment(op, i) {
    const p = op.pts, x1 = p[i * 2], y1 = p[i * 2 + 1], x0 = i ? p[i * 2 - 2] : x1, y0 = i ? p[i * 2 - 1] : y1;
    for (const g of this.cibles(op.k)) {
      g.lineCap = g.lineJoin = "round"; g.lineWidth = op.r * 2;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 + (x0 === x1 && y0 === y1 ? 0.01 : 0), y1); g.stroke();
    }
    if (op.k === "gomme") this.retirerFlocons(op, i);
    this.sale.milieu = this.sale.vue = this.sale.odeur = true;
  }

  retirerFlocons(op, i) {
    const x = op.pts[i * 2], y = op.pts[i * 2 + 1];
    if (x === undefined) return;
    const avant = this.flocons.length;
    this.flocons = this.flocons.filter((f) => Math.hypot(f.x - x, f.y - y) > op.r + f.r * 0.5);
    if (this.flocons.length !== avant) this.sale.vue = this.sale.odeur = true;
  }

  murEn(x, y) {
    const c = this.milieu, i = Math.floor(y * this.k), j = Math.floor(x * this.k);
    if (i < 0 || j < 0 || i >= c.height || j >= c.width) return true;
    return c.getContext("2d").getImageData(j, i, 1, 1).data[0] > 127;
  }

  // ---------- Affichage ----------
  creerMotifs() {
    const d = this.dpr, ctx = this.vue.getContext("2d");
    // Hachures des murs
    const h = toile(Math.round(10 * d), Math.round(10 * d)), g = h.getContext("2d");
    g.strokeStyle = "rgba(255,255,255,.13)"; g.lineWidth = d;
    g.beginPath(); for (let k = -1; k <= 1; k++) { g.moveTo(k * 10 * d, 10 * d); g.lineTo((k + 1) * 10 * d, 0); } g.stroke();
    // Grains de sel
    const s = toile(Math.round(14 * d), Math.round(14 * d)), gs = s.getContext("2d"), r = alea(11);
    gs.fillStyle = "rgba(255,255,255,.55)";
    for (let k = 0; k < 7; k++) { const x = r() * 14 * d, y = r() * 14 * d, t = (0.8 + r() * 1.2) * d; gs.fillRect(x, y, t, t); }
    this.motifs = { hachures: ctx.createPattern(h, "repeat"), sel: ctx.createPattern(s, "repeat") };
  }

  composer() {
    if (!this.motifs) this.creerMotifs();
    const v = this.vue.getContext("2d"), t = this.tmp.getContext("2d"), W = this.vue.width, H = this.vue.height, d = this.dpr;
    v.setTransform(1, 0, 0, 1, 0, 0); v.clearRect(0, 0, W, H);
    // Sel : zone grenue, liseré pointillé
    t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = "source-over"; t.clearRect(0, 0, W, H);
    t.drawImage(this.sel, 0, 0);
    t.globalCompositeOperation = "source-in";
    t.fillStyle = "rgba(255,255,255,.07)"; t.fillRect(0, 0, W, H);
    t.globalCompositeOperation = "source-atop"; t.fillStyle = this.motifs.sel; t.fillRect(0, 0, W, H);
    v.drawImage(this.tmp, 0, 0);
    // Flocons d'avoine : petites lamelles claires
    v.setTransform(d, 0, 0, d, 0, 0);
    for (const f of this.flocons) {
      const r = alea(f.graine);
      for (let k = 0; k < 3; k++) {
        const a = r() * Math.PI, ox = (r() - 0.5) * f.r * 1.1, oy = (r() - 0.5) * f.r * 1.1, rx = f.r * (0.55 + r() * 0.25), ry = f.r * (0.36 + r() * 0.16);
        v.beginPath(); v.ellipse(f.x + ox, f.y + oy, rx, ry, a, 0, Math.PI * 2);
        v.fillStyle = k === 2 ? "#f4ecd8" : "#ddd0b0"; v.fill();
        v.strokeStyle = "rgba(60,48,30,.55)"; v.lineWidth = 0.8; v.stroke();
      }
    }
    v.setTransform(1, 0, 0, 1, 0, 0);
    // Murs : liseré clair (masque décalé), puis aplat hachuré
    t.globalCompositeOperation = "source-over"; t.clearRect(0, 0, W, H);
    t.drawImage(this.mur, 0, 0);
    t.globalCompositeOperation = "source-in"; t.fillStyle = "rgba(235,238,245,.55)"; t.fillRect(0, 0, W, H);
    const e = 1.5 * d;
    for (const [dx, dy] of [[e, 0], [-e, 0], [0, e], [0, -e], [e * 0.7, e * 0.7], [-e * 0.7, e * 0.7], [e * 0.7, -e * 0.7], [-e * 0.7, -e * 0.7]]) v.drawImage(this.tmp, dx, dy);
    t.globalCompositeOperation = "source-over"; t.clearRect(0, 0, W, H);
    t.drawImage(this.mur, 0, 0);
    t.globalCompositeOperation = "source-in"; t.fillStyle = "#24262d"; t.fillRect(0, 0, W, H);
    t.globalCompositeOperation = "source-atop"; t.fillStyle = this.motifs.hachures; t.fillRect(0, 0, W, H);
    v.drawImage(this.tmp, 0, 0);
    this.sale.vue = false;
  }

  // ---------- Odeur de l'avoine ----------
  // Distance la plus courte jusqu'au flocon le plus proche, en contournant les murs (Dijkstra sur une grille de 4 px),
  // puis odeur = 1 - distance / portée, élevée au carré pour une pente plus forte près du flocon.
  odeur(portee) {
    const g = 4, gw = Math.max(2, Math.ceil(this.L / g)), gh = Math.max(2, Math.ceil(this.H / g)), n = gw * gh;
    const petit = toile(gw, gh), pc = petit.getContext("2d", { willReadFrequently: true });
    pc.drawImage(this.mur, 0, 0, gw, gh);
    const px = pc.getImageData(0, 0, gw, gh).data;
    const dist = new Float32Array(n).fill(Infinity), bloque = new Uint8Array(n);
    for (let i = 0; i < n; i++) bloque[i] = px[i * 4 + 3] > 60 ? 1 : 0;
    // tas binaire (indices) ordonné par distance
    const tas = new Int32Array(n * 4); let taille = 0;
    const pousser = (i) => {
      let k = taille++; tas[k] = i;
      while (k > 0) { const pa = (k - 1) >> 1; if (dist[tas[pa]] <= dist[tas[k]]) break; [tas[pa], tas[k]] = [tas[k], tas[pa]]; k = pa; }
    };
    const extraire = () => {
      const r = tas[0]; tas[0] = tas[--taille]; let k = 0;
      for (;;) {
        const l = k * 2 + 1, d = l + 1; let m = k;
        if (l < taille && dist[tas[l]] < dist[tas[m]]) m = l;
        if (d < taille && dist[tas[d]] < dist[tas[m]]) m = d;
        if (m === k) break; [tas[m], tas[k]] = [tas[k], tas[m]]; k = m;
      }
      return r;
    };
    for (const f of this.flocons) {
      const ci = Math.floor(f.x / g), cj = Math.floor(f.y / g);
      if (ci < 0 || cj < 0 || ci >= gw || cj >= gh) continue;
      const i = cj * gw + ci;
      if (dist[i] > 0) { dist[i] = 0; pousser(i); }
    }
    // 16 voisins (dont les sauts de cavalier) : des courbes de niveau presque rondes, pas des octogones
    const r5 = Math.sqrt(5);
    const V = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, -1, Math.SQRT2],
      [2, 1, r5], [1, 2, r5], [-1, 2, r5], [-2, 1, r5], [-2, -1, r5], [-1, -2, r5], [1, -2, r5], [2, -1, r5]];
    while (taille > 0 && taille < tas.length - 8) {
      const i = extraire(), x = i % gw, y = (i / gw) | 0, di = dist[i];
      if (di * g > portee) break;
      for (const [dx, dy, c] of V) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const j = ny * gw + nx;
        if (bloque[j]) continue;
        // pas de passage en diagonale entre deux murs (cases traversées)
        if (dx && dy && (bloque[y * gw + nx] || bloque[ny * gw + x] || bloque[(y + Math.sign(dy)) * gw + x + Math.sign(dx)])) continue;
        if (di + c < dist[j]) { dist[j] = di + c; pousser(j); }
      }
    }
    const brut = new Float32Array(n), out = new Float32Array(n);
    for (let i = 0; i < n; i++) { const v = Math.max(0, 1 - (dist[i] * g) / portee); brut[i] = v * v; }
    // un léger flou (3 × 3, sans traverser les murs) efface les marches de la grille
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x; if (bloque[i]) continue;
      let s = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const j = ny * gw + nx; if (bloque[j]) continue; s += brut[j]; c++;
      }
      out[i] = s / c;
    }
    this.sale.odeur = false;
    return { donnees: out, w: gw, h: gh };
  }
}

// ---------- Labyrinthe (parcours en profondeur) ----------
// Renvoie les murs (rectangles) et les centres de l'entrée et de la sortie.
export function labyrinthe(x, y, w, h, taille, graine = 1) {
  const r = alea(graine * 7919 + 13);
  const cols = Math.max(3, Math.floor(w / taille)), rows = Math.max(3, Math.floor(h / taille));
  const c = Math.min(w / cols, h / rows), ox = x + (w - cols * c) / 2, oy = y + (h - rows * c) / 2;
  const ep = Math.max(5, c * 0.16);
  // murs : droite[i] et bas[i] de chaque case
  const droite = new Uint8Array(cols * rows).fill(1), bas = new Uint8Array(cols * rows).fill(1), vu = new Uint8Array(cols * rows);
  const pile = [0]; vu[0] = 1;
  while (pile.length) {
    const i = pile[pile.length - 1], cx = i % cols, cy = (i / cols) | 0, voisins = [];
    if (cx > 0 && !vu[i - 1]) voisins.push([i - 1, "g"]);
    if (cx < cols - 1 && !vu[i + 1]) voisins.push([i + 1, "d"]);
    if (cy > 0 && !vu[i - cols]) voisins.push([i - cols, "h"]);
    if (cy < rows - 1 && !vu[i + cols]) voisins.push([i + cols, "b"]);
    if (!voisins.length) { pile.pop(); continue; }
    const [j, sens] = voisins[Math.floor(r() * voisins.length)];
    if (sens === "d") droite[i] = 0; else if (sens === "g") droite[j] = 0; else if (sens === "b") bas[i] = 0; else bas[j] = 0;
    vu[j] = 1; pile.push(j);
  }
  const murs = [];
  const rect = (x0, y0, x1, y1) => murs.push({ k: "mur", forme: "rect", x0, y0, x1, y1 });
  // cadre
  rect(ox - ep / 2, oy - ep / 2, ox + cols * c + ep / 2, oy + ep / 2);
  rect(ox - ep / 2, oy + rows * c - ep / 2, ox + cols * c + ep / 2, oy + rows * c + ep / 2);
  rect(ox - ep / 2, oy - ep / 2, ox + ep / 2, oy + rows * c + ep / 2);
  rect(ox + cols * c - ep / 2, oy - ep / 2, ox + cols * c + ep / 2, oy + rows * c + ep / 2);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, X = ox + (i + 1) * c, Y = oy + (j + 1) * c;
    if (i < cols - 1 && droite[k]) rect(X - ep / 2, Y - c - ep / 2, X + ep / 2, Y + ep / 2);
    if (j < rows - 1 && bas[k]) rect(X - c - ep / 2, Y - ep / 2, X + ep / 2, Y + ep / 2);
  }
  return { murs, entree: [ox + c / 2, oy + c / 2], sortie: [ox + cols * c - c / 2, oy + rows * c - c / 2], c };
}
