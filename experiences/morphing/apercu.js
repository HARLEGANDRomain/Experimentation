// Aperçu de l'accueil : un nuage plus léger qui enchaîne quelques formes en tourbillon.
import { dessinerFond } from "../../commun/fond.js";
import { nuage, ordonner } from "./formes.js";
import { Morph, matrice } from "./morph.js";
import { creerRendu } from "./rendu.js";

const TEINTE = "#ff7ac6";
const CYCLE = ["sphere", "noeud", "galaxie", "tore", "coeur", "helice", "cube"];

export function creerApercuMorphing(canvas) {
  const ctx = canvas.getContext("2d");
  const fond = document.createElement("canvas");
  const n = 2400, morph = new Morph(n), rendu = creerRendu(TEINTE);
  morph.params.duree = 1.8; morph.params.decalage = 0.4;
  let W = 1, H = 1, dpr = 1, k = 0, ay = 0;
  morph.vers(ordonner(nuage(CYCLE[0], n, 1), n));
  return {
    redimensionner(w, h, d) {
      W = w; H = h; dpr = d;
      fond.width = canvas.width = Math.round(W * dpr);
      fond.height = canvas.height = Math.round(H * dpr);
      dessinerFond(fond, dpr, TEINTE);
    },
    pas(dt) {
      morph.pas(dt);
      ay += dt * 0.35;
      if (morph.t > 3.4) { k++; morph.vers(ordonner(nuage(CYCLE[k % CYCLE.length], n, k + 1), n)); }
    },
    dessiner() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(fond, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rendu.dessiner(ctx, morph, { R: matrice(0.35, ay), echelle: Math.min(W, H) * 0.3, cx: W / 2, cy: H * 0.44 }, { mode: "nuage", taille: 1.5, couleur: "teinte" });
    },
  };
}
