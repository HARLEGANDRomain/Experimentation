// Fonds de ciel : dégradé, halo du soleil, brume et silhouette du paysage.

export const CIELS = {
  aube: {
    haut: "#1b2547",
    degrade: [[0, "#1b2547"], [0.32, "#3d4677"], [0.58, "#9a7393"], [0.78, "#ee9d7f"], [0.92, "#ffcf9e"], [1, "#ffe2b8"]],
    soleil: { x: 0.68, y: 0.9, rayon: 0.55, couleur: "255, 214, 160", force: 0.55 },
    sol: "#1a1424", solLoin: "#4a3550",
    oiseaux: "#120f1c",
    alphaOiseaux: [0.55, 0.7, 0.85, 0.95],
  },
  bleu: {
    haut: "#2f63ad",
    degrade: [[0, "#2f63ad"], [0.45, "#5f93d0"], [0.8, "#a9cbea"], [1, "#dcebf6"]],
    soleil: { x: 0.25, y: 0.15, rayon: 0.5, couleur: "255, 255, 255", force: 0.22 },
    sol: "#1d2a2a", solLoin: "#5d7584",
    oiseaux: "#0e1626",
    alphaOiseaux: [0.5, 0.66, 0.82, 0.95],
  },
  crepuscule: {
    haut: "#0f1430",
    degrade: [[0, "#0f1430"], [0.4, "#2b2a5a"], [0.68, "#7a3f66"], [0.86, "#d8695a"], [1, "#f4a259"]],
    soleil: { x: 0.35, y: 0.98, rayon: 0.5, couleur: "255, 150, 90", force: 0.5 },
    sol: "#0c0a14", solLoin: "#2e1e36",
    oiseaux: "#07060c",
    alphaOiseaux: [0.6, 0.75, 0.88, 0.97],
  },
};

// Générateur pseudo-aléatoire déterministe (le paysage ne change pas à chaque redimensionnement)
function alea(graine) {
  let s = graine >>> 0;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296;
}

function crete(ctx, L, H, base, amplitude, frequence, graine, couleur) {
  const r = alea(graine);
  const phases = [r() * 10, r() * 10, r() * 10];
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= L; x += 4) {
    const u = x / L;
    const y = base
      - amplitude * (0.55 * Math.sin(u * frequence + phases[0])
        + 0.3 * Math.sin(u * frequence * 2.3 + phases[1])
        + 0.15 * Math.sin(u * frequence * 5.1 + phases[2]));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(L, H);
  ctx.closePath();
  ctx.fillStyle = couleur;
  ctx.fill();
}

function arbres(ctx, L, base, graine, couleur) {
  const r = alea(graine);
  ctx.fillStyle = couleur;
  let x = -10;
  while (x < L + 10) {
    const groupe = r() < 0.18;
    if (groupe) {
      const nb = 2 + (r() * 5) | 0;
      for (let k = 0; k < nb; k++) {
        const h = 14 + r() * 34, w = h * (0.45 + r() * 0.35);
        const cx = x + k * w * 0.6;
        ctx.beginPath();
        ctx.ellipse(cx, base - h * 0.62, w * 0.5, h * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(cx - 1, base - h * 0.3, 2, h * 0.3);
      }
      x += nb * 16 + r() * 60;
    } else {
      x += 20 + r() * 50;
    }
  }
}

function roseaux(ctx, L, H, base, graine, couleur) {
  const r = alea(graine);
  ctx.strokeStyle = couleur;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = 0; x < L; x += 2 + r() * 5) {
    const h = 10 + r() * 38, pente = (r() - 0.5) * 10;
    ctx.moveTo(x, H);
    ctx.quadraticCurveTo(x + pente * 0.3, base - h * 0.5, x + pente, base - h);
  }
  ctx.stroke();
}

export function dessinerCiel(canvas, theme, dpr) {
  const ctx = canvas.getContext("2d");
  const L = canvas.width / dpr, H = canvas.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const g = ctx.createLinearGradient(0, 0, 0, H);
  for (const [o, c] of theme.degrade) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L, H);

  const s = theme.soleil;
  const rad = Math.max(L, H) * s.rayon;
  const halo = ctx.createRadialGradient(L * s.x, H * s.y, 0, L * s.x, H * s.y, rad);
  halo.addColorStop(0, `rgba(${s.couleur}, ${s.force})`);
  halo.addColorStop(0.35, `rgba(${s.couleur}, ${s.force * 0.35})`);
  halo.addColorStop(1, `rgba(${s.couleur}, 0)`);
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, L, H);

  // Paysage : collines lointaines, ligne d'arbres, roselière au premier plan
  const horizon = H * 0.86;
  crete(ctx, L, H, horizon, H * 0.025, 7, 11, theme.solLoin);
  const base = H * 0.905;
  arbres(ctx, L, base, 23, theme.sol);
  crete(ctx, L, H, base, H * 0.012, 4, 37, theme.sol);
  roseaux(ctx, L, H, H * 0.96, 53, theme.sol);
}
