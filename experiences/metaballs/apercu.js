// Aperçu de l'accueil : des cercles en contour qui dérivent et s'attirent,
// puis la même scène rangée sur une grille en règle Marche. Rendu Canvas 2D (champ calculé sur le processeur).
import { dessinerFond } from "../../commun/fond.js";
import { Scene } from "./simulation.js";
import { creerRendu2D } from "./rendu-2d.js";
import { creerRenduGL } from "./rendu-webgl.js";

const TEINTE = "#ffc94a";
const COULEURS = { sombre: "#c8661a", teinte: TEINTE, clair: "#fff3cc" };

// Un seul contexte WebGL partagé par tous les aperçus (le navigateur en limite le nombre)
let horsGL = null, renduGL;
function renduPartage() {
  if (renduGL === undefined) {
    horsGL = document.createElement("canvas");
    renduGL = creerRenduGL(horsGL, COULEURS);
  }
  return renduGL;
}

export function creerApercuMetaballs(canvas) {
  const ctx = canvas.getContext("2d");
  const fond = document.createElement("canvas");
  const scene = new Scene(5), gl = renduPartage(), rendu = gl ? null : creerRendu2D(COULEURS);
  Object.assign(scene.params, { fusion: 20, derive: 0.8, attraction: 0.12, metamorphose: false, case: 56, cadence: 2.5, regle: "marche" });
  let W = 1, H = 1, dpr = 1, chrono = 0, phase = 0;

  function peindreFond() {
    dessinerFond(fond, dpr, TEINTE);
    if (!scene.params.grille) return;
    const g = fond.getContext("2d"), c = scene.params.case;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.strokeStyle = "rgba(255, 201, 74, 0.13)"; g.lineWidth = 1; g.beginPath();
    for (let i = 0; i <= scene.cols; i++) { const x = scene.ox + i * c; g.moveTo(x, scene.oy); g.lineTo(x, scene.oy + scene.rows * c); }
    for (let j = 0; j <= scene.rows; j++) { const y = scene.oy + j * c; g.moveTo(scene.ox, y); g.lineTo(scene.ox + scene.cols * c, y); }
    g.stroke();
  }
  function libre() {
    scene.changerGrille(false);
    if (scene.formes.length < 4) {
      const t = [0, 0, 0, 0, 0, 0, 0, 0];
      t.forEach((ty, k) => {
        const a = (k / t.length) * Math.PI * 2;
        const f = scene.ajouter(W * 0.5 + Math.cos(a) * W * 0.22, H * 0.44 + Math.sin(a) * H * 0.2, ty, Math.min(W, H) * (0.05 + (k % 3) * 0.015));
        if (f) f.rot = a;
      });
    }
    peindreFond();
  }
  return {
    redimensionner(w, h, d) {
      W = w; H = h; dpr = d;
      fond.width = canvas.width = Math.round(W * dpr);
      fond.height = canvas.height = Math.round(H * dpr);
      scene.redimensionner(W, H);
      if (!scene.formes.length) libre();
      peindreFond();
    },
    pas(dt) {
      scene.pas(dt);
      chrono += dt;
      if (chrono > 9) {
        chrono = 0; phase = 1 - phase;
        if (phase) { scene.changerGrille(true); peindreFond(); } else libre();
      }
    },
    dessiner() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(fond, 0, 0);
      const opts = { fusion: scene.params.fusion, noyau: scene.params.noyau, style: "contour", pas: 2 };
      if (gl) {
        const w = Math.round(W * dpr), h = Math.round(H * dpr);
        if (horsGL.width !== w || horsGL.height !== h) { horsGL.width = w; horsGL.height = h; }
        gl.dessiner(scene.formes, W, H, dpr, opts);
        ctx.drawImage(horsGL, 0, 0);
      } else rendu.dessiner(ctx, scene.formes, W, H, dpr, opts);
    },
  };
}
