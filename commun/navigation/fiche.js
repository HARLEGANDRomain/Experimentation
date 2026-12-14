// Ouverture d'un projet : la carte cliquée s'agrandit jusqu'à la fiche (élément partagé), puis le texte arrive en cascade.
// À la fermeture, le visuel revient se poser exactement sur la carte, même si elle a bougé entre-temps.
import { visuel } from "./projets.js";
import { ICONES, reglages, lettres, echapper } from "./navigation.js";

let ouverte = null;
export const ficheOuverte = () => !!ouverte;
const EASE = "cubic-bezier(.2, .8, .2, 1)";
const duree = (ms) => ms / reglages.ralenti;

function cadreCible() {
  const L = innerWidth, H = innerHeight;
  if (L < 760) return { left: 0, top: 0, width: L, height: Math.round(H * 0.5), r: 0 };
  return { left: 0, top: 0, width: Math.round(L * 0.6), height: H, r: 0 };
}
const enPx = (c) => ({ left: c.left + "px", top: c.top + "px", width: c.width + "px", height: c.height + "px", borderRadius: c.r + "px" });
function cadreDe(el, r) { const b = el.getBoundingClientRect(); return { left: b.left, top: b.top, width: b.width, height: b.height, r }; }

// source : élément de la carte (ou fonction qui le renvoie, pour retrouver la carte au retour) ; rayon : arrondi de la carte
export function ouvrirFiche(source, projet, { variante = 0, rayon = 14, apresFermeture } = {}) {
  if (ouverte) return;
  const el = () => (typeof source === "function" ? source() : source);
  const depart = cadreDe(el(), rayon);
  const f = document.createElement("div");
  f.className = "fiche"; f.setAttribute("role", "dialog"); f.setAttribute("aria-modal", "true"); f.setAttribute("aria-label", projet.nom);
  f.innerHTML = `<div class="fiche-voile"></div>
    <div class="fiche-visuel">${visuel(projet, variante)}</div>
    <div class="fiche-texte">
      <span class="fiche-num a">${projet.num}</span>
      <h2 class="fiche-titre">${lettres(projet.nom)}</h2>
      <p class="fiche-cat a">${echapper(projet.cat)} / ${projet.annee}</p>
      <p class="fiche-resume a">${echapper(projet.resume)}</p>
      <dl class="fiche-infos">${projet.fiche.map(([k, v]) => `<div class="a"><dt>${echapper(k)}</dt><dd>${echapper(v)}</dd></div>`).join("")}</dl>
      <button class="fiche-retour a">${ICONES.precedent}Retour à la navigation</button>
    </div>
    <button class="fiche-fermer bouton-icone" aria-label="Fermer la fiche">${ICONES.fermer}</button>`;
  document.body.appendChild(f);
  const vis = f.querySelector(".fiche-visuel"), voile = f.querySelector(".fiche-voile");
  const morceaux = [...f.querySelectorAll(".fiche-texte .a, .fiche-titre .l, .fiche-fermer")];
  el().style.visibility = "hidden";

  const fin = cadreCible();
  vis.animate([enPx(depart), enPx(fin)], { duration: duree(720), easing: EASE, fill: "both" });
  vis.firstElementChild.animate([{ transform: "scale(1.0)" }, { transform: "scale(1.06)" }], { duration: duree(1400), easing: EASE, fill: "both" });
  voile.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duree(420), easing: "ease-out", fill: "both" });
  morceaux.forEach((m, i) => m.animate(
    [{ opacity: 0, transform: "translateY(26px)" }, { opacity: 1, transform: "none" }],
    { duration: duree(560), delay: duree(260 + i * 38), easing: EASE, fill: "both" }));

  let fermeture = false;
  const fermer = () => {
    if (fermeture) return; fermeture = true;
    removeEventListener("keydown", touche);
    const arrivee = cadreDe(el(), rayon), actuel = cadreDe(vis, 0);
    morceaux.forEach((m) => m.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(12px)" }], { duration: duree(180), fill: "both", easing: "ease-in" }));
    voile.animate([{ opacity: 1 }, { opacity: 0 }], { duration: duree(460), delay: duree(80), fill: "both" });
    vis.firstElementChild.animate([{ transform: "scale(1.06)" }, { transform: "scale(1)" }], { duration: duree(560), easing: EASE, fill: "both" });
    vis.animate([enPx(actuel), enPx(arrivee)], { duration: duree(600), delay: duree(60), easing: EASE, fill: "both" }).finished.then(() => {
      el().style.visibility = ""; f.remove(); ouverte = null; apresFermeture?.();
    });
  };
  const touche = (e) => { if (e.key === "Escape") { e.preventDefault(); fermer(); } };
  addEventListener("keydown", touche);
  f.querySelector(".fiche-fermer").addEventListener("click", fermer);
  f.querySelector(".fiche-retour").addEventListener("click", fermer);
  voile.addEventListener("click", fermer);
  setTimeout(() => f.querySelector(".fiche-fermer").focus({ preventScroll: true }), 50);
  ouverte = { fermer };
}
