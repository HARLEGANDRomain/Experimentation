// 09 Cartes horizontales : une bande de cartes étroites qui défile en boucle ;
// la carte qui passe au centre s'élargit en continu (seulement en largeur) et révèle son titre.
import { PROJETS, visuel } from "../../commun/navigation/projets.js";
import { demarrer, Defileur, suivrePointeur, deltaMolette, creerPanneau, lettres, reglages, ICONES, echapper, lisse } from "../../commun/navigation/navigation.js";
import { ouvrirFiche, ficheOuverte } from "../../commun/navigation/fiche.js";

const TEINTE = "#3d8bff";
const N = PROJETS.length;
const $ = (id) => document.getElementById(id);
const D = new Defileur(N);
D.inertie = 0.45; D.aimant = 45;
const opts = { ouverture: 2.4, ecart: 14, penche: true, parallaxe: true };
let L = 0, H = 0, h = 400, wb = 120, we = 300, cy = 0;

const cartes = PROJETS.map((p, i) => {
  const el = document.createElement("div");
  el.className = "carte"; el.dataset.i = i; el.style.background = p.couleur; el.setAttribute("role", "option"); el.setAttribute("aria-label", p.nom);
  el.innerHTML = `${visuel(p, 0)}<div class="vertical"><small>${p.num}</small>${echapper(p.nom)}</div>
    <div class="infos"><span class="num">${p.num} / ${String(N).padStart(2, "0")}</span><h2>${lettres(p.nom)}</h2><p>${echapper(p.cat)} / ${p.annee}</p></div>`;
  $("cartes").appendChild(el);
  return { el, svg: el.querySelector("svg"), vert: el.querySelector(".vertical"), infos: el.querySelector(".infos"), lettres: [...el.querySelectorAll(".infos .l")] };
});
$("total").textContent = String(N).padStart(2, "0");
$("aide").innerHTML = `<span>${ICONES.souris}Molette</span><span>${ICONES.main}Glisser</span><span>${ICONES.clavier}Gauche, droite, Entrée</span>`;

creerPanneau([
  { type: "curseur", nom: "Ouverture de la carte centrale", min: 1.4, max: 4, pas: 0.1, valeur: opts.ouverture, format: (v) => "× " + v.toFixed(1), change: (v) => { opts.ouverture = v; taille(); } },
  { type: "curseur", nom: "Écart", min: 0, max: 40, pas: 1, valeur: opts.ecart, format: (v) => v + " px", change: (v) => { opts.ecart = v; } },
  { type: "curseur", nom: "Inertie", min: 0, max: 0.9, pas: 0.02, valeur: D.inertie, format: (v) => v.toFixed(2) + " s", change: (v) => (D.inertie = v) },
  { type: "curseur", nom: "Aimant", min: 10, max: 200, pas: 5, valeur: D.aimant, format: (v) => Math.round(v), change: (v) => (D.aimant = v) },
  { type: "segments", nom: "Effets", options: [[3, "Tous"], [1, "Parallaxe"], [0, "Aucun"]], valeur: 3, change: (v) => { opts.parallaxe = v >= 1; opts.penche = v >= 3; } },
]);

function taille() {
  L = innerWidth; H = innerHeight;
  h = Math.min(H * 0.6, 620);
  cy = H * 0.5;
  // Largeur des cartes étroites : assez pour que la boucle déborde toujours de l'écran
  wb = Math.max(h * 0.3, (L * 1.2) / (N - 1.5));
  we = Math.min(L * 0.62, wb * opts.ouverture);
  for (const c of cartes) c.el.style.height = h + "px";
  const pr = $("progression");
  Object.assign(pr.style, { left: L * 0.2 + "px", width: L * 0.6 + "px", top: cy + h / 2 + 34 + "px" });
}

// Largeur d'une carte selon son écart d au centre, et position de son centre :
// X(d) = intégrale de 0 à d de (largeur + écart), ce qui garde les cartes jointives pendant qu'elles s'élargissent.
const bosse = (a) => lisse(1 - a);
const integraleBosse = (a) => { const u = 1 - Math.min(1, a); return 0.5 - (u ** 3 - u ** 4 / 2); };
const largeur = (d) => wb + (we - wb) * bosse(Math.abs(d));
const centreX = (d) => Math.sign(d) * ((wb + opts.ecart) * Math.abs(d) + (we - wb) * integraleBosse(Math.abs(d)));

// ---------- Entrées ----------
suivrePointeur($("scene"), {
  debut: () => D.saisir(),
  mouvement: (dx, dy, vx) => D.deplacer(-dx / (wb + opts.ecart), -vx / (wb + opts.ecart)),
  fin: () => D.lacher(),
  clic: (cible) => {
    const c = cible.closest(".carte"); if (!c) return;
    const i = Number(c.dataset.i);
    if (i === D.index && Math.abs(D.decalage(i)) < 0.2) ouvrir(i); else D.vers(i);
  },
});
addEventListener("wheel", (e) => {
  if (ficheOuverte() || e.target.closest(".panneau")) return;
  e.preventDefault();
  const d = deltaMolette(e);
  D.molette((Math.abs(d.x) > Math.abs(d.y) ? d.x : d.y) / 120);
}, { passive: false });
addEventListener("keydown", (e) => {
  if (ficheOuverte() || e.target.closest?.(".panneau")) return;
  if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); D.aller(1); }
  else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); D.aller(-1); }
  else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ouvrir(D.indexCible); }
});
function ouvrir(i) { D.vers(i); ouvrirFiche(cartes[i].el, PROJETS[i], { rayon: 6 }); }

// Les lettres du titre montent une à une quand une carte s'ouvre
let ouverteAvant = -1;
function revelerTitre(i) {
  if (ouverteAvant === i) return; ouverteAvant = i;
  cartes[i].lettres.forEach((l, k) => l.animate([{ transform: "translateY(110%)", opacity: 0 }, { transform: "none", opacity: 1 }],
    { duration: 520 / reglages.ralenti, delay: (80 + k * 32) / reglages.ralenti, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
}

demarrer({
  teinte: TEINTE,
  redimensionner: taille,
  pas: (dt) => D.pas(dt),
  dessiner() {
    const v = Math.max(-8, Math.min(8, D.v));
    for (let i = 0; i < N; i++) {
      const c = cartes[i], d = D.decalage(i), a = Math.abs(d);
      const w = largeur(d), x = L / 2 + centreX(d) - w / 2;
      const ouvert = bosse(a);
      c.el.style.width = w + "px";
      const skew = opts.penche ? -v * 0.9 : 0;
      c.el.style.transform = `translate3d(${x}px, ${cy - h / 2}px, 0) skewX(${skew}deg)`;
      // Parallaxe du visuel : il glisse moins vite que la carte
      c.svg.style.transform = opts.parallaxe ? `translateX(${Math.max(-70, Math.min(70, -d * 45))}px) scale(${1.12 - 0.12 * ouvert})` : "";
      c.vert.style.opacity = 1 - lisse(ouvert * 1.6);
      c.vert.style.transform = `translateX(-50%) rotate(180deg) translateY(${-ouvert * 40}px)`;
      const info = lisse((ouvert - 0.55) / 0.45);
      c.infos.style.opacity = info;
      c.infos.style.transform = `translateY(${(1 - info) * 24}px)`;
      c.el.setAttribute("aria-selected", String(i === D.index));
      c.el.style.zIndex = Math.round(10 - a);
    }
    if (Math.abs(D.cible - D.pos) < 0.25) revelerTitre(D.indexCible); else if (ouverteAvant !== D.indexCible) ouverteAvant = -1;
    const r = ((D.pos % N) + N) % N;
    $("barre").style.width = (100 / N) + "%";
    $("barre").style.left = (r / N) * 100 + "%";
    $("courant").textContent = String(D.index + 1).padStart(2, "0");
  },
});
