// Décor : jardin avant l'aube, tiges et branches qui servent de supports aux fils.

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

  // Feuilles sur les tiges
  const feuilles = [];
  for (const s of supports) {
    for (let i = 6; i < s.pts.length - 2; i += 5 + Math.floor(r() * 5)) {
      const [x, y] = s.pts[i], [x2, y2] = s.pts[i + 1];
      const ang = Math.atan2(y2 - y, x2 - x) + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6);
      feuilles.push({ x, y, ang, L: 16 + r() * 22 });
    }
  }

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

    dessiner(canvas, dpr) {
      const ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const r = alea(3);
      const fond = ctx.createLinearGradient(0, 0, 0, H);
      fond.addColorStop(0, "#0b1424");
      fond.addColorStop(0.55, "#10222a");
      fond.addColorStop(1, "#16261f");
      ctx.fillStyle = fond; ctx.fillRect(0, 0, W, H);
      // Lueur de l'aube, en haut à droite
      const lueur = ctx.createRadialGradient(W * 0.85, H * 0.05, 0, W * 0.85, H * 0.05, Math.max(W, H) * 0.8);
      lueur.addColorStop(0, "rgba(255, 186, 138, 0.28)");
      lueur.addColorStop(0.35, "rgba(214, 150, 150, 0.10)");
      lueur.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = lueur; ctx.fillRect(0, 0, W, H);

      // Bokeh : feuillage flou et gouttes lumineuses au loin
      for (let i = 0; i < 9; i++) {
        const x = r() * W, y = H * (0.55 + r() * 0.5), R = 80 + r() * 160;
        const g = ctx.createRadialGradient(x, y, 0, x, y, R);
        g.addColorStop(0, "rgba(20, 48, 36, 0.55)"); g.addColorStop(1, "rgba(20, 48, 36, 0)");
        ctx.fillStyle = g; ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
      }
      for (let i = 0; i < 34; i++) {
        const x = r() * W, y = r() * H * 0.9, R = 6 + r() * 26;
        const chaud = r() < 0.55;
        const a = 0.05 + r() * 0.1;
        const g = ctx.createRadialGradient(x, y, R * 0.6, x, y, R);
        const c = chaud ? "255, 200, 150" : "150, 200, 210";
        g.addColorStop(0, `rgba(${c}, ${a})`); g.addColorStop(0.85, `rgba(${c}, ${a * 0.8})`); g.addColorStop(1, `rgba(${c}, 0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
      }

      // Herbes au premier plan
      ctx.lineCap = "round";
      for (let i = 0; i < Math.round(W / 9); i++) {
        const x = r() * W, h = 30 + r() * 90, pen = (r() - 0.4) * 40;
        ctx.strokeStyle = `rgba(${18 + r() * 14}, ${34 + r() * 20}, ${26 + r() * 10}, 0.95)`;
        ctx.lineWidth = 1.5 + r() * 2.5;
        ctx.beginPath(); ctx.moveTo(x, H + 4); ctx.quadraticCurveTo(x + pen * 0.3, H - h * 0.6, x + pen, H - h); ctx.stroke();
      }

      // Branches
      for (const s of supports) {
        const n = s.pts.length;
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < n - 1; i++) {
            const t = i / (n - 1), l = s.l0 + (s.l1 - s.l0) * t;
            ctx.lineWidth = pass ? Math.max(0.6, l * 0.28) : l;
            ctx.strokeStyle = pass ? "rgba(255, 205, 165, 0.16)" : "#1b130e";
            const o = pass ? -l * 0.28 : 0;
            ctx.beginPath(); ctx.moveTo(s.pts[i][0] + o * 0.5, s.pts[i][1] + o); ctx.lineTo(s.pts[i + 1][0] + o * 0.5, s.pts[i + 1][1] + o); ctx.stroke();
          }
        }
      }
      for (const f of feuilles) {
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.ang);
        const g = ctx.createLinearGradient(0, -f.L * 0.3, 0, f.L * 0.3);
        g.addColorStop(0, "#2a4a30"); g.addColorStop(1, "#152a1c");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(f.L * 0.5, -f.L * 0.32, f.L, 0);
        ctx.quadraticCurveTo(f.L * 0.5, f.L * 0.32, 0, 0); ctx.fill();
        ctx.strokeStyle = "rgba(255, 220, 180, 0.12)"; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(f.L * 0.9, 0); ctx.stroke();
        ctx.restore();
      }
    },
  };
  return decor;
}
