// 12 Grille bento : six projets dans une grille à tailles mêlées.
// Après un survol maintenu (0,5 s par défaut), la carte visée s'agrandit et les autres se tassent en glissant.
// Les proportions de chaque colonne, rangée et case sont des ressorts : tout bouge ensemble, sans à-coup.
import { PROJETS, visuel } from "../../commun/navigation/projets.js";
import { demarrer, Ressort, creerPanneau, reglages, ICONES, echapper, lettres } from "../../commun/navigation/navigation.js";
import { ouvrirFiche, ficheOuverte } from "../../commun/navigation/fiche.js";

const TEINTE = "#7c6cff";
const $ = (id) => document.getElementById(id);
const opts = { delai: 0.5, agrandissement: 1.9, ecart: 14 };
const PAR_PAGE = 6, PAGES = Math.ceil(PROJETS.length / PAR_PAGE);
let page = 0;

// Structure (d'après la maquette) : colonne gauche [A haut, B bas] | partie droite [rangée 1 : C large, D] [rangée 2 : E, F large]
// Chaque niveau a ses poids ; une case agrandie multiplie les poids de sa colonne, de sa rangée et d'elle-même.
const BASE = { col: [0.37, 0.63], gauche: [0.66, 0.34], rangs: [0.5, 0.5], r1: [0.62, 0.38], r2: [0.38, 0.62] };
const W = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, v.map((x) => new Ressort(x, 140, 0.9))]));
// Pour chaque case : liste des [niveau, index] concernés
const CHEMINS = [
  [["col", 0], ["gauche", 0]], [["col", 0], ["gauche", 1]],
  [["col", 1], ["rangs", 0], ["r1", 0]], [["col", 1], ["rangs", 0], ["r1", 1]],
  [["col", 1], ["rangs", 1], ["r2", 0]], [["col", 1], ["rangs", 1], ["r2", 1]],
];

const cartes = Array.from({ length: PAR_PAGE }, (_, k) => {
  const el = document.createElement("div");
  el.className = "carte"; el.dataset.k = k; el.tabIndex = 0; el.setAttribute("role", "listitem");
  el.innerHTML = `<div class="contenu"></div><div class="attente"></div>`;
  $("grille").appendChild(el);
  return { el, contenu: el.querySelector(".contenu"), attente: el.querySelector(".attente"), zoom: new Ressort(1.08, 120, 0.85), info: new Ressort(0, 120, 1), p: null };
});
function remplir(c, p) {
  c.p = p; c.el.style.background = p.couleur; c.el.setAttribute("aria-label", `${p.nom}, ${p.cat}`);
  c.contenu.innerHTML = `${visuel(p, 0)}<div class="voile"></div><div class="texte"><span class="num">${p.num}</span><h2>${lettres(p.nom)}</h2>
    <span class="plus">${echapper(p.cat)} / ${p.annee}${ICONES.ouvrir}</span></div>`;
  c.svg = c.contenu.querySelector("svg"); c.plus = c.contenu.querySelector(".plus"); c.lettres = [...c.contenu.querySelectorAll(".l")];
}
const projetsDe = (pg) => Array.from({ length: PAR_PAGE }, (_, k) => PROJETS[(pg * PAR_PAGE + k) % PROJETS.length]);
projetsDe(0).forEach((p, k) => remplir(cartes[k], p));

$("suivants").innerHTML = `${ICONES.melanger}Projets suivants`;
$("aide").innerHTML = `<span>Survoler une carte et attendre</span><span>${ICONES.clavier}Tab, Entrée</span>`;

creerPanneau([
  { type: "curseur", nom: "Délai avant de décaler", min: 0, max: 1.5, pas: 0.05, valeur: opts.delai, format: (v) => v.toFixed(2) + " s", change: (v) => (opts.delai = v) },
  { type: "curseur", nom: "Agrandissement", min: 1.2, max: 3, pas: 0.1, valeur: opts.agrandissement, format: (v) => "× " + v.toFixed(1), change: (v) => { opts.agrandissement = v; viser(active); } },
  { type: "curseur", nom: "Écart", min: 0, max: 40, pas: 1, valeur: opts.ecart, format: (v) => v + " px", change: (v) => (opts.ecart = v) },
]);

// ---------- Survol avec délai ----------
let active = -1, visee = -1, chrono = 0;
function viser(k) {
  active = k;
  for (const [niveau, ws] of Object.entries(W)) ws.forEach((r, j) => (r.cible = BASE[niveau][j]));
  if (k >= 0) for (const [niveau, j] of CHEMINS[k]) W[niveau][j].cible = BASE[niveau][j] * opts.agrandissement;
  cartes.forEach((c, j) => {
    c.zoom.cible = j === k ? 1 : k < 0 ? 1.04 : 1.1;
    c.info.cible = j === k ? 1 : 0;
  });
  if (k >= 0) cartes[k].lettres.forEach((l, i) => l.animate([{ transform: "translateY(40%)", opacity: 0 }, { transform: "none", opacity: 1 }],
    { duration: 480 / reglages.ralenti, delay: (i * 30) / reglages.ralenti, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
}
function survoler(k) {
  if (k === visee) return;
  visee = k; chrono = 0;
  cartes.forEach((c, j) => {
    const a = c.attente;
    a.getAnimations().forEach((x) => x.cancel());
    // La barre d'attente se remplit pendant le délai
    if (j === k && k !== active && opts.delai > 0) a.animate([{ width: "0%" }, { width: "100%" }], { duration: (opts.delai * 1000) / reglages.ralenti, easing: "linear" });
  });
}
$("grille").addEventListener("pointerover", (e) => { const c = e.target.closest(".carte"); if (c) survoler(Number(c.dataset.k)); });
$("grille").addEventListener("pointerleave", () => survoler(-1));
$("grille").addEventListener("focusin", (e) => { const c = e.target.closest(".carte"); if (c) survoler(Number(c.dataset.k)); });
$("grille").addEventListener("click", (e) => { const c = e.target.closest(".carte"); if (c) ouvrir(Number(c.dataset.k)); });
addEventListener("keydown", (e) => {
  if (ficheOuverte()) return;
  const c = e.target.closest?.(".carte");
  if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); ouvrir(Number(c.dataset.k)); }
});
function ouvrir(k) { ouvrirFiche(cartes[k].el, cartes[k].p, { rayon: 16 }); }

// ---------- Projets suivants : les cartes basculent une à une ----------
let enChangement = false;
$("suivants").addEventListener("click", async () => {
  if (enChangement) return; enChangement = true;
  page = (page + 1) % PAGES;
  $("page").textContent = `${page + 1} / ${PAGES}`;
  survoler(-1); viser(-1);
  const t = 360 / reglages.ralenti, E = "cubic-bezier(.5,0,.75,0)", S = "cubic-bezier(.2,.8,.2,1)";
  const nouveaux = projetsDe(page);
  await Promise.all(cartes.map((c, k) => c.el.animate([{ clipPath: "inset(0 0 0 0 round 16px)" }, { clipPath: "inset(0 0 100% 0 round 16px)" }],
    { duration: t, delay: (k * 55) / reglages.ralenti, easing: E, fill: "forwards" }).finished.then((a) => {
    remplir(c, nouveaux[k]);
    a.cancel();
    return c.el.animate([{ clipPath: "inset(100% 0 0 0 round 16px)" }, { clipPath: "inset(0 0 0 0 round 16px)" }], { duration: t * 1.4, easing: S }).finished;
  })));
  enChangement = false;
});

// ---------- Mise en page ----------
let L = 0, H = 0, zone = { x: 0, y: 0, w: 0, h: 0 }, mobile = false;
function taille() {
  L = innerWidth; H = innerHeight; mobile = L < 760;
  const w = Math.min(L - 64, 1640), h = Math.min(H - 170, w * 0.5);
  zone = mobile ? { x: 12, y: 84, w: L - 24, h: H - 150 } : { x: (L - w) / 2, y: Math.max(84, (H - h) / 2 + 6), w, h };
}
// Répartit une longueur selon des poids (avec écart entre les morceaux)
function repartir(debut, longueur, ws) {
  const g = opts.ecart, somme = ws.reduce((a, r) => a + Math.max(0.01, r.x), 0), utile = longueur - g * (ws.length - 1);
  let x = debut;
  return ws.map((r) => { const l = (utile * Math.max(0.01, r.x)) / somme, seg = [x, l]; x += l + g; return seg; });
}

demarrer({
  teinte: TEINTE,
  redimensionner: taille,
  pas(dt) {
    if (visee !== active && !ficheOuverte()) {
      chrono += dt;
      if (chrono >= opts.delai) viser(visee);
    }
    for (const ws of Object.values(W)) for (const r of ws) r.pas(dt);
    for (const c of cartes) { c.zoom.pas(dt); c.info.pas(dt); }
  },
  dessiner() {
    const rects = [];
    if (mobile) {
      // Sur mobile : une colonne, les poids pilotent les hauteurs
      const ws = cartes.map((_, k) => ({ x: CHEMINS[k].reduce((a, [n, j]) => a * W[n][j].x / BASE[n][j], 1) }));
      repartir(zone.y, zone.h, ws).forEach(([y, h]) => rects.push([zone.x, y, zone.w, h]));
    } else {
      const [[x0, w0], [x1, w1]] = repartir(zone.x, zone.w, W.col);
      const gch = repartir(zone.y, zone.h, W.gauche);
      gch.forEach(([y, h]) => rects.push([x0, y, w0, h]));
      const [[y1, h1], [y2, h2]] = repartir(zone.y, zone.h, W.rangs);
      repartir(x1, w1, W.r1).forEach(([x, w]) => rects.push([x, y1, w, h1]));
      repartir(x1, w1, W.r2).forEach(([x, w]) => rects.push([x, y2, w, h2]));
    }
    cartes.forEach((c, k) => {
      const [x, y, w, h] = rects[k];
      c.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      c.el.style.width = w + "px"; c.el.style.height = h + "px";
      c.svg.style.transform = `scale(${c.zoom.x})`;
      c.plus.style.opacity = c.info.x; c.plus.style.transform = `translateY(${(1 - c.info.x) * 10}px)`;
      c.el.style.zIndex = k === active ? 3 : 1;
    });
  },
});
