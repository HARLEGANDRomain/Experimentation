// Fond neutre commun à toutes les expériences, dans la direction artistique de l'accueil :
// noir profond, trame de points, repères discrets et une lueur dans la teinte de l'expérience.
// Seule la teinte change d'une expérience à l'autre : pas de paysage, pas de décor figuratif.

export const FOND = { haut: "#1b1d23", bas: "#121317" };

function rgb(hex) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

// Mode clair (option des expériences de navigation) : même fond, en blanc cassé avec une trame sombre.
export const FOND_CLAIR = { haut: "#f6f6f3", bas: "#e9e9e5" };

export function dessinerFond(canvas, dpr, teinte = "#d4ff2a", mode = "sombre") {
  const cl = mode === "clair", F = cl ? FOND_CLAIR : FOND;
  const ctx = canvas.getContext("2d");
  const L = canvas.width / dpr, H = canvas.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const c = rgb(teinte), M = Math.max(L, H);

  const base = ctx.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, F.haut); base.addColorStop(1, F.bas);
  ctx.fillStyle = base; ctx.fillRect(0, 0, L, H);

  // Lueur principale dans la teinte, et un rappel plus faible en bas à gauche
  for (const [x, y, r, a] of [[0.6, 0.36, 0.8, cl ? 0.16 : 0.22], [0.08, 0.95, 0.55, 0.08]]) {
    const g = ctx.createRadialGradient(L * x, H * y, 0, L * x, H * y, M * r);
    g.addColorStop(0, `rgba(${c}, ${a})`); g.addColorStop(0.45, `rgba(${c}, ${a * 0.35})`); g.addColorStop(1, `rgba(${c}, 0)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, L, H);
  }

  // Trame de points
  const pas = 22;
  ctx.fillStyle = cl ? "rgba(0, 0, 0, 0.14)" : "rgba(255, 255, 255, 0.06)";
  ctx.beginPath();
  for (let y = pas / 2; y < H; y += pas) for (let x = pas / 2; x < L; x += pas) { ctx.moveTo(x + 0.9, y); ctx.arc(x, y, 0.9, 0, Math.PI * 2); }
  ctx.fill();

  // Repères en croix, tous les huit pas
  ctx.strokeStyle = cl ? "rgba(0, 0, 0, 0.12)" : "rgba(255, 255, 255, 0.09)"; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = pas / 2 + pas * 4; y < H; y += pas * 8) for (let x = pas / 2 + pas * 4; x < L; x += pas * 8) {
    ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y); ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5);
  }
  ctx.stroke();

  // Vignettage
  const v = ctx.createRadialGradient(L / 2, H / 2, M * 0.3, L / 2, H / 2, M * 0.8);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, cl ? "rgba(0,0,0,0.05)" : "rgba(0,0,0,0.38)");
  ctx.fillStyle = v; ctx.fillRect(0, 0, L, H);
}
