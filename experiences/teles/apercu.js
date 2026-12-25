// Aperçu léger pour l'accueil : la grappe est une image détourée de la vraie scène (écrans percés),
// et les programmes sont dessinés derrière, chacun à la place de son écran.
import { dessinerFond } from "../../commun/fond.js";

const TEINTE = "#f2efe6", LI = 715, HI = 945, L = 160, H = 120;
// Par écran : coin haut gauche, haut droit, bas gauche (pixels de l'image)
const ECRANS = [[265,363,415,357,265,474],[249,538,342,536,261,607],[161,407,249,408,157,481],[313,310,380,315,314,361],[463,339,606,339,466,454],[129,250,256,278,100,341],[361,471,431,483,352,523],[426,525,551,501,438,618],[201,464,280,483,188,524],[403,265,491,254,413,328],[261,195,380,161,284,281],[140,531,221,525,148,597],[367,560,448,569,356,618],[285,659,397,630,301,734],[450,304,519,309,452,363],[10,452,106,429,26,534],[182,225,249,210,189,274],[65,364,127,383,50,427],[534,438,597,436,532,498],[156,260,214,246,161,301],[177,620,241,615,189,669],[523,241,594,225,538,299],[427,150,522,181,423,222],[391,653,469,646,397,707],[607,350,686,335,626,437],[244,117,350,117,238,187]];

const image = new Image(); image.src = new URL("./apercu.webp", import.meta.url).href;

// Petits programmes en 2D : une image par chaîne, redessinée à chaque passage
const CHAINES = {
  neige(x, t, d) { for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() ** 1.6 * 240; d.data[i] = v; d.data[i + 1] = v; d.data[i + 2] = v * 1.05; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); },
  barres(x) { ["#c4c4c4", "#c4c400", "#00c4c4", "#00c400", "#c400c4", "#c40000", "#0000c4"].forEach((c, i) => { x.fillStyle = c; x.fillRect(i * L / 7, 0, L / 7 + 1, H * 0.7); }); x.fillStyle = "#101014"; x.fillRect(0, H * 0.7, L, H * 0.3); x.fillStyle = "#f0f0f0"; x.fillRect(L * 0.18, H * 0.74, L * 0.18, H * 0.26); },
  bleu(x, t) { x.fillStyle = "#1216d8"; x.fillRect(0, 0, L, H); x.fillStyle = "#f4f6ff"; x.font = "700 17px monospace"; x.textAlign = "center"; x.fillText("AUCUN SIGNAL", L / 2, H * 0.52); },
  couloir(x, t) { const g = x.createRadialGradient(L / 2, H / 2, 4, L / 2, H / 2, L * 0.6); g.addColorStop(0, "#5a4a16"); g.addColorStop(1, "#c9b152"); x.fillStyle = g; x.fillRect(0, 0, L, H); for (let i = 0; i < 6; i++) { const k = 1 / (0.35 + i - (t * 0.5) % 1 + 0.6); x.strokeStyle = `rgba(60,46,10,${0.55 * k})`; x.lineWidth = 9 * k; x.strokeRect(L / 2 - L * 0.6 * k, H / 2 - H * 0.6 * k, L * 1.2 * k, H * 1.2 * k); x.fillStyle = "rgba(255,250,215,.9)"; x.fillRect(L / 2 - 20 * k, H / 2 - H * 0.55 * k, 40 * k, 9 * k); } },
  ciel(x, t) { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#3f7fd6"); g.addColorStop(1, "#9cc6f0"); x.fillStyle = g; x.fillRect(0, 0, L, H); x.fillStyle = "rgba(255,255,255,.5)"; for (let i = 0; i < 9; i++) { x.beginPath(); x.ellipse((i * 53 + t * 7) % (L + 80) - 40, 24 + (i * 37) % 76, 30, 13, 0, 0, 7); x.fill(); } },
  coucher(x) { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#8d3f45"); g.addColorStop(0.58, "#ffb35c"); g.addColorStop(0.59, "#5a3048"); g.addColorStop(1, "#21162c"); x.fillStyle = g; x.fillRect(0, 0, L, H); x.fillStyle = "#ffeeb4"; x.beginPath(); x.arc(L * 0.58, H * 0.5, 15, 0, 7); x.fill(); },
  ecg(x, t) { x.fillStyle = "#04120d"; x.fillRect(0, 0, L, H); x.strokeStyle = "#5dffa8"; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= L; i += 2) { const p = ((i / L) * 2) % 1; x.lineTo(i, H * 0.55 - (Math.exp(-(((p - 0.45) * 45) ** 2)) * 48 - Math.exp(-(((p - 0.52) * 45) ** 2)) * 16)); } x.stroke(); x.fillStyle = "rgba(4,18,13,.9)"; x.fillRect((t * 0.4 % 1) * L, 0, 22, H); },
  oeil(x, t) { x.fillStyle = "#6f7d77"; x.fillRect(0, 0, L, H); const o = t % 4.3 < 0.16 ? 0.12 : 1, a = 42 * o; x.save(); x.beginPath(); x.moveTo(10, 62); x.quadraticCurveTo(L / 2, 62 - a * 1.7, L - 10, 62); x.quadraticCurveTo(L / 2, 62 + a * 1.4, 10, 62); x.fillStyle = "#e3ece7"; x.fill(); x.clip(); const X = L / 2 + Math.sin(t * 0.6) * 16; x.fillStyle = "#5c6864"; x.beginPath(); x.arc(X, 60, 23, 0, 7); x.fill(); x.fillStyle = "#0b0d0c"; x.beginPath(); x.arc(X, 60, 10, 0, 7); x.fill(); x.fillStyle = "#fff"; x.beginPath(); x.arc(X - 8, 52, 4, 0, 7); x.fill(); x.restore(); },
};
const NOMS = Object.keys(CHAINES);

export function creerApercuTeles(canvas) {
  const ctx = canvas.getContext("2d"), fond = document.createElement("canvas");
  const toiles = NOMS.map(() => { const c = document.createElement("canvas"); c.width = L; c.height = H; return c; });
  const cx = toiles.map((c) => c.getContext("2d")), bruit = cx[0].createImageData(L, H);
  // Lignes de balayage et coins assombris, posés sur chaque écran
  const voile = document.createElement("canvas"); voile.width = L; voile.height = H;
  { const v = voile.getContext("2d"); v.fillStyle = "rgba(0,0,0,.26)"; for (let y = 0; y < H; y += 4) v.fillRect(0, y, L, 1.6); const g = v.createRadialGradient(L / 2, H / 2, H * 0.4, L / 2, H / 2, L * 0.62); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.6)"); v.fillStyle = g; v.fillRect(0, 0, L, H); }
  const etats = ECRANS.map((_, i) => ({ c: [6, 3, 1, 7, 0, 4, 2, 5, 0, 0, 7, 0][i % 12], saut: 0, dans: 3 + Math.random() * 14 }));
  let W = 1, Ht = 1, dpr = 1, t = 0, regard = 14;
  return {
    redimensionner(w, h, d) {
      W = w; Ht = h; dpr = d;
      fond.width = canvas.width = Math.round(W * dpr); fond.height = canvas.height = Math.round(Ht * dpr);
      dessinerFond(fond, dpr, TEINTE);
      // Le vide blanc de la scène, réduit à une lueur derrière la grappe
      const x = fond.getContext("2d"), [X, , e] = cadre(), g = x.createRadialGradient(X, Ht * 0.3, 0, X, Ht * 0.3, HI * e * 0.72);
      for (const [p, a] of [[0, 0.95], [0.45, 0.8], [0.75, 0.28], [1, 0]]) g.addColorStop(p, `rgba(244,243,238,${a})`);
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = g; x.fillRect(0, 0, W, Ht);
    },
    pas(dt) {
      t += dt; regard -= dt;
      if (regard < 0) { const fin = regard < -3; for (const e of etats) if (fin || e.c !== 7) { if (fin) { e.c = Math.floor(Math.random() * NOMS.length); e.saut = 0.25; } else { e.c = 7; e.saut = 0.25; } } if (fin) regard = 16 + Math.random() * 10; }
      for (const e of etats) { e.saut = Math.max(0, e.saut - dt); if (regard > 0 && (e.dans -= dt) < 0) { e.dans = 5 + Math.random() * 16; e.c = Math.floor(Math.random() * NOMS.length); e.saut = 0.25; } }
    },
    dessiner() {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(fond, 0, 0);
      if (!image.complete || !image.naturalWidth) return;
      const vus = new Set(etats.map((e) => e.c)); vus.add(0);
      for (const k of vus) CHAINES[NOMS[k]](cx[k], t, bruit);
      const [X, Y, e] = cadre(), a = Math.sin(t * 0.5) * 0.012, C = Math.cos(a) * e * dpr, S = Math.sin(a) * e * dpr;
      // Balancement autour du point d'attache, en haut de l'image
      ctx.setTransform(C, S, -S, C, X * dpr - C * LI / 2, Y * dpr - S * LI / 2);
      const base = ctx.getTransform();
      ECRANS.forEach(([x0, y0, x1, y1, x2, y2], i) => {
        const s = etats[i];
        ctx.setTransform(base); ctx.transform((x1 - x0) / L, (y1 - y0) / L, (x2 - x0) / H, (y2 - y0) / H, x0, y0);
        ctx.drawImage(toiles[s.saut > 0 ? 0 : s.c], -4, -4, L + 8, H + 8); ctx.drawImage(voile, -4, -4, L + 8, H + 8);
      });
      ctx.setTransform(base); ctx.drawImage(image, 0, 0);
    },
  };
  // Position : centre en x, haut, échelle. La grappe tient à gauche des cartes, au-dessus du titre.
  function cadre() { const e = Math.min(Ht * 0.66 / HI, W * 0.62 / LI); return [W * CENTRE_X, -4, e]; }
}
const CENTRE_X = 0.44;
