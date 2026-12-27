// Aperçu de l'accueil : le même relief sur une grille plus légère, avec ses courbes tracées en Canvas 2D (marching squares).
import { dessinerFond } from "../../commun/fond.js";
import { Relief } from "./relief.js";
import { Sommets } from "./reperes.js";

const TEINTE = "#e8833a", PAS = 0.04, CYCLE = [["massif", 4], ["volcan", 2], ["collines", 3], ["montagnes", 5]];

export function creerApercuTopographie(canvas, fond) {
  const ctx = canvas.getContext("2d"), N = 104, R = new Relief(N), S = new Sommets(R);
  let W = 1, H = 1, dpr = 1, t = 0, k = 0;
  R.charger(...CYCLE[0], false);
  // Ajoute au chemin courant toutes les portions de la courbe d'altitude v
  function courbe(v, i0, i1, j0, j1, e, ox, oy) {
    const A = R.H;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const q = j * N + i, a = A[q] - v, b = A[q + 1] - v, c = A[q + N + 1] - v, d = A[q + N] - v;
      const cas = (a > 0) | (b > 0) << 1 | (c > 0) << 2 | (d > 0) << 3;
      if (cas === 0 || cas === 15) continue;
      const P = [];
      if ((a > 0) !== (b > 0)) P.push(i + a / (a - b), j);
      if ((b > 0) !== (c > 0)) P.push(i + 1, j + b / (b - c));
      if ((c > 0) !== (d > 0)) P.push(i + d / (d - c), j + 1);
      if ((d > 0) !== (a > 0)) P.push(i, j + a / (a - d));
      for (let n = 0; n + 3 < P.length; n += 4) { ctx.moveTo(ox + P[n] * e, oy - P[n + 1] * e); ctx.lineTo(ox + P[n + 2] * e, oy - P[n + 3] * e); }
    }
  }
  return {
    redimensionner(w, h, d) {
      W = w; H = h; dpr = d;
      fond.width = canvas.width = Math.round(W * dpr); fond.height = canvas.height = Math.round(H * dpr);
      dessinerFond(fond, dpr, TEINTE);
    },
    pas(dt) {
      t += dt;
      if (t > 11) { t = 0; k++; R.charger(...CYCLE[k % CYCLE.length]); }
      R.pas(dt, 1); S.pas(0);
    },
    dessiner() {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const e = Math.max(W, H) * 1.06 / (N - 1), ox = W / 2 - e * (N - 1) / 2, oy = H * 0.46 + e * (N - 1) / 2;
      const i0 = Math.max(0, Math.floor(-ox / e)), i1 = Math.min(N - 1, Math.ceil((W - ox) / e)), j0 = Math.max(0, Math.floor((oy - H) / e)), j1 = Math.min(N - 1, Math.ceil(oy / e));
      ctx.lineCap = "round";
      for (const forte of [false, true]) {
        ctx.beginPath();
        for (let n = -8; n < 32; n++) if ((n % 5 === 0) === forte) courbe(n * PAS + 1e-5, i0, i1, j0, j1, e, ox, oy);
        ctx.strokeStyle = forte ? TEINTE : "rgba(243,241,234,.6)"; ctx.lineWidth = forte ? 2.2 : 0.9; ctx.stroke();
      }
      for (const s of S.liste) {
        const x = ox + (s.x + 1) / 2 * (N - 1) * e, y = oy - (s.y + 1) / 2 * (N - 1) * e;
        ctx.globalAlpha = s.a; ctx.fillStyle = "#f3f1ea"; ctx.strokeStyle = "#14161b"; ctx.lineWidth = 4; ctx.lineJoin = "round";
        ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + 7, y + 4); ctx.lineTo(x - 7, y + 4); ctx.closePath(); ctx.stroke(); ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}
