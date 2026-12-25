// Sur téléphone, on passe d'une expérience à l'autre sans revenir à l'accueil :
// le titre en haut de page ouvre la même molette que l'accueil, par-dessus l'expérience.

import { experiences } from "../experiences.js";
import { creerMolette } from "./molette.js";
import { TELEPHONE } from "./ecran.js";

const liste = [...experiences].sort((a, b) => a.date.localeCompare(b.date));
const num = (i) => String(i + 1).padStart(2, "0");
const ici = liste.findIndex((e) => location.pathname.includes(`/experiences/${e.slug}/`));
const titre = document.querySelector(".titre");

if (titre && ici >= 0) {
  titre.querySelector("a").setAttribute("aria-label", "Retour à l'accueil, Expérimentations");
  const bouton = document.createElement("button");
  bouton.type = "button"; bouton.className = "parcours-ouvrir";
  bouton.setAttribute("aria-label", "Changer d'expérience"); bouton.setAttribute("aria-expanded", "false");
  // Trois onglets penchés, celui du milieu plus haut : la molette en petit.
  bouton.innerHTML = `<svg width="26" height="20" viewBox="0 0 26 20" fill="currentColor" aria-hidden="true"><path d="M3 5h4L5 15H1zM10.5 1h7l-3.5 18H7zM21 5h4l-2 10h-4z"/></svg>`;
  titre.append(bouton);

  // Pendant que le panneau est ouvert, l'expérience dessous est en pause : la molette a tout le téléphone pour elle.
  const image1 = window.requestAnimationFrame.bind(window), annuler1 = window.cancelAnimationFrame.bind(window);
  const attente = new Map();
  let gel = false, faux = 0;
  function geler(oui) {
    gel = oui;
    if (oui) {
      window.requestAnimationFrame = (f) => { if (!gel) return image1(f); attente.set(--faux, f); return faux; };
      window.cancelAnimationFrame = (id) => { if (!attente.delete(id)) annuler1(id); };
    } else {
      const suite = [...attente.values()]; attente.clear();
      window.requestAnimationFrame = image1;
      for (const f of suite) image1(f);
    }
  }

  let panneau = null, molette = null, image = 0;
  const h1 = titre.querySelector("h1");
  h1.addEventListener("click", () => { if (TELEPHONE.matches) ouvrir(); });
  bouton.addEventListener("click", ouvrir);

  function construire() {
    panneau = document.createElement("div");
    panneau.className = "parcours"; panneau.hidden = true;
    panneau.setAttribute("role", "dialog"); panneau.setAttribute("aria-modal", "true"); panneau.setAttribute("aria-label", "Changer d'expérience");
    panneau.innerHTML = `<div class="parcours-voile"></div>
      <div class="parcours-console">
        <strong></strong><p></p>
        <button type="button" class="parcours-aller"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 2l12 7-12 7z" fill="currentColor"/></svg><span></span></button>
        <div class="parcours-molette" aria-label="Choisir une expérience"></div>
      </div>`;
    document.body.append(panneau);
    // L'expérience dessous ne doit rien recevoir de ces gestes.
    for (const type of ["pointerdown", "pointermove", "pointerup", "wheel", "keydown", "touchstart", "touchmove", "mousedown", "click"]) panneau.addEventListener(type, (ev) => ev.stopPropagation());
    panneau.querySelector(".parcours-voile").addEventListener("click", fermer);
    panneau.querySelector(".parcours-aller").addEventListener("click", aller);
    panneau.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") fermer();
      if (ev.key !== "Tab") return;
      const f = [panneau.querySelector(".parcours-aller"), panneau.querySelector(".parcours-molette")];
      ev.preventDefault(); f[document.activeElement === f[0] ? 1 : 0].focus();
    });
    molette = creerMolette(panneau.querySelector(".parcours-molette"), { surCran: afficher });
    molette.remplir(liste.map((e, i) => ({ num: num(i), titre: e.titre, couleur: e.couleur })), ici);
  }
  function afficher(i) {
    const e = liste[i];
    panneau.style.setProperty("--c", e.couleur);
    panneau.querySelector("strong").textContent = e.titre;
    panneau.querySelector("p").textContent = e.resume;
    panneau.querySelector(".parcours-aller span").textContent = i === ici ? "Reprendre" : "Lancer";
  }
  function ouvrir() {
    if (!panneau) construire();
    if (!panneau.hidden) return;
    panneau.hidden = false; bouton.setAttribute("aria-expanded", "true");
    molette.remplir(liste.map((e, i) => ({ num: num(i), titre: e.titre, couleur: e.couleur })), ici, 2);
    afficher(ici);
    panneau.querySelector(".parcours-molette").focus({ preventScroll: true });
    dernier = performance.now(); reserve = 0;
    geler(true);
    image = image1(boucle);
  }
  function fermer() {
    panneau.hidden = true; annuler1(image); geler(false);
    bouton.setAttribute("aria-expanded", "false"); bouton.focus({ preventScroll: true });
  }
  // ---------- Expérience meilleure sur ordinateur ----------
  // Sans souris (ou dans une fenêtre très étroite), on prévient à l'entrée, une fois par visite, et on laisse le choix.
  const raison = liste[ici].mieuxSurPC, cleAvis = `mieux-pc-${liste[ici].slug}`;
  let vu = false;
  try { vu = sessionStorage.getItem(cleAvis) === "1"; } catch {}
  if (raison && !vu && window.matchMedia("(hover: none), (max-width: 759px)").matches) prevenir();
  function prevenir() {
    const avis = document.createElement("dialog");
    avis.className = "avis-pc";
    avis.setAttribute("aria-labelledby", "avis-pc-titre"); avis.setAttribute("aria-describedby", "avis-pc-texte");
    avis.innerHTML = `<svg width="72" height="66" viewBox="0 0 72 66" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h64v42H4zM20 62h32M36 46v16"/><path d="M30 14l16 12-7 1.5-3 7z" fill="currentColor" stroke="none"/></svg>
      <h2 id="avis-pc-titre">Meilleur sur ordinateur</h2><p id="avis-pc-texte"></p>
      <button type="button" class="avis-autre">Autre expérience</button><button type="button" class="avis-rester">Voir quand même</button>`;
    avis.querySelector("p").textContent = raison;
    for (const type of ["pointerdown", "pointermove", "pointerup", "wheel", "keydown", "touchstart", "touchmove", "mousedown", "click"]) avis.addEventListener(type, (ev) => ev.stopPropagation());
    document.body.append(avis);
    let suite = null;
    avis.addEventListener("close", () => {
      try { sessionStorage.setItem(cleAvis, "1"); } catch {}
      avis.remove(); geler(false); suite?.();
    });
    avis.querySelector(".avis-rester").addEventListener("click", () => avis.close());
    avis.querySelector(".avis-autre").addEventListener("click", () => {
      suite = TELEPHONE.matches ? ouvrir : () => (location.href = titre.querySelector("a").href);
      avis.close();
    });
    avis.showModal(); geler(true);
  }

  function aller() {
    const i = molette.index();
    if (i === ici) { fermer(); return; }
    // L'accueil rouvrira sur la nouvelle expérience, et le bouton retour du téléphone y mène directement.
    try { sessionStorage.setItem("accueil-retour", JSON.stringify({ k: i })); } catch {}
    location.replace(`../${liste[i].slug}/index.html`);
  }

  // Boucle de la molette, au pas fixe de 1/60 s, seulement quand le panneau est ouvert.
  const PAS = 1 / 60;
  let dernier = 0, reserve = 0;
  function boucle(t) {
    image = image1(boucle);
    reserve = Math.min(3 * PAS, reserve + Math.max(0, t - dernier) / 1000); dernier = t;
    if (reserve < PAS - 0.002) return;
    while (reserve >= PAS - 0.002) { molette.pas(PAS); reserve -= PAS; }
    if (reserve < 0) reserve = 0;
    molette.dessiner();
  }
}
