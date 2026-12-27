// Aperçus en direct des expériences, affichés sur l'écran de sélection.
// Chaque aperçu réutilise la vraie simulation de l'expérience, en plus léger.
// Deux canvas : `fond` (décor, sous le bandeau de mots) et `canvas` (éléments sur transparent, au-dessus du bandeau).

import { Murmuration } from "../experiences/murmuration/simulation.js";
import { CIELS, dessinerCiel } from "../experiences/murmuration/ciel.js";
import { Toile, TYPE } from "../experiences/toile/physique.js";
import { creerDecor } from "../experiences/toile/decor.js";
import { chargerPrereglage } from "../experiences/toile/prereglages.js";
import { Araignee, Mouches } from "../experiences/toile/araignee.js";
import { Reseau } from "../experiences/metro/simulation.js";
import { chargerSituation } from "../experiences/metro/situations.js";
import { dessinerReseau } from "../experiences/metro/rendu.js";
import { dessinerFond } from "../commun/fond.js";
import { creerApercuAscii } from "../experiences/ascii/apercu.js";
import { creerApercuMorphing } from "../experiences/morphing/apercu.js";
import { creerApercuMetaballs } from "../experiences/metaballs/apercu.js";
import { creerApercuBlob } from "../experiences/blob/apercu.js";
import { creerApercuTeles } from "../experiences/teles/apercu.js";
import { creerApercuTopographie } from "../experiences/topographie/apercu.js";
import { creerApercuNavigation } from "../commun/navigation/apercu.js";

// Expériences de navigation (08 à 12) : slug, teinte
const NAVIGATIONS = { liste: "#ff5d73", defile: "#3d8bff", planche: "#8fd14f", arc: "#2fe0c8", bento: "#7c6cff" };

export function creerApercu(slug, canvas, fond) {
  if (slug === "murmuration") return apercuMurmuration(canvas, fond);
  if (slug === "toile") return apercuToile(canvas, fond);
  if (slug === "metro") return apercuMetro(canvas, fond);
  if (slug === "ascii") return creerApercuAscii(canvas, fond);
  if (slug === "morphing") return creerApercuMorphing(canvas, fond);
  if (slug === "metaballs") return creerApercuMetaballs(canvas, fond);
  if (slug === "blob") return creerApercuBlob(canvas, fond);
  if (slug === "teles") return creerApercuTeles(canvas, fond);
  if (slug === "topographie") return creerApercuTopographie(canvas, fond);
  if (NAVIGATIONS[slug]) return creerApercuNavigation(slug, canvas, fond, NAVIGATIONS[slug]);
  return null;
}

function apercuMurmuration(canvas, fond) {
  const ctx = canvas.getContext("2d");
  const sim = new Murmuration(2600);
  const theme = CIELS.braise;
  const cam = { x: 0, y: 0 };
  let W = 1, H = 1, dpr = 1;
  return {
    redimensionner(w, h, d) {
      W = w; H = h; dpr = d;
      fond.width = canvas.width = Math.round(W * dpr);
      fond.height = canvas.height = Math.round(H * dpr);
      dessinerCiel(fond, theme, dpr);
    },
    pas(dt) {
      sim.pas(dt);
      let mx = 0, my = 0;
      for (let i = 0; i < sim.n; i++) { mx += sim.px[i]; my += sim.py[i]; }
      mx /= sim.n; my /= sim.n;
      cam.x += (mx * 0.7 - cam.x) * Math.min(1, dt * 1.2);
      cam.y += (my * 0.6 - cam.y) * Math.min(1, dt * 1.2);
    },
    dessiner() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const R = sim.R, D = R * 3.2;
      const f = Math.min((0.5 * W * D) / (1.7 * R), (0.4 * H * D) / (0.9 * R));
      const ox = W / 2 - cam.x * (f / D), oy = H * 0.42 + cam.y * (f / D);
      const { n, px, py, pz, vx, vy } = sim;
      const zMax = R * 1.4, plage = R * 2.8;
      ctx.lineCap = "round";
      ctx.strokeStyle = theme.oiseaux;
      for (let c = 0; c < 4; c++) {
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          let k = Math.floor((zMax - pz[i]) / plage * 4); k = k < 0 ? 0 : k > 3 ? 3 : k;
          if (k !== c) continue;
          const s = f / (pz[i] + D), x = ox + px[i] * s, y = oy - py[i] * s, l = 0.014 * s;
          ctx.moveTo(x + vx[i] * l, y - vy[i] * l); ctx.lineTo(x - vx[i] * l, y + vy[i] * l);
        }
        ctx.globalAlpha = theme.alphaOiseaux[c];
        ctx.lineWidth = 0.8 + c * 0.35;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  };
}

function apercuToile(canvas, fond) {
  const ctx = canvas.getContext("2d");
  const tiges = document.createElement("canvas");
  const T = new Toile();
  const araignee = new Araignee(T);
  const mouches = new Mouches(T);
  const CYCLE = ["orbe", "secteur", "deux"];
  let D = null, W = 1, H = 1, dpr = 1, k = 0, chrono = 0, prochaineMouche = 0;

  function charger() {
    chargerPrereglage(CYCLE[k % CYCLE.length], T, D, W, H, true);
    araignee.reinit(); mouches.vider();
    chrono = 0; prochaineMouche = T.finConstruction + 2.5;
  }
  return {
    redimensionner(w, h, d) {
      W = w; H = h; dpr = d;
      fond.width = canvas.width = Math.round(W * dpr);
      fond.height = canvas.height = Math.round(H * dpr);
      D = creerDecor(W, H); dessinerFond(fond, dpr, "#8fe9ff");
      // Les tiges font partie de la scène : elles passent devant le bandeau, avec la toile.
      tiges.width = canvas.width; tiges.height = canvas.height; D.dessinerSupports(tiges, dpr);
      T.W = W; T.H = H;
      charger();
    },
    pas(dt) {
      chrono += dt;
      if (T.t > prochaineMouche) {
        prochaineMouche = T.t + 4 + Math.random() * 2;
        const a = Math.random() * Math.PI * 2;
        mouches.ajouter(W / 2 + Math.cos(a) * W * 0.45, H * 0.45 + Math.sin(a) * H * 0.45);
      }
      if (T.t > T.finConstruction + 24) { k++; charger(); }
      araignee.appliquerForces(); mouches.appliquerForces();
      T.pas(dt); mouches.update(dt); araignee.update(dt, mouches);
    },
    dessiner() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(tiges, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const { x, y, ca, cb, ctype, vivant, cnaiss, m, t } = T;
      for (let type = 0; type < 2; type++) {
        ctx.strokeStyle = type === TYPE.GLU ? "rgba(244,236,220,.6)" : "rgba(222,232,244,.75)";
        ctx.lineWidth = type === TYPE.GLU ? 0.8 : 1;
        ctx.beginPath();
        for (let c = 0; c < m; c++) {
          if (vivant[c] !== 1 || cnaiss[c] > t || ctype[c] !== type) continue;
          ctx.moveTo(x[ca[c]], y[ca[c]]); ctx.lineTo(x[cb[c]], y[cb[c]]);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(143,233,255,.95)"; ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let c = 0; c < m; c++) {
        if (vivant[c] !== 1 || cnaiss[c] > t || t - cnaiss[c] > 0.3) continue;
        ctx.moveTo(x[ca[c]], y[ca[c]]); ctx.lineTo(x[cb[c]], y[cb[c]]);
      }
      ctx.stroke();
      mouches.dessiner(ctx, performance.now() / 1000);
      araignee.dessiner(ctx);
    },
  };
}

function apercuMetro(canvas, fond) {
  const ctx = canvas.getContext("2d");
  const R = new Reseau();
  R.params.affluence = 1.6;
  let W = 1, H = 1, dpr = 1, pret = false;
  return {
    redimensionner(w, h, d) {
      W = w; H = h; dpr = d;
      fond.width = canvas.width = Math.round(W * dpr);
      fond.height = canvas.height = Math.round(H * dpr);
      dessinerFond(fond, dpr, "#c29bff");
      R.cadrer(W * 0.08, H * 0.12, W * 0.84, H * 0.62);
      if (!pret) { chargerSituation(R, "reseau"); pret = true; for (let i = 0; i < 600; i++) R.pas(1 / 60); }
      R.synchroniser();
    },
    pas(dt) { R.pas(dt); },
    dessiner() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dessinerReseau(ctx, R, {});
    },
  };
}
