import { dessinerFond } from "../../commun/fond.js";
import { TYPES, tracer } from "./formes.js";
import { Scene } from "./simulation.js";
import { creerRenduGL } from "./rendu-webgl.js";
import { creerRendu2D } from "./rendu-2d.js";

const TEINTE = "#ffc94a";
const COULEURS = { sombre: "#c8661a", teinte: TEINTE, clair: "#fff3cc" };
const $ = (id) => document.getElementById(id);
const canvasFond = $("fond"), canvas = $("scene"), ctx = canvas.getContext("2d");
let canvasChamp = $("champ");

const scene = new Scene(Date.now() % 100000);
const etat = {
  outil: 0, style: "plein", squelette: false, pause: false, nuances: false, sel: null,
  L: 1, H: 1, dpr: 1,
};

// Rendu : WebGL2 si possible, sinon le même champ calculé sur le processeur
await chargement.etape("Préparation de la matière", 0.4);
let rendu = creerRenduGL(canvasChamp, COULEURS);
let ctxChamp = null;
if (!rendu) {
  const neuf = canvasChamp.cloneNode(); // le canvas a pu être pris par une tentative WebGL
  canvasChamp.replaceWith(neuf); canvasChamp = neuf;
  ctxChamp = canvasChamp.getContext("2d");
  rendu = creerRendu2D(COULEURS);
}

// ---------- Règles ----------
const NOMS = { libre: "Libre", aucune: "Grille", aimant: "Aimant", marche: "Marche", chute: "Chute", vie: "Vie" };
const ASTUCES = {
  libre: "Clique pour poser une forme, glisse-la pour la lancer. Clic sur une forme pour la sélectionner et régler sa taille et sa rotation. Molette sur une forme : taille, Maj + molette : rotation. Double-clic : elle se change en la forme choisie. Rapproche-les pour les voir fusionner.",
  aucune: "La grille sert de repère, les formes restent libres. Choisis une règle pour qu'elle agisse sur elles.",
  aimant: "Chaque forme est tirée vers le centre de sa case, sa rotation vers un quart de tour et sa taille vers un multiple de case. Monte la dérive pour qu'elles sautent de case en case.",
  marche: "À chaque battement, chaque forme avance d'une case. Devant un bord ou une autre forme, elle tourne à droite, sinon à gauche, sinon fait demi-tour. Deux formes voisines fusionnent.",
  chute: "Les formes tombent case par case et glissent en diagonale comme du sable. Une rangée complète se dissout. Clique et glisse pour verser des formes.",
  vie: "Jeu de la vie de Conway : une case naît entourée de 3 formes, survit avec 2 ou 3. La forme qui naît reprend la plus fréquente autour d'elle. Clique et glisse pour peindre des formes.",
};
function majRegle() {
  const r = scene.regle, P = scene.params, discret = scene.discrete;
  $("astuce").textContent = ASTUCES[r];
  $("etat-nom").textContent = NOMS[r];
  for (const el of document.querySelectorAll("[data-grille]")) el.hidden = !P.grille;
  $("ligne-cadence").hidden = !discret;
  $("ligne-pluie").hidden = !(discret && P.regle === "chute");
  $("groupe-mouvement").hidden = discret;
  $("grille").setAttribute("aria-pressed", String(P.grille));
  $("grille-texte").textContent = P.grille ? "Grille affichée" : "Afficher la grille";
  for (const b of document.querySelectorAll("#regles button")) b.setAttribute("aria-pressed", String(b.dataset.v === P.regle));
  dessinerDecor();
}
$("grille").addEventListener("click", () => { scene.changerGrille(!scene.params.grille); majRegle(); });
for (const b of document.querySelectorAll("#regles button")) b.addEventListener("click", () => { scene.changerRegle(b.dataset.v); majRegle(); });
scene.params.regle = "aimant";

// ---------- Outils ----------
function choisirOutil(o) {
  etat.outil = o;
  for (const b of document.querySelectorAll("#outils button")) b.setAttribute("aria-pressed", String(b.dataset.outil === String(o)));
  canvas.classList.toggle("gomme", o === "gomme");
}
for (const b of document.querySelectorAll("#outils button")) b.addEventListener("click", () => {
  const v = b.dataset.outil; choisirOutil(/^\d$/.test(v) ? Number(v) : v);
});
const typeAPoser = () => (typeof etat.outil === "number" ? etat.outil : Math.floor(Math.random() * TYPES.length));

// ---------- Couleurs de la matière ----------
// Chaque nuancier : teinte claire et teinte profonde ; les formes se répartissent entre les deux et se mélangent en fusionnant.
const NUANCIERS = [
  { nom: "Ambre", teinte: "#ffc94a", sombre: "#c8661a" },
  { nom: "Corail", teinte: "#ff8a6b", sombre: "#c22d55" },
  { nom: "Lagon", teinte: "#5fe0ff", sombre: "#2a52c9" },
  { nom: "Lilas", teinte: "#d6a8ff", sombre: "#6b3fd1" },
  { nom: "Menthe", teinte: "#8dffc4", sombre: "#14966b" },
  { nom: "Craie", teinte: "#f3f4f0", sombre: "#7d828c" },
];
const hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const versRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
let couleurCourante = ["#ffc94a", "#c8661a", "Ambre"];
function appliquerCouleurs(teinte, sombre, nom) {
  couleurCourante = [teinte, sombre, nom];
  const t = versRgb(teinte);
  if (!sombre) { // couleur au choix : la teinte profonde est la même couleur, assombrie et un peu plus saturée
    const m = (t[0] + t[1] + t[2]) / 3;
    sombre = hex(...t.map((v) => (v + (v - m) * 0.35) * 0.55));
  }
  const clair = hex(...t.map((v) => v + (255 - v) * 0.7));
  // Sans nuances, toutes les formes ont exactement la couleur choisie
  rendu.couleurs({ teinte, sombre: etat.nuances ? sombre : teinte, clair });
  $("couleur-nom").textContent = nom;
}
{
  const zone = $("nuancier"), perso = zone.querySelector(".perso");
  const boutons = NUANCIERS.map((n, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.title = n.nom; b.setAttribute("aria-label", n.nom); b.setAttribute("aria-pressed", String(i === 0));
    b.style.background = `linear-gradient(135deg, ${n.teinte} 0 45%, ${n.sombre} 100%)`;
    b.addEventListener("click", () => {
      for (const x of boutons) x.setAttribute("aria-pressed", String(x === b));
      perso.classList.remove("actif");
      appliquerCouleurs(n.teinte, n.sombre, n.nom);
    });
    zone.insertBefore(b, perso);
    return b;
  });
  $("couleur-perso").addEventListener("input", (e) => {
    for (const x of boutons) x.setAttribute("aria-pressed", "false");
    perso.classList.add("actif");
    perso.style.background = e.target.value;
    perso.style.color = versRgb(e.target.value).reduce((a, v) => a + v, 0) > 420 ? "#0b0b0e" : "#f3f4f0";
    appliquerCouleurs(e.target.value, null, "Au choix");
  });
}
appliquerCouleurs(...couleurCourante);

// ---------- Réglages ----------
const fr = (v, d = 2) => Number(v).toLocaleString("fr-FR", { maximumFractionDigits: d });
function curseur(id, fn, fmt = (v) => fr(v)) {
  const el = $(id), out = $(id + "-val");
  const maj = () => { const v = Number(el.value); fn(v); if (out) out.textContent = fmt(v); };
  el.addEventListener("input", maj); maj();
}
curseur("fusion", (v) => (scene.params.fusion = v), (v) => fr(v, 0));
curseur("taille", (v) => (scene.params.taille = v), (v) => fr(v, 0));
curseur("derive", (v) => (scene.params.derive = v));
curseur("attraction", (v) => (scene.params.attraction = v));
curseur("cadence", (v) => (scene.params.cadence = v), (v) => `${fr(v, 1)} / s`);
let attenteCase = 0;
curseur("case", (v) => {
  if (v === scene.params.case) return;
  clearTimeout(attenteCase);
  attenteCase = setTimeout(() => { scene.changerCase(v); dessinerDecor(); }, 60);
}, (v) => `${v} px`);

function segments(id, fn) {
  const btns = document.querySelectorAll(`#${id} button`);
  for (const b of btns) b.addEventListener("click", () => {
    for (const x of btns) x.setAttribute("aria-pressed", String(x === b));
    fn(b.dataset.v);
  });
}
segments("styles", (v) => (etat.style = v));
segments("profils", (v) => (scene.params.noyau = Number(v)));

// ---------- Forme sélectionnée ----------
const deg = (r) => Math.round((((r * 180) / Math.PI) % 360 + 360) % 360);
function selectionner(f) {
  etat.sel = f;
  $("groupe-selection").hidden = !f;
  if (!f) return;
  $("sel-taille").value = Math.round(f.libreR); $("sel-taille-val").textContent = Math.round(f.libreR);
  $("sel-rotation").value = deg(f.rot); $("sel-rotation-val").textContent = `${deg(f.rot)}°`;
  for (const el of document.querySelectorAll("#groupe-selection input[type=range]")) el.dispatchEvent(new Event("input"));
}
function tailler(f, v) { f.libreR = v; f.rc = scene.discrete ? scene.rayonCase(v) : v; }
$("sel-taille").addEventListener("input", (e) => {
  const v = Number(e.target.value); $("sel-taille-val").textContent = v;
  if (etat.sel) tailler(etat.sel, v);
});
$("sel-rotation").addEventListener("input", (e) => {
  const v = Number(e.target.value); $("sel-rotation-val").textContent = `${v}°`;
  if (!etat.sel) return;
  const f = etat.sel, cible = (v * Math.PI) / 180;
  // on garde le nombre de tours en cours pour éviter un tour complet en arrière
  f.rot = cible + Math.round((f.rot - cible) / (Math.PI * 2)) * Math.PI * 2; f.rotC = f.rot; f.vr = 0;
});
$("sel-toutes").addEventListener("click", () => { if (etat.sel) for (const f of scene.formes) if (!f.mort) tailler(f, etat.sel.libreR); });
$("sel-supprimer").addEventListener("click", () => { if (etat.sel) scene.retirer(etat.sel); selectionner(null); });

function interrupteur(id, lire, ecrire) {
  $(id).addEventListener("click", (e) => { ecrire(!lire()); e.currentTarget.setAttribute("aria-pressed", String(lire())); });
}
interrupteur("metamorphose", () => scene.params.metamorphose, (v) => (scene.params.metamorphose = v));
interrupteur("squelette", () => etat.squelette, (v) => (etat.squelette = v));
interrupteur("nuances", () => etat.nuances, (v) => { etat.nuances = v; appliquerCouleurs(...couleurCourante); });
interrupteur("pluie", () => scene.params.pluie, (v) => (scene.params.pluie = v));

const ICONE_PAUSE = '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>', ICONE_LECTURE = '<path d="M7 4.5l12 7.5-12 7.5z"/>';
function majPause() {
  $("pause").setAttribute("aria-pressed", String(etat.pause));
  $("pause-icone").innerHTML = etat.pause ? ICONE_LECTURE : ICONE_PAUSE;
  $("pause-texte").textContent = etat.pause ? "Lecture" : "Pause";
}
$("pause").addEventListener("click", () => { etat.pause = !etat.pause; majPause(); });
$("semer").addEventListener("click", () => scene.semer());
$("vider").addEventListener("click", () => { scene.vider(); selectionner(null); });

$("replier").addEventListener("click", (e) => {
  const replie = $("panneau").classList.toggle("replie");
  e.currentTarget.setAttribute("aria-expanded", String(!replie));
});
if (window.innerWidth < 600) $("replier").click();

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type === "text") return;
  if (e.code === "Space") { e.preventDefault(); etat.pause = !etat.pause; majPause(); }
  else if (/^[1-8]$/.test(e.key)) { const k = Number(e.key) - 1; choisirOutil(k < 6 ? k : k === 6 ? "hasard" : "gomme"); }
  else if (e.key === "g" || e.key === "G") { scene.changerGrille(!scene.params.grille); majRegle(); }
  else if (e.key === "Escape") selectionner(null);
  else if ((e.key === "Delete" || e.key === "Backspace") && (pointeur.survol || etat.sel)) { scene.retirer(pointeur.survol || etat.sel); pointeur.survol = null; selectionner(null); }
});

// ---------- Pointeur ----------
const pointeur = { x: -1e4, y: -1e4, dedans: false, bas: false, id: -1, tenue: null, dx: 0, dy: 0, vx: 0, vy: 0, survol: null, peint: false, derniereCase: -1 };

function poser(x, y) {
  const f = scene.ajouter(x, y, typeAPoser());
  if (f && !scene.discrete) f.rot = scene.params.grille && scene.params.regle === "aimant" ? 0 : (Math.random() - 0.5) * 0.6;
  return f;
}
function gommer(x, y) {
  const f = scene.toucher(x, y, 6);
  if (f) scene.retirer(f);
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button > 0) return;
  const x = e.clientX, y = e.clientY;
  Object.assign(pointeur, { x, y, dedans: true, bas: true, id: e.pointerId, vx: 0, vy: 0, peint: false });
  canvas.setPointerCapture(e.pointerId);
  if (etat.outil === "gomme") { gommer(x, y); return; }
  let f = scene.toucher(x, y);
  if (!f) {
    f = poser(x, y);
    selectionner(f);
    // En mode discret, glisser après avoir posé peint des cases ; en libre, la forme posée suit le pointeur
    if (scene.discrete) { pointeur.peint = true; pointeur.derniereCase = caseCle(x, y); return; }
    if (!f) return;
  }
  selectionner(f);
  pointeur.tenue = f; pointeur.dx = f.x - x; pointeur.dy = f.y - y;
  scene.prendre(f);
  canvas.classList.add("glisse");
});
canvas.addEventListener("pointermove", (e) => {
  const x = e.clientX, y = e.clientY;
  if (pointeur.bas && e.pointerId === pointeur.id) {
    pointeur.vx = pointeur.vx * 0.5 + (x - pointeur.x) * 60 * 0.5;
    pointeur.vy = pointeur.vy * 0.5 + (y - pointeur.y) * 60 * 0.5;
  }
  pointeur.x = x; pointeur.y = y; pointeur.dedans = true;
  if (!pointeur.bas || e.pointerId !== pointeur.id) return;
  if (etat.outil === "gomme") gommer(x, y);
  else if (pointeur.peint) {
    const k = caseCle(x, y);
    if (k !== pointeur.derniereCase) { pointeur.derniereCase = k; poser(x, y); }
  }
});
function caseCle(x, y) { const [i, j] = scene.caseDe(x, y); return i + j * scene.cols; }
function relacher(e) {
  if (e.pointerId !== pointeur.id) return;
  if (e.pointerType !== "mouse") pointeur.dedans = false;
  pointeur.bas = false; pointeur.peint = false;
  if (pointeur.tenue) { scene.lacher(pointeur.tenue, pointeur.vx, pointeur.vy); pointeur.tenue = null; }
  canvas.classList.remove("glisse");
}
canvas.addEventListener("pointerup", relacher);
canvas.addEventListener("pointercancel", relacher);
canvas.addEventListener("pointerleave", () => { if (!pointeur.bas) pointeur.dedans = false; });
canvas.addEventListener("dblclick", (e) => {
  const f = scene.toucher(e.clientX, e.clientY);
  if (!f || etat.outil === "gomme") return;
  const t = typeof etat.outil === "number" && etat.outil !== f.a ? etat.outil : (f.a + 1) % TYPES.length;
  scene.metamorphoser(f, t);
});
canvas.addEventListener("wheel", (e) => {
  const f = scene.toucher(e.clientX, e.clientY, 10);
  if (!f) return;
  e.preventDefault();
  if (etat.sel !== f) selectionner(f);
  if (e.shiftKey) { f.vr = 0; f.rot += Math.sign(e.deltaY || e.deltaX) * 0.12; f.rotC = f.rot; }
  else tailler(f, Math.max(8, Math.min(200, f.libreR * Math.exp(-e.deltaY * 0.0015))));
  selectionner(f);
}, { passive: false });

// ---------- Décor : fond commun + grille ----------
function dessinerDecor() {
  dessinerFond(canvasFond, etat.dpr, TEINTE);
  if (!scene.params.grille) return;
  const g = canvasFond.getContext("2d"), c = scene.params.case;
  g.setTransform(etat.dpr, 0, 0, etat.dpr, 0, 0);
  g.strokeStyle = "rgba(255, 201, 74, 0.13)"; g.lineWidth = 1;
  g.beginPath();
  for (let i = 0; i <= scene.cols; i++) { const x = Math.round(scene.ox + i * c) + 0.5; g.moveTo(x, scene.oy); g.lineTo(x, scene.oy + scene.rows * c); }
  for (let j = 0; j <= scene.rows; j++) { const y = Math.round(scene.oy + j * c) + 0.5; g.moveTo(scene.ox, y); g.lineTo(scene.ox + scene.cols * c, y); }
  g.stroke();
  g.fillStyle = "rgba(255, 201, 74, 0.22)";
  for (let j = 0; j < scene.rows; j++) for (let i = 0; i < scene.cols; i++) g.fillRect(scene.centreX(i) - 1, scene.centreY(j) - 1, 2, 2);
}

function redimensionner() {
  etat.dpr = Math.min(window.devicePixelRatio || 1, 2);
  etat.L = window.innerWidth; etat.H = window.innerHeight;
  for (const c of [canvasFond, canvas, canvasChamp]) { c.width = Math.round(etat.L * etat.dpr); c.height = Math.round(etat.H * etat.dpr); }
  scene.redimensionner(etat.L, etat.H);
  dessinerDecor();
}
window.addEventListener("resize", redimensionner);

// ---------- Boucle à 60 Hz, pas fixe de 1/60 s ----------
const PAS = 1 / 60;
let dernier = performance.now(), reserve = 0, cumul = 0, images = 0;

function pas(dt) {
  if (pointeur.tenue) {
    const f = pointeur.tenue;
    f.x = pointeur.x + pointeur.dx; f.y = pointeur.y + pointeur.dy;
  }
  if (!etat.pause) scene.pas(dt);
  else if (pointeur.tenue || scene.formes.some((f) => f.e !== f.ec)) {
    // En pause, les formes posées ou effacées apparaissent quand même
    for (const f of scene.formes) { f.e += (f.ec - f.e) * 0.2; f.r += (f.rc - f.r) * 0.2; }
    scene.formes = scene.formes.filter((f) => !(f.mort && f.e < 0.02));
  }
  if (etat.sel && (etat.sel.mort || !scene.formes.includes(etat.sel))) selectionner(null);
  pointeur.survol = pointeur.dedans && !pointeur.bas && etat.outil !== "gomme" ? scene.toucher(pointeur.x, pointeur.y) : null;
}

function dessinerSurcouche() {
  const d = etat.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.lineJoin = "round";
  // Squelette : chaque forme seule, en pointillés
  if (etat.squelette) {
    ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.strokeStyle = etat.style === "plein" ? "rgba(20, 16, 10, 0.75)" : "rgba(255, 243, 204, 0.45)";
    for (const f of scene.formes) { if (f.mort) continue; tracer(ctx, f.m > 0.5 ? f.b : f.a, f.x, f.y, f.r * f.e, f.rot); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  // Forme sélectionnée
  if (etat.sel) {
    const f = etat.sel;
    ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(255, 201, 74, 0.95)";
    tracer(ctx, f.m > 0.5 ? f.b : f.a, f.x, f.y, f.r * f.e + 6, f.rot); ctx.stroke();
  }
  // Forme survolée
  const s = pointeur.survol || pointeur.tenue;
  if (s) {
    ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(255, 255, 255, 0.7)"; ctx.setLineDash([5, 4]);
    tracer(ctx, s.m > 0.5 ? s.b : s.a, s.x, s.y, s.r * s.e + 3, s.rot); ctx.stroke();
    ctx.setLineDash([]);
  }
  canvas.classList.toggle("survol", !!pointeur.survol);
  if (!pointeur.dedans) return;
  // Case visée en mode grille
  const g = scene.params.grille;
  if (g && (scene.discrete || pointeur.tenue)) {
    const [i, j] = scene.caseDe(pointeur.x + (pointeur.tenue ? pointeur.dx : 0), pointeur.y + (pointeur.tenue ? pointeur.dy : 0));
    const c = scene.params.case;
    ctx.strokeStyle = etat.outil === "gomme" ? "rgba(255,255,255,.5)" : "rgba(255, 201, 74, 0.8)"; ctx.lineWidth = 1.5;
    ctx.strokeRect(scene.ox + i * c + 2.5, scene.oy + j * c + 2.5, c - 5, c - 5);
  }
  // Fantôme de la forme à poser
  if (!pointeur.survol && !pointeur.tenue && !pointeur.bas && typeof etat.outil === "number") {
    let x = pointeur.x, y = pointeur.y, r = scene.params.taille;
    if (scene.discrete) { const [i, j] = scene.caseDe(x, y); x = scene.centreX(i); y = scene.centreY(j); r = scene.rayonCase(); }
    ctx.strokeStyle = "rgba(255, 201, 74, 0.55)"; ctx.lineWidth = 1.2; ctx.setLineDash([3, 4]);
    tracer(ctx, etat.outil, x, y, r, 0); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (etat.outil === "gomme") {
    ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(pointeur.x, pointeur.y, 8, 0, Math.PI * 2); ctx.stroke();
  }
}

function dessiner() {
  const opts = { fusion: scene.params.fusion, noyau: scene.params.noyau, style: etat.style, temps: scene.t, pas: 2 };
  if (rendu.gl) rendu.dessiner(scene.formes, etat.L, etat.H, etat.dpr, opts);
  else {
    ctxChamp.setTransform(1, 0, 0, 1, 0, 0);
    ctxChamp.clearRect(0, 0, canvasChamp.width, canvasChamp.height);
    rendu.dessiner(ctxChamp, scene.formes, etat.L, etat.H, etat.dpr, opts);
  }
  dessinerSurcouche();
  // État : nombre de formes, génération, avancée du battement
  const n = scene.formes.filter((f) => !f.mort).length;
  const det = `${n} forme${n > 1 ? "s" : ""}` + (scene.discrete ? ` · ${scene.params.regle === "vie" ? "génération" : "battement"} ${scene.generation}` : "");
  if ($("etat-detail").textContent !== det) $("etat-detail").textContent = det;
  const barre = scene.discrete ? scene.battement * scene.params.cadence : Math.min(1, n / 40);
  $("etat-barre").style.width = `${Math.min(1, barre) * 100}%`;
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
redimensionner();
majRegle();
majPause();
// Une petite composition de départ, groupée au centre de la zone visible
{
  const large = etat.L > 900 && !$("panneau").classList.contains("replie");
  const cx = (large ? etat.L - 352 : etat.L) / 2, cy = etat.H / 2;
  const u = Math.min(etat.L, etat.H) / 800;
  const depart = [[0, -150, -30, 62], [1, 20, -70, 48], [2, 150, 10, 54], [3, -40, 90, 50], [5, 110, 120, 44], [4, -190, 80, 46], [0, 230, -110, 34]];
  for (const [t, x, y, r] of depart) {
    const f = scene.ajouter(cx + x * u * 1.3, cy + y * u * 1.3, t, r * Math.max(0.7, u));
    if (f) f.rot = (Math.random() - 0.5) * 0.8;
  }
}
requestAnimationFrame(boucle);
chargement.fini();
