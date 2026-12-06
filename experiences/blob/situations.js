// Situations de départ. Chacune vide la scène, pose des objets et sème une ou plusieurs spores.
// z = zone visible (sans le panneau) : { x, y, w, h }.
import { labyrinthe } from "./objets.js";

function alea(g) { let s = g >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// Petit tas de flocons autour d'un point
function tas(objets, x, y, n, r, hasard) {
  for (let k = 0; k < n; k++) {
    const a = hasard() * Math.PI * 2, d = Math.sqrt(hasard()) * r;
    objets.ajouterFlocon(x + Math.cos(a) * d, y + Math.sin(a) * d, 5 + hasard() * 2.5, hasard() * 1e9);
  }
}

export const SITUATIONS = {
  // Une spore au centre, quelques tas d'avoine autour
  spore(objets, sim, z, graine) {
    const h = alea(graine), cx = z.x + z.w / 2, cy = z.y + z.h / 2, R = Math.min(z.w, z.h);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + h() * 0.8, d = R * (0.3 + h() * 0.12);
      tas(objets, cx + Math.cos(a) * d * 1.25, cy + Math.sin(a) * d, 3, 8, h);
    }
    sim.semer(cx, cy, 3000, 18);
    return { retraction: 0.3 };
  },

  // Labyrinthe : la spore part de l'entrée, l'avoine attend à la sortie
  labyrinthe(objets, sim, z, graine) {
    const marge = 24, taille = Math.max(90, Math.min(z.w, z.h) / 5.5);
    const L = labyrinthe(z.x + marge, z.y + marge + 40, z.w - marge * 2, z.h - marge * 2 - 60, taille, graine);
    for (const m of L.murs) { objets.ops.push(m); }
    objets.rejouer();
    const h = alea(graine);
    tas(objets, L.sortie[0], L.sortie[1], 5, L.c * 0.18, h);
    tas(objets, L.entree[0], L.entree[1], 2, L.c * 0.1, h);
    sim.semer(L.entree[0], L.entree[1], 2500, L.c * 0.25);
    return { retraction: 0.05, densite: 0.18, portee: 3000, acceleration: 4, population: Math.min(1000000, Math.round(z.w * z.h * (sim.k || 1) ** 2 * 0.3 / 10000) * 10000) };
  },

  // Villes : des tas d'avoine répartis comme des villes autour d'une capitale, le blob tisse son réseau
  villes(objets, sim, z, graine) {
    const h = alea(graine), cx = z.x + z.w / 2, cy = z.y + z.h / 2;
    const pts = [[cx, cy]];
    let essais = 0;
    while (pts.length < 16 && essais++ < 600) {
      const x = z.x + 60 + h() * (z.w - 120), y = z.y + 90 + h() * (z.h - 150);
      if (pts.every(([a, b]) => Math.hypot(a - x, b - y) > Math.min(z.w, z.h) * 0.16)) pts.push([x, y]);
    }
    for (const [x, y] of pts) tas(objets, x, y, 2, 6, h);
    tas(objets, cx, cy, 4, 10, h);
    sim.semer(cx, cy, 4000, 24);
    return { retraction: 0.35, portee: 360 };
  },

  // Obstacles : des murs et une flaque de sel entre la spore et l'avoine
  obstacles(objets, sim, z, graine) {
    const h = alea(graine);
    const x0 = z.x + z.w * 0.12, x1 = z.x + z.w * 0.88, cy = z.y + z.h / 2;
    // trois rangées de murs en quinconce
    for (let c = 0; c < 3; c++) {
      const x = z.x + z.w * (0.32 + c * 0.17), trou = z.y + z.h * (0.25 + h() * 0.5);
      objets.ops.push({ k: "mur", forme: "rect", x0: x - 7, y0: z.y + 40, x1: x + 7, y1: trou - 40 });
      objets.ops.push({ k: "mur", forme: "rect", x0: x - 7, y0: trou + 40, x1: x + 7, y1: z.y + z.h - 20 });
    }
    objets.ops.push({ k: "mur", forme: "cercle", x: z.x + z.w * 0.24, y: cy - z.h * 0.22, r: 30 });
    objets.ops.push({ k: "mur", forme: "cercle", x: z.x + z.w * 0.76, y: cy + z.h * 0.24, r: 38 });
    objets.ops.push({ k: "sel", forme: "trait", r: 26, pts: [z.x + z.w * 0.58, cy - z.h * 0.3, z.x + z.w * 0.6, cy + z.h * 0.05] });
    objets.rejouer();
    tas(objets, x1, cy - z.h * 0.15, 5, 14, h);
    tas(objets, x1 - 20, cy + z.h * 0.2, 3, 10, h);
    sim.semer(x0, cy, 3000, 18);
    return { retraction: 0.3, portee: 900 };
  },
};
