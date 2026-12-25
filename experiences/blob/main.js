import { dessinerFond } from "../../commun/fond.js";
import { creerPhysarum, PARAMS_DEFAUT } from "./physarum.js";
import { Objets } from "./objets.js";
import { SITUATIONS } from "./situations.js";

const TEINTE = "#f7e641";
const $ = (id) => document.getElementById(id);
const canvasFond = $("fond"), canvasObjets = $("objets"), canvasBlob = $("blob"), canvas = $("scene"), ctx = canvas.getContext("2d");

const P = { ...PARAMS_DEFAUT, portee: 420 };
const etat = { outil: "blob", pinceau: 14, pause: false, mode: "veines", eclat: 1, acceleration: 2, odeur: false, finesse: null, L: 1, H: 1, dpr: 1, k: 1, situation: "spore", graine: 1 };

await chargement.etape("Préparation du blob", 0.4);
const sim = creerPhysarum(canvasBlob);
const objets = new Objets(canvasObjets);
if (!sim) $("erreur").hidden = false;

// ---------- Astuces ----------
const ASTUCES = {
  blob: "Clique pour semer une spore : le blob s'étend en nappe, laisse derrière lui un réseau de veines et du mucus qu'il évite ensuite, et retire ce qui ne mène à rien. Glisse pour en semer plusieurs.",
  mur: "Dessine des murs au pinceau : le blob les contourne. Change la taille du pinceau juste au-dessus.",
  rect: "Glisse pour poser un bloc rectangulaire.",
  cercle: "Glisse depuis le centre pour poser un mur rond.",
  avoine: "Pose des flocons d'avoine : leur odeur contourne les murs et attire le blob, qui relie les tas par les chemins les plus courts.",
  sel: "Répands du sel : le blob s'en écarte.",
  couper: "Passe sur le blob pour le couper : les parcelles coupées rejoignent le reste de la masse.",
  gomme: "Efface les murs, l'avoine et le sel. Ctrl + Z annule le dernier geste.",
};

// ---------- Outils ----------
const OUTILS = ["blob", "mur", "rect", "cercle", "avoine", "sel", "couper", "gomme"];
function choisirOutil(o) {
  etat.outil = o;
  for (const b of document.querySelectorAll("#outils button")) b.setAttribute("aria-pressed", String(b.dataset.outil === o));
  $("astuce").textContent = ASTUCES[o];
}
for (const b of document.querySelectorAll("#outils button")) b.addEventListener("click", () => choisirOutil(b.dataset.outil));

// ---------- Réglages ----------
const fr = (v, d = 2) => Number(v).toLocaleString("fr-FR", { maximumFractionDigits: d });
function curseur(id, fn, fmt = (v) => fr(v)) {
  const el = $(id), out = $(id + "-val");
  const maj = () => { const v = Number(el.value); fn(v); if (out) out.textContent = fmt(v); };
  el.addEventListener("input", maj); maj();
  return (v) => { el.value = v; maj(); el.dispatchEvent(new Event("input")); };
}
const reglages = {};
reglages.pinceau = curseur("pinceau", (v) => (etat.pinceau = v), (v) => `${v} px`);
reglages.croissance = curseur("croissance", (v) => (P.croissance = v));
reglages.population = curseur("population", (v) => (P.population = v), (v) => `${fr(v / 1000, 0)} k`);
reglages.retraction = curseur("retraction", (v) => (P.retraction = v));
reglages.memoire = curseur("memoire", (v) => (P.memoire = v), (v) => `${v} s`);
reglages.front = curseur("front", (v) => (P.front = v));
reglages.densite = curseur("densite", (v) => (P.densite = v));
reglages.angleCapteurs = curseur("angleCapteurs", (v) => (P.angleCapteurs = v), (v) => `${v}°`);
reglages.distanceCapteurs = curseur("distanceCapteurs", (v) => (P.distanceCapteurs = v), (v) => `${fr(v, 1)} px`);
reglages.virage = curseur("virage", (v) => (P.virage = v), (v) => `${v}°`);
reglages.vitesse = curseur("vitesse", (v) => (P.vitesse = v));
reglages.saturation = curseur("saturation", (v) => (P.saturation = v));
reglages.evaporation = curseur("evaporation", (v) => (P.evaporation = v));
reglages.attirance = curseur("attirance", (v) => (P.attirance = v), (v) => fr(v, 1));
let attentePortee = 0;
reglages.portee = curseur("portee", (v) => { P.portee = v; clearTimeout(attentePortee); attentePortee = setTimeout(() => (objets.sale.odeur = true), 80); }, (v) => `${v} px`);
reglages.sel = curseur("sel", (v) => (P.sel = v), (v) => fr(v, 1));
curseur("eclat", (v) => (etat.eclat = v));
reglages.acceleration = curseur("acceleration", (v) => (etat.acceleration = v), (v) => `× ${v}`);

function segments(id, fn) {
  const btns = document.querySelectorAll(`#${id} button`);
  const choisir = (v) => { for (const x of btns) x.setAttribute("aria-pressed", String(x.dataset.v === v)); fn(v); };
  for (const b of btns) b.addEventListener("click", () => choisir(b.dataset.v));
  return choisir;
}
segments("modes", (v) => (etat.mode = v));

// Tempéraments : jeux de réglages des capteurs
const TEMPERAMENTS = {
  eventail: { angleCapteurs: 22, distanceCapteurs: 22, virage: 18, vitesse: 1.5, evaporation: 0.1 },
  equilibre: { angleCapteurs: 30, distanceCapteurs: 10, virage: 32, vitesse: 1.1, evaporation: 0.12 },
  dentelle: { angleCapteurs: 50, distanceCapteurs: 5, virage: 45, vitesse: 0.8, evaporation: 0.07 },
};
const choisirTemperament = segments("temperaments", (v) => { for (const [cle, val] of Object.entries(TEMPERAMENTS[v])) reglages[cle](val); });
for (const id of Object.keys(TEMPERAMENTS.equilibre)) $(id).addEventListener("input", (e) => {
  if (!e.isTrusted) return; // un tempérament qui règle les curseurs ne se désélectionne pas lui-même
  for (const b of document.querySelectorAll("#temperaments button")) b.setAttribute("aria-pressed", "false");
});

const choisirFinesse = segments("finesses", (v) => { etat.finesse = v; redimensionner(); });

// ---------- Couleurs ----------
const NUANCIERS = [
  { nom: "Soufre", teinte: "#f7e641" },
  { nom: "Abricot", teinte: "#ffa94d" },
  { nom: "Lichen", teinte: "#b5f06a" },
  { nom: "Lagon", teinte: "#5fe0ff" },
  { nom: "Lilas", teinte: "#d6a8ff" },
  { nom: "Craie", teinte: "#f3f4f0" },
];
const hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const versRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
// La couleur choisie est exacte au cœur des veines ; les bords minces sont une version plus profonde, les crêtes plus claires.
function appliquerCouleur(teinte, nom) {
  const t = versRgb(teinte), m = (t[0] + t[1] + t[2]) / 3;
  const sombre = hex(...t.map((v) => (v + (v - m) * 0.3) * 0.62));
  const clair = hex(...t.map((v) => v + (255 - v) * 0.75));
  if (sim) sim.couleurs({ teinte, sombre, clair });
  $("couleur-nom").textContent = nom;
}
{
  const zone = $("nuancier"), perso = zone.querySelector(".perso");
  const boutons = NUANCIERS.map((n, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.title = n.nom; b.setAttribute("aria-label", n.nom); b.setAttribute("aria-pressed", String(i === 0));
    b.style.background = n.teinte;
    b.addEventListener("click", () => {
      for (const x of boutons) x.setAttribute("aria-pressed", String(x === b));
      perso.classList.remove("actif");
      appliquerCouleur(n.teinte, n.nom);
    });
    zone.insertBefore(b, perso);
    return b;
  });
  $("couleur-perso").addEventListener("input", (e) => {
    for (const x of boutons) x.setAttribute("aria-pressed", "false");
    perso.classList.add("actif");
    perso.style.background = e.target.value;
    perso.style.color = versRgb(e.target.value).reduce((a, v) => a + v, 0) > 420 ? "#0b0b0e" : "#f3f4f0";
    appliquerCouleur(e.target.value, "Au choix");
  });
}
appliquerCouleur(TEINTE, "Soufre");

// ---------- Actions ----------
const ICONE_PAUSE = '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>', ICONE_LECTURE = '<path d="M7 4.5l12 7.5-12 7.5z"/>';
function majPause() {
  $("pause").setAttribute("aria-pressed", String(etat.pause));
  $("pause-icone").innerHTML = etat.pause ? ICONE_LECTURE : ICONE_PAUSE;
  $("pause-texte").textContent = etat.pause ? "Lecture" : "Pause";
}
$("pause").addEventListener("click", () => { etat.pause = !etat.pause; majPause(); });
$("annuler").addEventListener("click", () => objets.annuler());
$("vider").addEventListener("click", () => { objets.vider(); sim?.vider(); });
$("odeur").addEventListener("click", (e) => { etat.odeur = !etat.odeur; e.currentTarget.setAttribute("aria-pressed", String(etat.odeur)); });

// Zone visible, sans le panneau quand il est ouvert sur grand écran
function zoneVisible() {
  const large = etat.L > 900 && !$("panneau").classList.contains("replie");
  return { x: 0, y: 0, w: large ? etat.L - 352 : etat.L, h: etat.H };
}
function chargerSituation(nom) {
  etat.situation = nom; etat.graine = (etat.graine * 48271) % 2147483647;
  objets.vider(); sim?.vider();
  // Chaque situation a ses réglages de départ (le reste ne bouge pas)
  const DEPART = { retraction: 0.3, portee: 420, acceleration: 2, population: populationAuto() };
  const res = { ...DEPART, ...SITUATIONS[nom](objets, sim || { semer() {} }, zoneVisible(), etat.graine) };
  for (const [cle, v] of Object.entries(res)) if (reglages[cle]) reglages[cle](v);
}
for (const b of document.querySelectorAll("#situations button")) b.addEventListener("click", () => chargerSituation(b.dataset.v));

$("replier").addEventListener("click", (e) => {
  const replie = $("panneau").classList.toggle("replie");
  e.currentTarget.setAttribute("aria-expanded", String(!replie));
});
if (window.innerWidth < 600) $("replier").click();

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type === "text") return;
  if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) { e.preventDefault(); objets.annuler(); }
  else if (e.code === "Space") { e.preventDefault(); etat.pause = !etat.pause; majPause(); }
  else if (/^[1-8]$/.test(e.key) && !e.ctrlKey && !e.metaKey) choisirOutil(OUTILS[Number(e.key) - 1]);
});

// ---------- Pointeur ----------
const pointeur = { x: -1e4, y: -1e4, dedans: false, bas: false, id: -1, op: null, x0: 0, y0: 0, dernier: [0, 0] };

canvas.addEventListener("pointerdown", (e) => {
  if (e.button > 0) return;
  const x = e.clientX, y = e.clientY, r = etat.pinceau;
  Object.assign(pointeur, { x, y, x0: x, y0: y, dedans: true, bas: true, id: e.pointerId, dernier: [x, y] });
  canvas.setPointerCapture(e.pointerId);
  const o = etat.outil;
  if (o === "blob") sim?.semer(x, y, 2000, Math.max(8, r));
  else if (o === "mur" || o === "sel" || o === "gomme") pointeur.op = objets.commencer({ k: o, forme: "trait", r, pts: [x, y] });
  else if (o === "avoine") semerAvoine(x, y, true);
});
function semerAvoine(x, y, premier) {
  // Un flocon au clic, puis une pincée le long du geste (plus dense avec un gros pinceau)
  const n = premier ? 1 : Math.max(1, Math.round(etat.pinceau / 14));
  for (let k = 0; k < n; k++) {
    const a = Math.random() * Math.PI * 2, d = premier ? 0 : Math.random() * etat.pinceau;
    objets.ajouterFlocon(x + Math.cos(a) * d, y + Math.sin(a) * d, 5 + Math.random() * 2.5);
  }
}
canvas.addEventListener("pointermove", (e) => {
  const x = e.clientX, y = e.clientY;
  pointeur.x = x; pointeur.y = y; pointeur.dedans = true;
  if (!pointeur.bas || e.pointerId !== pointeur.id) return;
  const o = etat.outil, [lx, ly] = pointeur.dernier, ecart = Math.hypot(x - lx, y - ly);
  if (pointeur.op) objets.prolonger(pointeur.op, x, y);
  else if (o === "blob" && ecart > 40) { sim?.semer(x, y, 1200, Math.max(8, etat.pinceau)); pointeur.dernier = [x, y]; }
  else if (o === "avoine" && ecart > Math.max(14, etat.pinceau)) { semerAvoine(x, y, false); pointeur.dernier = [x, y]; }
});
function relacher(e) {
  if (e.pointerId !== pointeur.id) return;
  if (e.pointerType !== "mouse") pointeur.dedans = false;
  const o = etat.outil, x = e.clientX, y = e.clientY;
  if (pointeur.bas && o === "rect" && Math.hypot(x - pointeur.x0, y - pointeur.y0) > 4) objets.commencer({ k: "mur", forme: "rect", x0: pointeur.x0, y0: pointeur.y0, x1: x, y1: y });
  if (pointeur.bas && o === "cercle") { const r = Math.hypot(x - pointeur.x0, y - pointeur.y0); if (r > 3) objets.commencer({ k: "mur", forme: "cercle", x: pointeur.x0, y: pointeur.y0, r }); }
  pointeur.bas = false; pointeur.op = null;
}
canvas.addEventListener("pointerup", relacher);
canvas.addEventListener("pointercancel", relacher);
canvas.addEventListener("pointerleave", () => { if (!pointeur.bas) pointeur.dedans = false; });
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  reglages.pinceau(Math.max(3, Math.min(80, Math.round(etat.pinceau * Math.exp(-e.deltaY * 0.0012)))));
}, { passive: false });

// Taille maximale adaptée à la surface (environ un agent pour 7 points de calcul)
function populationAuto(f = 1) { return Math.max(60000, Math.min(1000000, Math.round((etat.L * etat.H * etat.k * etat.k * f) / 7 / 10000) * 10000)); }

// ---------- Taille ----------
function redimensionner() {
  etat.dpr = Math.min(window.devicePixelRatio || 1, 2);
  etat.L = window.innerWidth; etat.H = window.innerHeight;
  if (!etat.finesse) {
    // Par défaut : calcul à la résolution de l'écran si ça reste raisonnable (≈ 3,2 millions de points)
    etat.finesse = etat.L * etat.H * etat.dpr * etat.dpr <= 3.2e6 ? "ecran" : "1";
    for (const b of document.querySelectorAll("#finesses button")) b.setAttribute("aria-pressed", String(b.dataset.v === etat.finesse));
  }
  etat.k = etat.finesse === "ecran" ? etat.dpr : 1;
  for (const c of [canvasFond, canvas, canvasBlob]) { c.width = Math.round(etat.L * etat.dpr); c.height = Math.round(etat.H * etat.dpr); }
  dessinerFond(canvasFond, etat.dpr, TEINTE);
  sim?.redimensionner(etat.L, etat.H, etat.k);
  objets.redimensionner(etat.L, etat.H, etat.dpr, etat.k);
}
let attenteTaille = 0;
window.addEventListener("resize", () => { clearTimeout(attenteTaille); attenteTaille = setTimeout(redimensionner, 120); });

// ---------- Boucle à 60 Hz, pas fixe de 1/60 s ----------
const PAS = 1 / 60;
let dernier = performance.now(), reserve = 0, cumul = 0, images = 0;

function pas() {
  if (!sim || etat.pause) return;
  const coupe = pointeur.bas && etat.outil === "couper" ? { x: pointeur.x, y: pointeur.y, r: etat.pinceau } : null;
  // L'accélération enchaîne plusieurs pas de simulation identiques par pas d'affichage
  for (let i = 0; i < etat.acceleration; i++) sim.pas(P, PAS, coupe);
}

function synchroniser() {
  if (objets.sale.vue) objets.composer();
  if (!sim) return;
  if (objets.sale.milieu) { sim.majMilieu(objets.milieu); objets.sale.milieu = false; }
  // L'odeur (Dijkstra) n'est recalculée qu'une fois le geste fini
  if (objets.sale.odeur && !pointeur.bas) { const o = objets.odeur(P.portee); sim.majOdeur(o.donnees, o.w, o.h); }
}

function dessinerSurcouche() {
  const d = etat.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!pointeur.dedans) return;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const o = etat.outil, x = pointeur.x, y = pointeur.y, r = etat.pinceau;
  ctx.lineWidth = 1.2;
  if (pointeur.bas && o === "rect") {
    ctx.strokeStyle = "rgba(247, 230, 65, .85)"; ctx.setLineDash([5, 4]);
    ctx.strokeRect(Math.min(pointeur.x0, x), Math.min(pointeur.y0, y), Math.abs(x - pointeur.x0), Math.abs(y - pointeur.y0));
    ctx.setLineDash([]); return;
  }
  if (pointeur.bas && o === "cercle") {
    ctx.strokeStyle = "rgba(247, 230, 65, .85)"; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.arc(pointeur.x0, pointeur.y0, Math.hypot(x - pointeur.x0, y - pointeur.y0), 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]); return;
  }
  if (o === "rect" || o === "cercle") {
    ctx.strokeStyle = "rgba(255,255,255,.7)";
    ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y); ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7); ctx.stroke();
    return;
  }
  // Pinceau : cercle de la taille de l'outil
  ctx.strokeStyle = o === "gomme" || o === "couper" ? "rgba(255,255,255,.75)" : "rgba(247, 230, 65, .8)";
  if (o === "couper") ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.arc(x, y, o === "avoine" ? Math.max(6, r) : r, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
}

function dessiner() {
  synchroniser();
  if (sim) sim.dessiner(P, { mode: etat.mode, eclat: etat.eclat, odeur: etat.odeur });
  dessinerSurcouche();
  canvas.classList.toggle("cache", pointeur.dedans && etat.outil !== "rect" && etat.outil !== "cercle");
  const n = sim ? sim.actif : 0, f = objets.flocons.length;
  const det = `${fr(n, 0)} parcelles · ${f} flocon${f > 1 ? "s" : ""}`;
  if ($("etat-detail").textContent !== det) $("etat-detail").textContent = det;
  $("etat-barre").style.width = `${Math.min(1, n / P.population) * 100}%`;
}

function boucle(t) {
  requestAnimationFrame(boucle);
  reserve += Math.min((t - dernier) / 1000, 0.25);
  dernier = t;
  if (reserve < PAS - 0.002) return; // écran plus rapide que 60 Hz : on saute cette image
  let n = 0;
  while (reserve >= PAS - 0.002 && n < 3) { pas(); reserve -= PAS; n++; }
  if (reserve > PAS || reserve < 0) reserve = 0;
  dessiner();
  cumul += n * PAS; images++;
  if (cumul >= 0.5) { $("fps").textContent = `${Math.round(images / cumul)} i/s`; cumul = 0; images = 0; }
}

// ---------- Démarrage ----------
redimensionner();
majPause();
choisirOutil("blob");
chargerSituation("spore");
requestAnimationFrame(boucle);
chargement.fini();
