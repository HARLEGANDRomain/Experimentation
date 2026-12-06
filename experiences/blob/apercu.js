// Aperçu de l'accueil : la vraie simulation, à la résolution de l'écran (pas de calcul basse résolution agrandi).
// Une spore pousse vers trois tas d'avoine en contournant un mur, puis la scène recommence en miroir.
import { dessinerFond } from "../../commun/fond.js";
import { creerPhysarum, PARAMS_DEFAUT } from "./physarum.js";
import { Objets } from "./objets.js";

const TEINTE = "#f7e641";

// Un seul contexte WebGL pour les aperçus successifs (le navigateur en limite le nombre)
let horsGL = null, sim;
function simPartagee() {
  if (sim === undefined) { horsGL = document.createElement("canvas"); sim = creerPhysarum(horsGL); }
  return sim;
}

export function creerApercuBlob(canvas) {
  const ctx = canvas.getContext("2d");
  const fond = document.createElement("canvas"), vue = document.createElement("canvas");
  const S = simPartagee(), objets = new Objets(vue);
  const P = { ...PARAMS_DEFAUT, attirance: 2.8, croissance: 0.6, retraction: 0.35, portee: 600 };
  let W = 1, H = 1, dpr = 1, chrono = 0, tour = 0;

  function scene() {
    if (!S) return;
    objets.ops = []; S.vider();
    // Tout tient dans la partie gauche, au-dessus du titre (le reste est caché par la grille de cartes)
    const a = tour++ % 2, X = (x) => W * (a ? 0.63 - x : x);
    objets.ops.push({ k: "mur", forme: "rect", x0: X(0.3) - 6, y0: H * 0.12, x1: X(0.3) + 6, y1: H * 0.42 });
    objets.rejouer();
    for (const [fx, fy] of [[0.5, 0.15], [0.54, 0.44], [0.24, 0.56]]) {
      for (let k = 0; k < 3; k++) objets.ajouterFlocon(X(fx) + (Math.random() - 0.5) * 16, H * fy + (Math.random() - 0.5) * 16, 4.5 + Math.random() * 2);
    }
    const x0 = X(0.1);
    S.semer(x0, H * 0.3, 2500, 14);
    chrono = 0;
  }

  return {
    redimensionner(w, h, d) {
      W = w; H = h; dpr = d;
      for (const c of [fond, canvas, horsGL].filter(Boolean)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      dessinerFond(fond, dpr, TEINTE);
      P.population = Math.round((W * H * dpr * dpr) / 14);
      S?.redimensionner(W, H, dpr);
      objets.redimensionner(W, H, dpr, dpr);
      scene();
    },
    pas(dt) {
      if (!S) return;
      if (objets.sale.milieu) { S.majMilieu(objets.milieu); objets.sale.milieu = false; }
      if (objets.sale.odeur) { const o = objets.odeur(P.portee); S.majOdeur(o.donnees, o.w, o.h); }
      S.pas(P, dt); S.pas(P, dt);
      chrono += dt;
      if (chrono > 30) scene();
    },
    dessiner() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(fond, 0, 0);
      if (objets.sale.vue) objets.composer();
      ctx.drawImage(vue, 0, 0);
      if (!S) return;
      S.dessiner(P, { mode: "veines", eclat: 1 });
      ctx.drawImage(horsGL, 0, 0);
    },
  };
}
