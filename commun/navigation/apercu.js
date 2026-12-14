// Aperçus de l'accueil pour les expériences de navigation : une version dessinée en Canvas 2D,
// qui rejoue seule le mouvement de chaque navigation (aucune interaction).
import { dessinerFond } from "../fond.js";
import { PROJETS, encre } from "./projets.js";

const N = PROJETS.length;
const lisse = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const boucler = (d) => ((((d + N / 2) % N) + N) % N) - N / 2;
// Avance par crans : un élément toutes les 2 s, avec un glissement doux entre deux
const crans = (t, duree = 2) => Math.floor(t / duree) + lisse(((t / duree) % 1) * 2.2 - 1.2);

function carte(ctx, p, x, y, w, h, r = 8, texte = true) {
  ctx.fillStyle = p.couleur;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  if (!texte || w < 30) return;
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.clip();
  ctx.fillStyle = encre(p); ctx.globalAlpha = 0.85;
  const fs = Math.min(h * 0.42, w * 0.32);
  ctx.font = `italic 900 ${fs}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  ctx.textBaseline = "middle"; ctx.textAlign = "center";
  ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-0.12);
  ctx.fillText(p.nom.toUpperCase(), 0, 0);
  ctx.restore();
}

export function creerApercuNavigation(type, canvas, teinte) {
  const ctx = canvas.getContext("2d");
  const fond = document.createElement("canvas");
  let W = 1, H = 1, dpr = 1, t = 0;
  const dessins = {
    liste() {
      const pos = crans(t), cy = H * 0.46;
      ctx.textBaseline = "middle"; ctx.textAlign = "left";
      for (let i = 0; i < N; i++) {
        const d = boucler(i - pos), a = Math.abs(d);
        if (a > 3) continue;
        const s = 0.42 + 0.58 * Math.exp(-a * a * 1.5);
        ctx.globalAlpha = Math.max(0, 1.1 - a * 0.32);
        ctx.fillStyle = a < 0.5 ? "#f3f4f0" : "#a3a6a0";
        ctx.font = `italic 900 ${H * 0.16 * s}px "Barlow Condensed", "Arial Narrow", sans-serif`;
        ctx.fillText(PROJETS[i].nom.toUpperCase(), W * 0.08, cy + Math.sign(d) * (H * 0.14 * a + H * 0.06 * lisse(Math.min(1, a))));
      }
      ctx.globalAlpha = 1;
      const p = PROJETS[((Math.round(pos) % N) + N) % N];
      carte(ctx, p, W * 0.6, H * 0.24, W * 0.32, H * 0.44, 10);
    },
    defile() {
      const pos = crans(t), h = H * 0.56, wb = Math.max(W * 0.075, (W * 1.2) / (N - 1.5)), we = wb * 2.6, g = 6;
      const ib = (a) => { const u = 1 - Math.min(1, a); return 0.5 - (u ** 3 - u ** 4 / 2); };
      for (let i = 0; i < N; i++) {
        const d = boucler(i - pos), a = Math.abs(d), w = wb + (we - wb) * lisse(1 - a);
        const x = W / 2 + Math.sign(d) * ((wb + g) * a + (we - wb) * ib(a)) - w / 2;
        carte(ctx, PROJETS[i], x, H * 0.48 - h / 2, w, h, 4, a < 0.6);
      }
    },
    planche() {
      const cw = W * 0.2, ch = cw * 0.58, cx = t * 18, cy = t * 9, TW = W * 1.6, TH = H * 1.8;
      const phase = (t % 6) / 6, regroupe = lisse(Math.min(1, phase * 6 - 2)) * lisse(Math.min(1, (1 - phase) * 6));
      const cible = Math.floor(t / 6) % N;
      for (let k = 0; k < 24; k++) {
        const p = PROJETS[k % N], col = k % 6, rang = Math.floor(k / 6);
        let x = ((col * TW / 6 + (rang % 2) * TW / 12 - cx) % TW + TW) % TW - cw;
        let y = ((rang * TH / 4 + (col % 3) * 14 - cy) % TH + TH) % TH - ch;
        if (p === PROJETS[cible]) { x += (W / 2 - cw / 2 + (k >= N ? cw * 0.4 : -cw * 0.3) - x) * regroupe; y += (H / 2 - ch / 2 + (k >= N ? ch * 0.35 : -ch * 0.3) - y) * regroupe; }
        ctx.globalAlpha = p === PROJETS[cible] ? 1 : 1 - regroupe * 0.6;
        carte(ctx, p, x, y, cw, ch, 6);
      }
      ctx.globalAlpha = 1;
    },
    arc() {
      const pos = crans(t), ch = H * 0.2, cw = ch * 1.65, R = H * 0.6, cx = W * 0.62 + R, cy = H * 0.48, pa = (ch * 1.1) / R;
      const ordre = PROJETS.map((p, i) => ({ p, d: boucler(i - pos) })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
      for (const { p, d } of ordre) {
        const ang = d * pa;
        if (Math.abs(ang) > 1.4) continue;
        const s = 1 - 0.45 * (1 - Math.exp(-d * d * 0.6));
        const x = cx - R * Math.cos(ang), y = cy + R * Math.sin(ang);
        carte(ctx, p, x - (cw * s) / 2, y - (ch * s) / 2, cw * s, ch * s, 8, Math.abs(d) < 1.5);
      }
      ctx.fillStyle = "#f3f4f0"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.font = `italic 900 ${H * 0.12}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      ctx.fillText(PROJETS[((Math.round(pos) % N) + N) % N].nom.toUpperCase(), W * 0.07, H * 0.52);
    },
    bento() {
      const k = Math.floor(t / 2.2) % 6, f = lisse(((t / 2.2) % 1) * 4);
      const g = 6, x0 = W * 0.3, y0 = H * 0.1, w = W * 0.64, h = H * 0.56;
      const base = { col: [0.37, 0.63], gauche: [0.66, 0.34], rangs: [0.5, 0.5], r1: [0.62, 0.38], r2: [0.38, 0.62] };
      const chemins = [[["col", 0], ["gauche", 0]], [["col", 0], ["gauche", 1]], [["col", 1], ["rangs", 0], ["r1", 0]], [["col", 1], ["rangs", 0], ["r1", 1]], [["col", 1], ["rangs", 1], ["r2", 0]], [["col", 1], ["rangs", 1], ["r2", 1]]];
      const prev = (k + 5) % 6, ws = JSON.parse(JSON.stringify(base));
      for (const [n, j] of chemins[k]) ws[n][j] *= 1 + 0.9 * f;
      for (const [n, j] of chemins[prev]) ws[n][j] *= 1 + 0.9 * (1 - f);
      const rep = (d, l, v) => { const s = v.reduce((a, b) => a + b, 0), u = l - g * (v.length - 1); let x = d; return v.map((q) => { const seg = [x, (u * q) / s]; x += seg[1] + g; return seg; }); };
      const [[ax, aw], [bx, bw]] = rep(x0, w, ws.col), r = [];
      rep(y0, h, ws.gauche).forEach(([y, hh]) => r.push([ax, y, aw, hh]));
      const [[y1, h1], [y2, h2]] = rep(y0, h, ws.rangs);
      rep(bx, bw, ws.r1).forEach(([x, ww]) => r.push([x, y1, ww, h1]));
      rep(bx, bw, ws.r2).forEach(([x, ww]) => r.push([x, y2, ww, h2]));
      r.forEach(([x, y, ww, hh], j) => carte(ctx, PROJETS[j], x, y, ww, hh, 8));
    },
  };
  return {
    redimensionner(w, h, d) {
      W = w; H = h; dpr = d;
      fond.width = canvas.width = Math.round(W * dpr);
      fond.height = canvas.height = Math.round(H * dpr);
      dessinerFond(fond, dpr, teinte);
    },
    pas(dt) { t += dt; },
    dessiner() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(fond, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dessins[type]();
    },
  };
}
