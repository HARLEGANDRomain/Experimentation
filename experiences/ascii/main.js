import * as THREE from "three";
import { dessinerFond } from "../../commun/fond.js";
import { creerPlanche, chargerPolices } from "./atlas.js";
import { creerMateriau } from "./shader.js";
import { creerScene3D } from "./scene3d.js";

const TEINTE = "#6dffb3";
const VERSION_THREE = "0.170.0";
const $ = (id) => document.getElementById(id);
const canvasFond = $("fond"), canvas = $("scene");

const etat = {
  source: "3d", jeu: "classique", taille: 10, couleur: "teinte", cadrage: "contenir",
  contraste: 1.3, lumiere: 0, inverser: false, contours: false, seuil: 0.6, brut: false,
  rotation: 0.5, forme: "noeud",
  L: 1, H: 1, dpr: 1,
};

// ---------- Rendu ----------
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true });
renderer.setClearColor(0x000000, 0);
renderer.autoClear = false;
const materiau = creerMateriau();
const u = materiau.uniforms;
const passe = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), materiau);
passe.frustumCulled = false;
const scenePasse = new THREE.Scene(); scenePasse.add(passe);
const cameraPasse = new THREE.Camera();
{
  const n = parseInt(TEINTE.slice(1), 16);
  u.uTeinte.value.set(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

const scene3d = creerScene3D(renderer, canvas, VERSION_THREE);
scene3d.forme(etat.forme);

// ---------- Planche de caractères ----------
let planche = null, texturePlanche = null;
function majPlanche() {
  planche = creerPlanche(etat.jeu);
  if (texturePlanche) texturePlanche.dispose();
  texturePlanche = new THREE.CanvasTexture(planche.canvas);
  texturePlanche.generateMipmaps = true;
  texturePlanche.minFilter = THREE.LinearMipmapLinearFilter;
  texturePlanche.magFilter = THREE.LinearFilter;
  texturePlanche.anisotropy = 1;
  u.uPlanche.value = texturePlanche;
  u.uGrille.value.set(planche.colonnes, planche.lignes);
  u.uNb.value = planche.nb;
  majCase();
}
function majCase() {
  const w = etat.taille * etat.dpr;
  u.uCase.value.set(w, w * (planche ? planche.ratio : 1.6));
}

// ---------- Sources 2D (image, vidéo, webcam) ----------
const sources = { image: null, video: null, webcam: null }; // { texture, l, h, element }
let fluxWebcam = null;

function texturePour(el) {
  const t = el instanceof HTMLVideoElement ? new THREE.VideoTexture(el) : new THREE.Texture(el);
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

function remplacer(cle, nouvelle) {
  const ancienne = sources[cle];
  if (ancienne) {
    ancienne.texture.dispose();
    if (ancienne.element instanceof HTMLVideoElement && cle === "video") { ancienne.element.pause(); URL.revokeObjectURL(ancienne.element.src); }
  }
  sources[cle] = nouvelle;
}

async function chargerImage(fichier) {
  const url = URL.createObjectURL(fichier);
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); montrerErreur("Cette image n'a pas pu être lue."); return; }
  remplacer("image", { texture: texturePour(img), l: img.naturalWidth, h: img.naturalHeight, element: img });
  $("nom-image").textContent = fichier.name;
  choisirSource("image");
}

async function chargerVideo(fichier) {
  const v = document.createElement("video");
  v.src = URL.createObjectURL(fichier);
  v.loop = true; v.muted = true; v.playsInline = true;
  await new Promise((ok, ko) => { v.onloadedmetadata = ok; v.onerror = ko; }).catch(() => null);
  if (!v.videoWidth) { montrerErreur("Cette vidéo n'est pas lisible par le navigateur."); return; }
  remplacer("video", { texture: texturePour(v), l: v.videoWidth, h: v.videoHeight, element: v });
  $("nom-video").textContent = fichier.name;
  $("lecture").disabled = false;
  v.play().catch(() => {});
  majLecture();
  choisirSource("video");
}

async function activerWebcam() {
  if (fluxWebcam) { arreterWebcam(); return; }
  $("etat-webcam").textContent = "Autorisation demandée…";
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("indisponible");
    fluxWebcam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  } catch (e) {
    fluxWebcam = null;
    $("etat-webcam").textContent = e && e.name === "NotAllowedError"
      ? "Accès refusé. Autorise la caméra pour cette page."
      : "Webcam inaccessible ici. Elle fonctionne en ouvrant le site en local ou en ligne.";
    majInvite();
    return;
  }
  const v = document.createElement("video");
  v.srcObject = fluxWebcam; v.muted = true; v.playsInline = true;
  await v.play().catch(() => {});
  if (!v.videoWidth) await new Promise((ok) => (v.onloadedmetadata = ok));
  remplacer("webcam", { texture: texturePour(v), l: v.videoWidth, h: v.videoHeight, element: v, miroir: true });
  $("etat-webcam").textContent = "";
  $("webcam-texte").textContent = "Couper la webcam";
  majInvite();
}
function arreterWebcam() {
  if (fluxWebcam) for (const p of fluxWebcam.getTracks()) p.stop();
  fluxWebcam = null;
  remplacer("webcam", null);
  $("webcam-texte").textContent = "Activer la webcam";
  majInvite();
}

// Cadrage : passe des coordonnées de l'écran à celles de la source (contenir ou remplir, miroir)
function majCadre() {
  const c = u.uCadre.value;
  if (etat.source === "3d") { c.set(1, 1, 0, 0); return; }
  const s = sources[etat.source];
  if (!s) { c.set(1, 1, 0, 0); return; }
  const ae = etat.L / etat.H, as = s.l / s.h;
  let sx = 1, sy = 1;
  const contenir = etat.cadrage === "contenir";
  if ((ae > as) === contenir) sx = ae / as; else sy = as / ae;
  if (contenir) { sx /= 0.94; sy /= 0.94; } // petite marge autour de l'image
  if (s.miroir) sx = -sx;
  c.set(sx, sy, 0.5 - sx * 0.5, 0.5 - sy * 0.5);
}

// ---------- Choix de la source ----------
function choisirSource(cle) {
  etat.source = cle;
  canvas.dataset.source = cle;
  for (const b of $("sources").children) b.setAttribute("aria-pressed", String(b.dataset.source === cle));
  for (const el of document.querySelectorAll(".source-reglages")) el.hidden = el.dataset.pour !== cle;
  scene3d.activerControles(cle === "3d");
  for (const k of ["video", "webcam"]) {
    const s = sources[k];
    if (s && k === "video") { if (k === cle && !pauseVideo) s.element.play().catch(() => {}); else s.element.pause(); }
  }
  $("cadrages").parentElement.hidden = cle === "3d";
  majCadre();
  majInvite();
}

const ICONES_INVITE = {
  image: '<rect x="3" y="4" width="18" height="16"/><path d="M3 17l5-5 4 4 3-3 6 6"/><circle cx="16" cy="9" r="1.6"/>',
  video: '<rect x="2.5" y="6" width="13" height="12"/><path d="M15.5 10.5l6-3.5v10l-6-3.5z"/>',
  webcam: '<circle cx="12" cy="10" r="7"/><circle cx="12" cy="10" r="2.8"/><path d="M8 21h8M12 17v4"/>',
};
const ICONE_IMPORT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M4 15v5h16v-5"/></svg>';
let erreur = "";
function montrerErreur(t) { erreur = t; majInvite(); setTimeout(() => { if (erreur === t) { erreur = ""; majInvite(); } }, 5000); }

function majInvite() {
  const cle = etat.source;
  const vide = cle !== "3d" && !sources[cle];
  $("invite").hidden = !vide && !erreur;
  if (!vide && !erreur) return;
  $("invite-icone").innerHTML = ICONES_INVITE[cle] || ICONES_INVITE.image;
  const textes = {
    image: ["Glisse une image ici", "JPG, PNG, WebP ou GIF", "Choisir une image"],
    video: ["Glisse une vidéo ici", "MP4 ou WebM, lue en boucle et sans le son", "Choisir une vidéo"],
    webcam: ["Ta webcam en caractères", $("etat-webcam").textContent || "L'image reste dans ton navigateur", "Activer la webcam"],
  }[cle] || ["", "", ""];
  $("invite-texte").textContent = erreur || textes[0];
  $("invite-detail").textContent = erreur ? "" : textes[1];
  $("invite-bouton").hidden = !vide;
  $("invite-bouton").innerHTML = ICONE_IMPORT + `<span>${textes[2]}</span>`;
}
$("invite-bouton").addEventListener("click", () => {
  if (etat.source === "image") $("fichier-image").click();
  else if (etat.source === "video") $("fichier-video").click();
  else if (etat.source === "webcam") activerWebcam();
});

// ---------- Fichiers : boutons et glisser-déposer ----------
async function ouvrirFichiers(liste) {
  const fichiers = [...liste];
  if (!fichiers.length) return;
  erreur = "";
  if (fichiers.some((f) => /\.(glb|gltf)$/i.test(f.name))) {
    choisirSource("3d");
    $("nom-modele").textContent = "Chargement…";
    try {
      const nom = await scene3d.charger(fichiers);
      $("nom-modele").textContent = nom;
      for (const b of $("formes").children) b.setAttribute("aria-pressed", "false");
    } catch (e) {
      console.warn(e);
      $("nom-modele").textContent = "";
      montrerErreur("Ce modèle n'a pas pu être chargé. Un .glb tout-en-un marche le mieux.");
    }
    return;
  }
  const f = fichiers[0];
  if (f.type.startsWith("image/")) chargerImage(f);
  else if (f.type.startsWith("video/")) chargerVideo(f);
  else montrerErreur("Format non pris en charge : image, vidéo, .glb ou .gltf.");
}

$("choisir-modele").addEventListener("click", () => $("fichier-modele").click());
$("choisir-image").addEventListener("click", () => $("fichier-image").click());
$("choisir-video").addEventListener("click", () => $("fichier-video").click());
for (const id of ["fichier-modele", "fichier-image", "fichier-video"]) {
  $(id).addEventListener("change", (e) => { ouvrirFichiers(e.target.files); e.target.value = ""; });
}

let profondeur = 0;
window.addEventListener("dragenter", (e) => { e.preventDefault(); profondeur++; $("depot").classList.add("visible"); });
window.addEventListener("dragleave", () => { if (--profondeur <= 0) { profondeur = 0; $("depot").classList.remove("visible"); } });
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => {
  e.preventDefault(); profondeur = 0; $("depot").classList.remove("visible");
  if (e.dataTransfer?.files?.length) ouvrirFichiers(e.dataTransfer.files);
});

// ---------- Vidéo : lecture et pause ----------
let pauseVideo = false;
function majLecture() {
  $("lecture-texte").textContent = pauseVideo ? "Lecture" : "Pause";
  $("lecture-icone").innerHTML = pauseVideo ? '<path d="M7 4.5l13 7.5-13 7.5z"/>' : '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>';
}
$("lecture").addEventListener("click", () => {
  const s = sources.video; if (!s) return;
  pauseVideo = !pauseVideo;
  if (pauseVideo) s.element.pause(); else s.element.play().catch(() => {});
  majLecture();
});
$("webcam-bouton").addEventListener("click", activerWebcam);

// ---------- Réglages ----------
function segments(id, attr, fn) {
  $(id).addEventListener("click", (e) => {
    const b = e.target.closest(`button[data-${attr}]`);
    if (!b) return;
    for (const x of $(id).children) x.setAttribute("aria-pressed", String(x === b));
    fn(b.dataset[attr]);
  });
}
segments("sources", "source", (v) => choisirSource(v));
segments("jeux", "jeu", (v) => { etat.jeu = v; majPlanche(); });
segments("couleurs", "couleur", (v) => { etat.couleur = v; u.uCouleurs.value = v === "origine" ? 1 : 0; });
segments("cadrages", "cadrage", (v) => { etat.cadrage = v; majCadre(); });
segments("formes", "forme", (v) => { etat.forme = v; scene3d.forme(v); $("nom-modele").textContent = ""; });

const virgule = (x, d = 1) => x.toFixed(d).replace(".", ",").replace(/^-?0,0+$/, "0");
function curseur(id, fn, format) {
  const el = $(id);
  const maj = () => { const v = +el.value; fn(v); $(id + "-val").textContent = format(v); };
  el.addEventListener("input", maj); maj();
}
curseur("taille", (v) => { etat.taille = v; majCase(); }, (v) => `${v} px`);
curseur("contraste", (v) => (u.uContraste.value = v), (v) => virgule(v));
curseur("lumiere", (v) => (u.uLumiere.value = v), (v) => (v > 0 ? "+" : "") + virgule(v, 2));
curseur("seuil", (v) => (u.uSeuil.value = v), (v) => virgule(v, 2));
curseur("rotation", (v) => (etat.rotation = v), (v) => virgule(v));

function interrupteur(id, fn) {
  $(id).addEventListener("click", (e) => {
    const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
    e.currentTarget.setAttribute("aria-pressed", String(on));
    fn(on);
  });
}
interrupteur("contours", (on) => { u.uContours.value = on ? 1 : 0; $("ligne-seuil").hidden = !on; });
interrupteur("inverser", (on) => (u.uInverser.value = on ? 1 : 0));
interrupteur("brut", (on) => (u.uBrut.value = on ? 1 : 0));
$("ligne-seuil").hidden = true;

$("replier").addEventListener("click", (e) => {
  const replie = $("panneau").classList.toggle("replie");
  e.currentTarget.setAttribute("aria-expanded", String(!replie));
});
if (window.innerWidth < 600) $("replier").click();

// ---------- Taille ----------
function redimensionner() {
  etat.dpr = Math.min(window.devicePixelRatio || 1, 2);
  etat.L = window.innerWidth; etat.H = window.innerHeight;
  canvasFond.width = Math.round(etat.L * etat.dpr); canvasFond.height = Math.round(etat.H * etat.dpr);
  dessinerFond(canvasFond, etat.dpr, TEINTE);
  renderer.setPixelRatio(etat.dpr);
  renderer.setSize(etat.L, etat.H, false);
  const v = renderer.getDrawingBufferSize(new THREE.Vector2());
  u.uRes.value.copy(v);
  scene3d.redimensionner(etat.L, etat.H);
  majCase(); majCadre();
}
window.addEventListener("resize", redimensionner);

// ---------- Boucle à 60 Hz, pas fixe de 1/60 s ----------
const PAS = 1 / 60;
let dernier = performance.now(), reserve = 0, cumul = 0, images = 0;

function dessiner() {
  renderer.setRenderTarget(null);
  renderer.clear();
  if (etat.source === "3d") {
    scene3d.rendre();
    u.uSource.value = scene3d.texture; u.uASource.value = 1; u.uLineaire.value = 1;
  } else {
    const s = sources[etat.source];
    u.uSource.value = s ? s.texture : null; u.uASource.value = s ? 1 : 0; u.uLineaire.value = 0;
    if (!s && u.uBrut.value) { renderer.clear(); return; }
  }
  renderer.render(scenePasse, cameraPasse);
}

function boucle(t) {
  requestAnimationFrame(boucle);
  reserve += Math.min((t - dernier) / 1000, 0.25);
  dernier = t;
  if (reserve < PAS - 0.002) return; // écran plus rapide que 60 Hz : on saute cette image
  let n = 0;
  while (reserve >= PAS - 0.002 && n < 3) {
    if (etat.source === "3d") scene3d.pas(PAS, etat.rotation);
    reserve -= PAS; n++;
  }
  if (reserve > PAS || reserve < 0) reserve = 0;
  dessiner();
  cumul += n * PAS; images++;
  if (cumul >= 0.5) { $("fps").textContent = `${Math.round(images / cumul)} i/s`; cumul = 0; images = 0; }
}

// ---------- Démarrage ----------
await chargement.etape("Préparation des caractères", 0.6);
await chargerPolices();
redimensionner();
majPlanche();
choisirSource("3d");
requestAnimationFrame(boucle);
chargement.fini();

window.__ascii = { etat, uniforms: u, ouvrirFichiers, choisirSource };
