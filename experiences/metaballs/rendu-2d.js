// Rendu Canvas 2D du même champ, calculé sur le processeur dans une grille d'échantillons
// (un tous les `pas` pixels), puis agrandi avec lissage. Sert de repli sans WebGL2, et d'aperçu sur l'accueil.

import { sdf, ETENDUE, porteeNoyau, poids, distanceChamp } from "./formes.js";

const hexRgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

export function creerRendu2D(couleurs) {
  let So = hexRgb(couleurs.sombre), Te = hexRgb(couleurs.teinte), Cl = hexRgb(couleurs.clair);
  const hors = document.createElement("canvas"), hctx = hors.getContext("2d");
  let S = new Float32Array(0), N = new Float32Array(0), D = new Float32Array(0), img = null, cw = 0, ch = 0;

  function tamponner(formes, pas, k, n, portee) {
    S.fill(0); N.fill(0);
    for (const f of formes) {
      const r = f.r * f.e;
      if (r < 0.5) continue;
      const R = r * ETENDUE + portee;
      const i0 = Math.max(0, Math.floor((f.x - R) / pas)), i1 = Math.min(cw - 1, Math.ceil((f.x + R) / pas));
      const j0 = Math.max(0, Math.floor((f.y - R) / pas)), j1 = Math.min(ch - 1, Math.ceil((f.y + R) / pas));
      const c = Math.cos(f.rot), s = Math.sin(f.rot), morph = f.m > 0.001;
      for (let j = j0; j <= j1; j++) {
        const dy = j * pas - f.y;
        for (let i = i0; i <= i1; i++) {
          const dx = i * pas - f.x, l2 = dx * dx + dy * dy;
          if (l2 > R * R) continue;
          const lx = c * dx + s * dy, ly = -s * dx + c * dy;
          let d = sdf(f.a, lx, ly, r);
          if (morph) d += (sdf(f.b, lx, ly, r) - d) * f.m;
          let w = poids(d, n, k, portee);
          if (n === 0) { const l = Math.sqrt(l2); if (l > R * 0.8) { const u = (R - l) / (R * 0.2); w *= u * u * (3 - 2 * u); } }
          const o = i + j * cw;
          S[o] += w; N[o] += w * f.nuance;
        }
      }
    }
  }

  return {
    gl: false,
    couleurs(c) { So = hexRgb(c.sombre); Te = hexRgb(c.teinte); Cl = hexRgb(c.clair); },
    // pas : écart entre échantillons en pixels CSS (2 à 4)
    dessiner(ctx, formes, L, H, dpr, opts) {
      const pas = opts.pas || 3, k = opts.fusion, style = opts.style || "plein";
      const w = Math.ceil(L / pas) + 1, h = Math.ceil(H / pas) + 1;
      if (w !== cw || h !== ch) {
        cw = w; ch = h; hors.width = w; hors.height = h;
        S = new Float32Array(w * h); N = new Float32Array(w * h); D = new Float32Array(w * h);
        img = hctx.createImageData(w, h);
      }
      const n = opts.noyau || 0, portee = porteeNoyau(n, k);
      tamponner(formes, pas, k, n, portee);
      for (let o = 0; o < S.length; o++) D[o] = distanceChamp(S[o], n, k, portee);
      const px = img.data, aa = Math.max(pas * 0.6, 0.8);
      for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
        const o = i + j * cw, d = D[o], p = o * 4;
        const nu = S[o] > 1e-6 ? Math.min(1, N[o] / S[o]) : 0.5;
        const cr = So[0] + (Te[0] - So[0]) * nu, cg = So[1] + (Te[1] - So[1]) * nu, cb = So[2] + (Te[2] - So[2]) * nu;
        let r = 0, g = 0, b = 0, a = 0;
        const dedans = Math.min(1, Math.max(0, 0.5 - d / aa));
        if (style === "plein") {
          r = cr * dedans; g = cg * dedans; b = cb * dedans; a = dedans;
        } else if (style === "contour") {
          const trait = 1 - Math.min(1, Math.max(0, (Math.abs(d) - 1.1) / aa));
          const halo = Math.exp(-Math.abs(d) / 9) * 0.35, voile = dedans * 0.1;
          r = Cl[0] * trait + Te[0] * halo * (1 - trait) + cr * voile;
          g = Cl[1] * trait + Te[1] * halo * (1 - trait) + cg * voile;
          b = Cl[2] * trait + Te[2] * halo * (1 - trait) + cb * voile;
          a = Math.max(trait, halo * 0.9, voile);
        } else {
          const esp = 12, q = d / esp, fd = Math.abs(q - Math.round(q)) * esp;
          const ligne = 1 - Math.min(1, Math.max(0, (fd - 0.55) / (aa * 1.2)));
          const principal = 1 - Math.min(1, Math.max(0, (Math.abs(d) - 1.2) / aa));
          const portee = d < 0 ? 1 - Math.min(1, -d / 140) * 0.55 : 1 - Math.min(1, d / (5.5 * esp));
          const lr = Te[0] * 0.8 + (cr - Te[0] * 0.8) * dedans, lg = Te[1] * 0.8 + (cg - Te[1] * 0.8) * dedans, lb = Te[2] * 0.8 + (cb - Te[2] * 0.8) * dedans;
          const v = ligne * portee * 0.85;
          r = lr * v + Cl[0] * principal + cr * dedans * 0.08; g = lg * v + Cl[1] * principal + cg * dedans * 0.08; b = lb * v + Cl[2] * principal + cb * dedans * 0.08;
          a = Math.max(v, principal, dedans * 0.08);
        }
        a = Math.min(1, a);
        // ImageData n'est pas prémultiplié : on divise par l'opacité
        const ia = a > 0.004 ? 1 / a : 0;
        px[p] = r * ia; px[p + 1] = g * ia; px[p + 2] = b * ia; px[p + 3] = a * 255;
      }
      hctx.putImageData(img, 0, 0);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
      ctx.drawImage(hors, 0, 0, cw, ch, -pas / 2, -pas / 2, cw * pas, ch * pas);
      ctx.restore();
    },
  };
}
