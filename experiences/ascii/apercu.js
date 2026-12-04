// Aperçu léger pour l'accueil : un tore qui tourne, calculé sur le processeur
// (échantillonnage de la surface, tampon de profondeur par case) et écrit en caractères.
import { dessinerFond } from "../../commun/fond.js";
import { POLICE_MONO } from "./atlas.js";

const TEINTE = "#6dffb3";
const RAMPE = " .,:;~=+*xo#%@";

export function creerApercuAscii(canvas) {
  const ctx = canvas.getContext("2d");
  const fond = document.createElement("canvas");
  let W = 1, H = 1, dpr = 1, cols = 1, lignes = 1, cw = 9, ch = 15, A = 0.6, B = 0.2;
  let prof = new Float32Array(1), lum = new Float32Array(1);

  function calculer() {
    prof.fill(0); lum.fill(-1);
    const R1 = 1, R2 = 2.1, K2 = 6;
    const K1 = Math.min(cols * cw, lignes * ch * 1.15) * K2 * 0.17 / (R1 + R2);
    const cA = Math.cos(A), sA = Math.sin(A), cB = Math.cos(B), sB = Math.sin(B);
    for (let th = 0; th < 6.283; th += 0.05) {
      const ct = Math.cos(th), st = Math.sin(th);
      for (let ph = 0; ph < 6.283; ph += 0.015) {
        const cp = Math.cos(ph), sp = Math.sin(ph);
        const cx = R2 + R1 * ct, cy = R1 * st;
        // rotation autour de X (A) puis de Z (B)
        const x = cx * (cB * cp + sA * sB * sp) - cy * cA * sB;
        const y = cx * (sB * cp - sA * cB * sp) + cy * cA * cB;
        const z = K2 + cA * cx * sp + cy * sA;
        const iz = 1 / z;
        const px = Math.floor((W * 0.44 + K1 * iz * x) / cw);
        const py = Math.floor((H * 0.46 - K1 * iz * y) / ch);
        if (px < 0 || py < 0 || px >= cols || py >= lignes) continue;
        const k = px + py * cols;
        if (iz <= prof[k]) continue;
        prof[k] = iz;
        lum[k] = cp * ct * sB - cA * ct * sp - sA * st + cB * (cA * st - ct * sA * sp);
      }
    }
  }

  return {
    redimensionner(w, h, d) {
      W = w; H = h; dpr = d;
      fond.width = canvas.width = Math.round(W * dpr);
      fond.height = canvas.height = Math.round(H * dpr);
      dessinerFond(fond, dpr, TEINTE);
      cw = Math.max(7, Math.round(W / 70)); ch = Math.round(cw * 1.6);
      cols = Math.ceil(W / cw); lignes = Math.ceil(H / ch);
      prof = new Float32Array(cols * lignes); lum = new Float32Array(cols * lignes);
    },
    pas(dt) { A += dt * 0.7; B += dt * 0.35; },
    dessiner() {
      calculer();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(fond, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `600 ${Math.round(ch * 0.78)}px ${POLICE_MONO}`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = TEINTE;
      for (let j = 0; j < lignes; j++) for (let i = 0; i < cols; i++) {
        const l = lum[i + j * cols];
        if (l < 0) continue;
        const n = Math.min(RAMPE.length - 1, 1 + Math.floor(l / 1.42 * (RAMPE.length - 1)));
        ctx.globalAlpha = 0.45 + 0.55 * (n / (RAMPE.length - 1));
        ctx.fillText(RAMPE[n], i * cw + cw / 2, j * ch + ch / 2);
      }
      ctx.globalAlpha = 1;
    },
  };
}
