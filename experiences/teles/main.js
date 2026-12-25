import * as THREE from "three";
import { creerScene, CENTRE, MAX } from "./scene.js";
import { AMAS } from "./amas.js";
import { creerSon } from "./son.js";

const $ = (id) => document.getElementById(id);
const canvas = $("scene");
const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
const message = $("allumage"), dire = (t) => { message.textContent = t; message.hidden = false; };
// Après un plantage de la carte graphique, Chromium refuse la 3D au site pendant deux minutes environ :
// on réessaie un peu plus longtemps que ça, et on affiche la raison qu'il donne.
async function ouvrirContexte() {
  let raison = ""; canvas.addEventListener("webglcontextcreationerror", (e) => (raison = e.statusMessage || raison));
  for (const attente of [0, 400, 1200, 2500, 5000, 10000, ...Array(6).fill(20000)]) {
    if (attente) { dire(`Le navigateur refuse la 3D pour l'instant. Nouvel essai automatique, pendant deux minutes environ.${raison ? ` Raison donnée : ${raison}` : ""}`); await new Promise((r) => setTimeout(r, attente)); }
    for (const powerPreference of ["high-performance", "default"]) { const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, depth: true, stencil: false, powerPreference }); if (gl) { message.hidden = true; return gl; } }
  }
  dire(`Le navigateur refuse la 3D sur cette page. Ferme complètement le navigateur ou l'application, puis rouvre la page.${raison ? ` Raison donnée : ${raison}` : ""}`);
  return null;
}
const contexte = await ouvrirContexte();
if (!contexte) await new Promise(() => {}); // rien à lancer sans 3D : le message reste affiché
const renderer = new THREE.WebGLRenderer({ canvas, context: contexte, antialias: true });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
await Promise.race([document.fonts.load("26px VT323"), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});

const S = creerScene(renderer), son = creerSon();
const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 60);

// ---------- Caméra : tourner, monter, s'approcher ----------
const vue = { az: 0, el: -0.12, dist: 8.6, azC: 0, elC: -0.12, distC: 8.6, px: 0, py: 0, cadre: 1 };
// On tourne un peu autour de la scène, sans faire le tour : au-delà, les écrans se cacheraient les uns les autres.
// En bout de course le geste résiste, puis la vue revient à la limite quand on lâche.
const AZ_MAX = 0.26, borner = (a) => THREE.MathUtils.clamp(a, -AZ_MAX, AZ_MAX), resister = (a) => { const e = Math.abs(a) - AZ_MAX; return e > 0 ? Math.sign(a) * (AZ_MAX + 0.07 * (1 - Math.exp(-e / 0.25))) : a; };
let azBrut = 0;
const cible = new THREE.Vector3(), D_MIN = 2.6, D_MAX = 13;
function placerCamera(t) {
  const m = calme ? 0 : 1, az = vue.az + vue.px * 0.05 + Math.sin(t * 0.13) * 0.02 * m, el = vue.el + vue.py * 0.03 + Math.sin(t * 0.17 + 2) * 0.008 * m;
  const d = vue.dist * vue.cadre;
  // De loin on vise sous la grappe pour garder l'ombre au sol dans le cadre
  cible.copy(CENTRE); cible.y -= 0.36 * THREE.MathUtils.smoothstep(vue.dist, 4, 8);
  camera.position.set(Math.sin(az) * Math.cos(el) * d, Math.max(0.35, CENTRE.y + Math.sin(el) * d), Math.cos(az) * Math.cos(el) * d);
  camera.lookAt(cible); camera.updateMatrixWorld();
}
const pointeurs = new Map(); let appui = null, pince = 0;
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId); pointeurs.set(e.pointerId, e);
  appui = pointeurs.size === 1 ? { x: e.clientX, y: e.clientY, bouge: false } : null; pince = 0;
});
const ndc = (e) => [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2];
let survol = null;
canvas.addEventListener("pointermove", (e) => {
  const [x, y] = ndc(e), a = pointeurs.get(e.pointerId);
  if (e.pointerType === "mouse") { vue.pxC = x; vue.pyC = y; survol = [x, y]; }
  S.chaines.souris.set(x, y);
  if (!a) return;
  pointeurs.set(e.pointerId, e);
  if (pointeurs.size === 2) {
    const [p, q] = [...pointeurs.values()], d = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY);
    if (pince) vue.distC = THREE.MathUtils.clamp(vue.distC * pince / d, D_MIN, D_MAX); pince = d; return;
  }
  if (appui && !appui.bouge && Math.hypot(e.clientX - appui.x, e.clientY - appui.y) < 5) return;
  if (appui) appui.bouge = true;
  azBrut -= (e.clientX - a.clientX) * 0.0022; vue.azC = resister(azBrut); vue.elC = THREE.MathUtils.clamp(vue.elC + (e.clientY - a.clientY) * 0.003, -0.17, 0.08);
});
for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, (e) => {
  pointeurs.delete(e.pointerId); pince = 0;
  if (!pointeurs.size) azBrut = vue.azC = borner(vue.azC);
  if (n === "pointerup" && appui && !appui.bouge) { const v = S.viser(...ndc(e), camera); if (v) { S.pousser(v, 0.85); S.zapper(v.tele); son.parasite(); } }
  if (!pointeurs.size) appui = null;
});
canvas.addEventListener("wheel", (e) => { e.preventDefault(); vue.distC = THREE.MathUtils.clamp(vue.distC * Math.exp(e.deltaY * 0.0011), D_MIN, D_MAX); }, { passive: false });
addEventListener("keydown", (e) => {
  if (e.target.closest?.("input")) return;
  if (e.key === "ArrowLeft") azBrut = vue.azC = borner(vue.azC - 0.09); else if (e.key === "ArrowRight") azBrut = vue.azC = borner(vue.azC + 0.09);
  else if (e.key === "ArrowUp") vue.distC = Math.max(D_MIN, vue.distC * 0.9); else if (e.key === "ArrowDown") vue.distC = Math.min(D_MAX, vue.distC * 1.1);
});

// ---------- Réglages ----------
const virgule = (x, d = 1) => x.toFixed(d).replace(".", ",");
function curseur(id, fn, format) { const el = $(id), maj = () => { fn(+el.value); $(id + "-val").textContent = format(+el.value); }; el.addEventListener("input", maj); maj(); }
function interrupteur(id, fn) { $(id).addEventListener("click", (e) => { const b = e.currentTarget, on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(on)); fn(on); }); }
const voile = $("voile");
const graines = [...AMAS.keys()]; let rangAmas = 0;
S.nouvelAmas(graines[0]);
// Les câbles sont retracés une fois le curseur relâché ou immobile (calcul d'une fraction de seconde)
let attente = 0, pret = false;
curseur("nombre", (v) => { if (!pret) return void (pret = true); S.cables?.groupe && (S.cables.groupe.visible = false); S.nombre(v); clearTimeout(attente); attente = setTimeout(() => S.cabler(), 260); }, (v) => String(v));
for (const b of document.querySelectorAll("#accroches button")) b.addEventListener("click", () => {
  if (S.P.accroche === b.dataset.accroche) return;
  for (const x of document.querySelectorAll("#accroches button")) x.setAttribute("aria-pressed", String(x === b));
  S.P.accroche = b.dataset.accroche; clearTimeout(attente); attente = setTimeout(() => S.cabler(), 30);
});
// Fond clair ou sombre ; le choix est retenu pour la prochaine visite
const lire = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, retenir = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
function fond(sombre) {
  S.but.nuit = sombre ? 1 : 0; document.documentElement.classList.toggle("sombre", sombre); $("ligne-contre").hidden = !sombre;
  for (const x of document.querySelectorAll("#fonds button")) x.setAttribute("aria-pressed", String((x.dataset.fond === "sombre") === sombre));
}
for (const b of document.querySelectorAll("#fonds button")) b.addEventListener("click", () => { fond(b.dataset.fond === "sombre"); retenir("teles-fond", b.dataset.fond); });
fond(lire("teles-fond") === "sombre"); S.lueurs.nuit.value = S.but.nuit;
curseur("contre", (v) => (S.but.contre = v / 100), (v) => (v ? `${v} %` : "Aucune"));
curseur("vegetation", (v) => S.vegetation.regler(v / 100), (v) => (v ? `${v} %` : "Aucune"));
curseur("balancement", (v) => (S.P.balancement = v), (v) => virgule(v));
curseur("effet", (v) => (S.partages.effet.value = v), (v) => virgule(v));
interrupteur("son", (on) => son.regler(on));
interrupteur("zapping", (on) => (S.P.zapping = on));
interrupteur("etrange", (on) => (S.P.etrange = on));
$("changer").addEventListener("click", () => { S.toutChanger(); son.parasite(); });
$("amas").addEventListener("click", () => { clearTimeout(attente); voile.classList.add("plein"); setTimeout(() => { S.nouvelAmas(graines[(rangAmas = (rangAmas + 1) % graines.length)]); voile.classList.remove("plein"); }, 380); });
$("replier").addEventListener("click", (e) => { const r = $("panneau").classList.toggle("replie"); e.currentTarget.setAttribute("aria-expanded", String(!r)); });

// L'interface s'efface quand on ne touche à rien : il ne reste que les télés
let repos = 0; const reveiller = () => { repos = 0; document.body.classList.remove("seul"); };
for (const n of ["pointermove", "pointerdown", "keydown", "wheel", "focusin"]) addEventListener(n, reveiller, { passive: true });

function redimensionner() {
  const l = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * qualite); renderer.setSize(l, h, false);
  camera.aspect = l / h; vue.cadre = Math.max(1, 1.02 / camera.aspect); camera.updateProjectionMatrix();
}
let qualite = 1;
addEventListener("resize", redimensionner); redimensionner();

// ---------- Boucle à 60 Hz, pas fixe de 1/60 s ----------
const PAS = 1 / 60; let dernier = performance.now(), reserve = 0, cumul = 0, images = 0, temps = 0, lent = 0, aise = 0, patience = 10;
function avancer() {
  temps += PAS; repos += PAS; if (repos > 5 && !pointeurs.size) document.body.classList.add("seul");
  vue.az += (vue.azC - vue.az) * 0.09; vue.el += (vue.elC - vue.el) * 0.09; vue.dist += (vue.distC - vue.dist) * 0.08;
  vue.px += ((vue.pxC || 0) - vue.px) * 0.03; vue.py += ((vue.pyC || 0) - vue.py) * 0.03;
  S.pas(PAS, calme);
}
function boucle(t) {
  requestAnimationFrame(boucle);
  if (window.__teles.pause) return;
  const ecoule = (t - dernier) / 1000; reserve += Math.min(ecoule, 0.25); dernier = t;
  if (reserve < PAS - 0.002) return;
  let n = 0; while (reserve >= PAS - 0.002 && n < 3) { avancer(); reserve -= PAS; n++; }
  if (reserve > PAS || reserve < 0) reserve = 0;
  placerCamera(temps); S.dessiner(camera);
  if (survol) { canvas.style.cursor = appui?.bouge ? "grabbing" : S.viser(...survol, camera) ? "pointer" : "grab"; survol = null; }
  // Un trou (onglet caché, fenêtre recouverte) ne dit rien de la machine
  if (ecoule > 0.6) { cumul = images = lent = aise = 0; return; }
  cumul += ecoule || PAS; images++;
  if (cumul >= 0.5) {
    const ips = images / cumul; $("fps").textContent = `${Math.min(60, Math.round(ips))} i/s`; cumul = 0; images = 0;
    // Machine lente : on baisse la définition plutôt que la fluidité, et on la remonte quand tout redevient fluide.
    // Chaque nouvelle baisse double le délai avant de réessayer, pour ne pas osciller.
    lent = ips < 42 ? lent + 1 : 0; aise = ips > 56 ? aise + 1 : 0;
    if (lent >= 4 && qualite > 0.5) { qualite = Math.max(0.5, qualite * 0.8); lent = 0; patience *= 2; redimensionner(); }
    else if (aise >= patience && qualite < 1) { qualite = Math.min(1, qualite / 0.8); aise = 0; redimensionner(); }
  }
}
window.__teles = { S, vue, camera, renderer, avancer, placerCamera, pause: location.hash === "#pause", image(n = 1) { for (let i = 0; i < n; i++) avancer(); placerCamera(temps); S.dessiner(camera, true); } };
// Allumage : message si c'est long, et la raison si ça échoue
renderer.debug.onShaderError = (gl, prog, vs, fs) => { const l = [gl.getProgramInfoLog(prog), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join(" ").trim().slice(0, 400); console.error("Shader refusé :", l); voile.classList.add("plein"); dire(`La carte graphique a refusé un effet. ${l}`); };
canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); window.__teles.pause = true; voile.classList.add("plein"); dire("La carte graphique s'est interrompue. Recharge la page pour rallumer les télés."); });
const lent0 = setTimeout(() => (message.hidden = false), 1200);
placerCamera(0);
try {
  await S.preparer(camera, (n, total) => { message.textContent = `Allumage des télés, ${n} / ${total}`; });
  clearTimeout(lent0); message.hidden = true; voile.classList.remove("plein"); dernier = performance.now();
  requestAnimationFrame(boucle);
  S.preparerSuite().then(() => (window.__teles.pret = true));
} catch (e) { clearTimeout(lent0); dire(`La scène n'a pas pu démarrer. ${e.message}`); throw e; }
