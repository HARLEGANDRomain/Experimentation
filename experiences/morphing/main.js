import { dessinerFond } from "../../commun/fond.js";
import { CONTOURS, NUAGES, contour, aligner, nuage, ordonner, melanger, alea } from "./formes.js";
import { Morph, matrice } from "./morph.js";
import { creerRendu } from "./rendu.js";

const TEINTE = "#ff7ac6";
const $ = (id) => document.getElementById(id);
const canvasFond = $("fond"), canvas = $("scene"), ctx = canvas.getContext("2d");

const etat = {
  mode: "nuage",
  forme: { nuage: "sphere", contour: "cercle" },
  points: { nuage: 4000, contour: 160 },
  taille: { nuage: 1.6, contour: 1.2 },
  correspondance: "proche", enchainer: true, attente: 1.2,
  rotation: 0.4, trainee: 0, couleur: "teinte",
  repousser: true, trajets: false, remplir: true, sommets: false,
  mot: "Morph",
  ax: 0.35, ay: 0, vax: 0, vay: 0, zoom: 1,
  L: 1, H: 1, dpr: 1,
};
const ORDRE = { nuage: Object.keys(NUAGES), contour: Object.keys(CONTOURS) };
const NOMS = { nuage: NUAGES, contour: CONTOURS };

const morph = new Morph(etat.points.nuage);
const rendu = creerRendu(TEINTE);
let graine = 1;
const hasardCorresp = alea(7);

// ---------- Formes ----------
function cible(cle) {
  const n = morph.n;
  graine++;
  if (etat.mode === "contour") {
    const P = contour(cle, n, graine * 31);
    return etat.correspondance === "proche" ? aligner(morph.p, P, n) : melanger(P, n, hasardCorresp);
  }
  const P = nuage(cle, n, graine, etat.mot.trim() || "Morph");
  return etat.correspondance === "proche" ? ordonner(P, n) : melanger(P, n, hasardCorresp);
}

function allerA(cle) {
  etat.forme[etat.mode] = cle;
  morph.vers(cible(cle));
  for (const b of document.querySelectorAll(`#formes-${etat.mode} button`)) b.setAttribute("aria-pressed", String(b.dataset.forme === cle));
  const ordre = ORDRE[etat.mode];
  $("etat-nom").textContent = cle === "texte" ? (etat.mot.trim() || "Morph") : NOMS[etat.mode][cle].nom;
  $("etat-detail").textContent = `${String(ordre.indexOf(cle) + 1).padStart(2, "0")} / ${String(ordre.length).padStart(2, "0")}`;
}

function suivante() {
  const ordre = ORDRE[etat.mode];
  allerA(ordre[(ordre.indexOf(etat.forme[etat.mode]) + 1) % ordre.length]);
}

for (const mode of ["nuage", "contour"]) {
  for (const b of document.querySelectorAll(`#formes-${mode} button`)) b.addEventListener("click", () => allerA(b.dataset.forme));
}
function formerMot() { etat.mot = $("mot").value.slice(0, 14); allerA("texte"); }
$("mot").addEventListener("keydown", (e) => { if (e.key === "Enter") { formerMot(); $("mot").blur(); } e.stopPropagation(); });
$("mot-ok").addEventListener("click", formerMot);

// ---------- Mode ----------
function choisirMode(mode) {
  etat.mode = mode;
  morph.plan = mode === "contour";
  canvas.dataset.mode = mode;
  for (const b of document.querySelectorAll("#modes button")) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
  for (const el of document.querySelectorAll("[data-pour]")) el.hidden = el.dataset.pour !== mode;
  const pts = $("points");
  if (mode === "contour") { pts.min = 24; pts.max = 400; pts.step = 4; }
  else { pts.min = 500; pts.max = 12000; pts.step = 500; }
  pts.value = etat.points[mode]; majPoints();
  $("taille").value = etat.taille[mode]; majTaille();
  $("taille-nom").textContent = mode === "contour" ? "Épaisseur" : "Taille des points";
  $("astuce").textContent = mode === "contour"
    ? "Le contour est rééchantillonné à pas constant, puis décalé pour que chaque point parcoure le moins de chemin possible. Passe le pointeur sur le tracé pour le bousculer."
    : "Glisse pour faire tourner le nuage, molette pour zoomer. Passe le pointeur dessus pour écarter les points. Espace met en pause, la flèche droite passe à la forme suivante.";
  etat.ay = 0;
  if (mode === "contour") { etat.ax = 0; } else etat.ax = 0.35;
  morph.redimensionner(etat.points[mode], true);
  allerA(etat.forme[mode]);
  for (const el of document.querySelectorAll("input[type=range]")) el.dispatchEvent(new Event("input"));
}
for (const b of document.querySelectorAll("#modes button")) b.addEventListener("click", () => { if (b.dataset.mode !== etat.mode) choisirMode(b.dataset.mode); });

// ---------- Réglages ----------
const fr = (v, d = 1) => Number(v).toLocaleString("fr-FR", { maximumFractionDigits: d });
function curseur(id, fn, fmt = (v) => fr(v, 2)) {
  const el = $(id), out = $(id + "-val");
  const maj = () => { const v = Number(el.value); fn(v); if (out) out.textContent = fmt(v); };
  el.addEventListener("input", maj); maj();
  return maj;
}
curseur("duree", (v) => (morph.params.duree = v), (v) => `${fr(v)} s`);
curseur("attente", (v) => (etat.attente = v), (v) => `${fr(v)} s`);
curseur("amplitude", (v) => (morph.params.amplitude = v), (v) => fr(v));
curseur("decalage", (v) => (morph.params.decalage = v));
curseur("inertie", (v) => (morph.params.inertie = v));
curseur("rotation", (v) => (etat.rotation = v), (v) => fr(v));
curseur("trainee", (v) => (etat.trainee = v));
const majTaille = curseur("taille", (v) => (etat.taille[etat.mode] = v), (v) => fr(v));
let attentePoints = 0;
const majPoints = curseur("points", (v) => {
  if (v === etat.points[etat.mode] && v === morph.n) return;
  etat.points[etat.mode] = v;
  // On attend que le curseur se pose avant de régénérer
  clearTimeout(attentePoints);
  attentePoints = setTimeout(() => { if (morph.n !== v) { morph.redimensionner(v, true); allerA(etat.forme[etat.mode]); } }, 120);
}, (v) => v.toLocaleString("fr-FR"));

function segments(id, fn) {
  const btns = document.querySelectorAll(`#${id} button`);
  for (const b of btns) b.addEventListener("click", () => {
    for (const x of btns) x.setAttribute("aria-pressed", String(x === b));
    fn(b.dataset.v);
  });
}
segments("courbes", (v) => (morph.params.courbe = v));
segments("trajets", (v) => { morph.params.trajet = v; $("ligne-amplitude").hidden = v === "direct"; });
segments("ordres", (v) => (morph.params.ordreDecalage = v));
segments("correspondances", (v) => { etat.correspondance = v; allerA(etat.forme[etat.mode]); });
segments("couleurs", (v) => (etat.couleur = v));

function interrupteur(id, cle) {
  $(id).addEventListener("click", (e) => {
    etat[cle] = !etat[cle];
    e.currentTarget.setAttribute("aria-pressed", String(etat[cle]));
  });
}
interrupteur("repousser", "repousser");
interrupteur("trajets-voir", "trajets");
interrupteur("remplir", "remplir");
interrupteur("sommets", "sommets");

const ICONE_PAUSE = '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>', ICONE_LECTURE = '<path d="M7 4.5l12 7.5-12 7.5z"/>';
function majEnchainer() {
  $("enchainer").setAttribute("aria-pressed", String(etat.enchainer));
  $("enchainer-icone").innerHTML = etat.enchainer ? ICONE_PAUSE : ICONE_LECTURE;
  $("enchainer-texte").textContent = etat.enchainer ? "Pause" : "Enchaîner";
}
$("enchainer").addEventListener("click", () => { etat.enchainer = !etat.enchainer; majEnchainer(); });
$("suivante").addEventListener("click", suivante);
window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type === "text") return;
  if (e.code === "Space") { e.preventDefault(); etat.enchainer = !etat.enchainer; majEnchainer(); }
  else if (e.key === "ArrowRight") { e.preventDefault(); suivante(); }
});

$("replier").addEventListener("click", (e) => {
  const replie = $("panneau").classList.toggle("replie");
  e.currentTarget.setAttribute("aria-expanded", String(!replie));
});
if (window.innerWidth < 600) $("replier").click();

// ---------- Pointeur ----------
const pointeur = { dedans: false, x: 0, y: 0, glisse: false, id: -1, px: 0, py: 0 };
canvas.addEventListener("pointerdown", (e) => {
  pointeur.dedans = true; pointeur.x = e.clientX; pointeur.y = e.clientY;
  if (etat.mode !== "nuage") return;
  pointeur.glisse = true; pointeur.id = e.pointerId; pointeur.px = e.clientX; pointeur.py = e.clientY;
  etat.vax = etat.vay = 0;
  canvas.setPointerCapture(e.pointerId); canvas.classList.add("glisse");
});
canvas.addEventListener("pointermove", (e) => {
  pointeur.dedans = true; pointeur.x = e.clientX; pointeur.y = e.clientY;
  if (!pointeur.glisse || e.pointerId !== pointeur.id) return;
  const dx = e.clientX - pointeur.px, dy = e.clientY - pointeur.py;
  pointeur.px = e.clientX; pointeur.py = e.clientY;
  etat.ay += dx * 0.008; etat.ax = Math.max(-1.4, Math.min(1.4, etat.ax + dy * 0.008));
  etat.vay = dx * 0.008 * 60; etat.vax = dy * 0.008 * 60;
});
function relacher(e) {
  if (e.pointerType !== "mouse") pointeur.dedans = false;
  if (!pointeur.glisse || e.pointerId !== pointeur.id) return;
  pointeur.glisse = false; canvas.classList.remove("glisse");
}
canvas.addEventListener("pointerup", relacher);
canvas.addEventListener("pointercancel", relacher);
canvas.addEventListener("pointerleave", () => { if (!pointeur.glisse) pointeur.dedans = false; });
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  etat.zoom = Math.max(0.45, Math.min(2.4, etat.zoom * Math.exp(-e.deltaY * 0.0012)));
}, { passive: false });

// ---------- Vue ----------
function vue() {
  const panneau = !$("panneau").classList.contains("replie") && etat.L > 900;
  const largeur = panneau ? etat.L - 352 : etat.L;
  return {
    R: matrice(etat.ax, etat.ay, etat.mode === "contour"),
    echelle: Math.min(largeur, etat.H) * 0.31 * etat.zoom,
    cx: largeur / 2, cy: etat.H / 2 + (etat.L < 600 ? 30 : 0),
  };
}

function redimensionner() {
  etat.dpr = Math.min(window.devicePixelRatio || 1, 2);
  etat.L = window.innerWidth; etat.H = window.innerHeight;
  for (const c of [canvasFond, canvas]) { c.width = Math.round(etat.L * etat.dpr); c.height = Math.round(etat.H * etat.dpr); }
  dessinerFond(canvasFond, etat.dpr, TEINTE);
}
window.addEventListener("resize", redimensionner);

// ---------- Boucle à 60 Hz, pas fixe de 1/60 s ----------
const PAS = 1 / 60;
let dernier = performance.now(), reserve = 0, cumul = 0, images = 0;

function pas(dt) {
  morph.pas(dt);
  if (etat.enchainer && morph.t > morph.params.duree + etat.attente) suivante();
  // Rotation automatique, et élan après un glisser
  if (!pointeur.glisse) {
    etat.ay += (etat.mode === "contour" ? 0.3 : 0.6) * etat.rotation * dt + etat.vay * dt;
    etat.ax = Math.max(-1.4, Math.min(1.4, etat.ax + etat.vax * dt));
    const f = Math.exp(-3 * dt); etat.vax *= f; etat.vay *= f;
  }
  if (etat.repousser && pointeur.dedans && !pointeur.glisse) {
    const v = vue();
    morph.pousser(v.R, (pointeur.x - v.cx) / v.echelle, -(pointeur.y - v.cy) / v.echelle, 0.38, 95, dt);
  }
}

function dessiner() {
  const d = etat.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (etat.trainee > 0) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = `rgba(0,0,0,${(1 - etat.trainee).toFixed(3)})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-over";
  } else ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const t = etat.taille[etat.mode];
  rendu.dessiner(ctx, morph, vue(), {
    mode: etat.mode, taille: t, trait: t, couleur: etat.couleur,
    remplir: etat.remplir, sommets: etat.sommets, trajets: etat.trajets,
  });
  // Barre : avancée du cycle (transition puis pause), ou de la transition seule
  const cycle = etat.enchainer ? morph.t / (morph.params.duree + etat.attente) : morph.progression;
  $("etat-barre").style.width = `${Math.min(1, cycle) * 100}%`;
}

function boucle(t) {
  requestAnimationFrame(boucle);
  reserve += Math.min((t - dernier) / 1000, 0.25);
  dernier = t;
  if (reserve < PAS - 0.002) return; // écran plus rapide que 60 Hz : on saute cette image
  let n = 0;
  while (reserve >= PAS - 0.002 && n < 3) { pas(PAS); reserve -= PAS; n++; }
  if (reserve > PAS || reserve < 0) reserve = 0;
  dessiner();
  cumul += n * PAS; images++;
  if (cumul >= 0.5) { $("fps").textContent = `${Math.round(images / cumul)} i/s`; cumul = 0; images = 0; }
}

// ---------- Démarrage ----------
try { await document.fonts.load('italic 900 160px "Barlow Condensed"'); } catch {}
redimensionner();
// Départ : les points sortent d'un petit amas au centre
{
  const r = alea(3);
  for (let i = 0; i < morph.n * 3; i++) morph.p[i] = (r() - 0.5) * 0.08;
}
choisirMode("nuage");
majEnchainer();
requestAnimationFrame(boucle);
