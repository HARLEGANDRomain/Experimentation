// Décor : fond neutre du site et quelques tiges qui servent de supports aux fils.
import { dessinerFond } from "../../commun/fond.js";

function teinteAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function alea(graine) {
  let s = graine >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function bezier(p0, p1, p2, p3, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    pts.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return pts;
}

export function creerDecor(W, H) {
  const r = alea(7);
  const supports = [];
  const branche = (pts, l0, l1) => supports.push({ pts, l0, l1 });

  // Branche du haut, qui entre par la gauche
  const haut = bezier([-30, H * 0.06], [W * 0.25, H * 0.02], [W * 0.5, H * 0.16], [W * 0.8, H * 0.1], 30);
  branche(haut, 10, 2.5);
  // Rameau qui retombe
  const k = haut[16];
  branche(bezier(k, [k[0] + W * 0.05, k[1] + H * 0.03], [k[0] + W * 0.1, k[1] + H * 0.08], [k[0] + W * 0.13, k[1] + H * 0.13], 16), 4, 1.4);
  // Tige à gauche
  branche(bezier([W * 0.07, H + 20], [W * 0.03, H * 0.7], [W * 0.13, H * 0.45], [W * 0.09, H * 0.2], 30), 7, 2);
  // Tige à droite
  branche(bezier([W * 0.94, H + 20], [W * 0.98, H * 0.75], [W * 0.86, H * 0.55], [W * 0.9, H * 0.3], 30), 6, 2);

  const decor = {
    supports, W, H,

    // Premier support touché par un rayon (les bords de l'écran comptent comme supports).
    rayon(cx, cy, ang) {
      const dx = Math.cos(ang), dy = Math.sin(ang);
      let best = Infinity;
      const essai = (ax, ay, bx, by) => {
        const sx = bx - ax, sy = by - ay, den = dx * sy - dy * sx;
        if (Math.abs(den) < 1e-9) return;
        const qx = ax - cx, qy = ay - cy;
        const t = (qx * sy - qy * sx) / den, u = (qx * dy - qy * dx) / den;
        if (t > 2 && u >= 0 && u <= 1 && t < best) best = t;
      };
      for (const s of supports) for (let i = 0; i < s.pts.length - 1; i++) essai(s.pts[i][0], s.pts[i][1], s.pts[i + 1][0], s.pts[i + 1][1]);
      essai(0, 0, W, 0); essai(W, 0, W, H); essai(W, H, 0, H); essai(0, H, 0, 0);
      if (!isFinite(best)) best = Math.hypot(W, H);
      return { x: cx + dx * best, y: cy + dy * best, d: best };
    },

    // Point d'accroche le plus proche sur une branche ou un bord, ou null.
    procheSupport(px, py, rmax) {
      let best = null, bd = rmax;
      const essai = (ax, ay, bx, by) => {
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
        let u = ((px - ax) * dx + (py - ay) * dy) / l2; u = Math.max(0, Math.min(1, u));
        const qx = ax + dx * u, qy = ay + dy * u, d = Math.hypot(qx - px, qy - py);
        if (d < bd) { bd = d; best = { x: qx, y: qy }; }
      };
      for (const s of supports) for (let i = 0; i < s.pts.length - 1; i++) essai(s.pts[i][0], s.pts[i][1], s.pts[i + 1][0], s.pts[i + 1][1]);
      essai(0, 0, W, 0); essai(W, 0, W, H); essai(W, H, 0, H); essai(0, H, 0, 0);
      return best;
    },

    // Fond neutre commun du site ; les supports sont de simples tiges graphiques, sans végétation.
    dessiner(canvas, dpr, teinte = "#8fe9ff") {
      dessinerFond(canvas, dpr, teinte);
      decor.dessinerSupports(canvas, dpr, teinte);
    },
    dessinerSupports(canvas, dpr, teinte = "#8fe9ff") {
      const ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (const s of supports) {
        const n = s.pts.length;
        for (let pass = 0; pass < 2; pass++) {
          ctx.beginPath();
          for (let i = 0; i < n - 1; i++) {
            const t = i / (n - 1), l = s.l0 + (s.l1 - s.l0) * t;
            ctx.lineWidth = pass ? 1 : Math.max(2, l * 0.55);
            ctx.strokeStyle = pass ? teinteAlpha(teinte, 0.5) : "#34373f";
            const o = pass ? -l * 0.25 : 0;
            ctx.moveTo(s.pts[i][0], s.pts[i][1] + o); ctx.lineTo(s.pts[i + 1][0], s.pts[i + 1][1] + o);
            ctx.stroke(); ctx.beginPath();
          }
        }
      }
    },
  };
  return decor;
}
