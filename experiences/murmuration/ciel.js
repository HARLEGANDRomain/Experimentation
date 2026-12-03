// Fond de la murmuration : le fond neutre commun du site, dans une teinte au choix.
// Les oiseaux sont clairs sur le fond sombre.
import { dessinerFond, FOND } from "../../commun/fond.js";

export const CIELS = {
  braise: { nom: "Braise", teinte: "#ff9b6b", haut: FOND.haut, oiseaux: "#f1ede6", alphaOiseaux: [0.3, 0.48, 0.68, 0.9] },
  glacier: { nom: "Glacier", teinte: "#8fe9ff", haut: FOND.haut, oiseaux: "#eaf4f6", alphaOiseaux: [0.3, 0.48, 0.68, 0.9] },
  citron: { nom: "Citron", teinte: "#d4ff2a", haut: FOND.haut, oiseaux: "#f1f4e8", alphaOiseaux: [0.3, 0.48, 0.68, 0.9] },
};

export function dessinerCiel(canvas, theme, dpr) {
  dessinerFond(canvas, dpr, theme.teinte);
}
