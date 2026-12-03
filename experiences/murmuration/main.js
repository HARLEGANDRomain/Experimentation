import { Murmuration } from "./simulation.js";
import { CIELS, dessinerCiel } from "./ciel.js";
import { creerRenduWebGL } from "./rendu-webgl.js";
import { MAX_OISEAUX } from "./simulation.js";

const canvasCiel = document.getElementById("ciel");
const canvas = document.getElementById("nuee");
// WebGL si possible, sinon Canvas 2D (plus lent au-delà de quelques milliers d'oiseaux)
let renduGL = null;
try { renduGL = creerRenduWebGL(canvas, MAX_OISEAUX); } catch (e) { console.warn(e); }
const ctx = renduGL ? null : canvas.getContext("2d");
const $ = (id) => document.getElementById(id);

const etat = {
  ciel: "braise",
  vitesse: 1,
  pause: false,
  dpr: 1, L: 0, H: 0,
};

const sim = new Murmuration(4000);

// ---------- Caméra ----------
// Projection perspective simple : la caméra regarde le dortoir depuis z = -D.
function camera() {
  const R = sim.R;
  const D = R * 3.2;
  const f = Math.min((0.5 * etat.L * D) / (1.9 * R) * (etat.L < etat.H ? 1.7 : 1), (0.38 * etat.H * D) / (0.9 * R));
  // La caméra suit en partie le centre de la nuée pour qu'elle reste à l'écran
  return { D, f, ox: etat.L / 2 - cam.x * (f / D), oy: etat.H * 0.44 + cam.y * (f / D) };
}

const cam = { x: 0, y: 0 };
function suivreNuee(dt) {
  const { n, px, py } = sim;
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += px[i]; my += py[i]; }
  mx /= n; my /= n;
  const a = Math.min(1, dt * 1.2);
  cam.x += (mx * 0.7 - cam.x) * a;
  cam.y += (my * 0.6 - cam.y) * a;
}

function ecranVersMonde(sx, sy) {
  const { D, f, ox, oy } = camera();
  const z = sim.centre()[2];
  const s = f / (z + D);
  return [(sx - ox) / s, -(sy - oy) / s, z];
}

// ---------- Taille ----------
function redimensionner() {
  etat.dpr = Math.min(window.devicePixelRatio || 1, 2);
  etat.L = window.innerWidth; etat.H = window.innerHeight;
  for (const c of [canvas, canvasCiel]) {
    c.width = Math.round(etat.L * etat.dpr);
    c.height = Math.round(etat.H * etat.dpr);
  }
  dessinerCiel(canvasCiel, CIELS[etat.ciel], etat.dpr);
}
window.addEventListener("resize", redimensionner);
redimensionner();

// ---------- Rendu ----------
// Les oiseaux sont regroupés en quelques couches de profondeur : un seul tracé
// par couche, ce qui garde le dessin rapide même à 10 000 oiseaux.
const COUCHES = 4;
function dessiner() {
  if (renduGL) {
    renduGL(sim, { ...etat, ...camera() }, CIELS[etat.ciel], performance.now() / 1000);
    return;
  }
  const { dpr, L, H } = etat;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const { D, f, ox, oy } = camera();
  const theme = CIELS[etat.ciel];
  const { n, px, py, pz, vx, vy, vz } = sim;
  const R = sim.R;
  const zMin = -R * 1.4, zMax = R * 1.4, plage = zMax - zMin;
  const echelleRef = f / D; // taille apparente au centre

  ctx.lineCap = "round";
  for (let c = 0; c < COUCHES; c++) {
    // couche 0 = la plus lointaine
    const zc = zMax - (c + 0.5) / COUCHES * plage;
    const echelle = f / (zc + D) / echelleRef;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      let couche = Math.floor((zMax - pz[i]) / plage * COUCHES);
      couche = couche < 0 ? 0 : couche >= COUCHES ? COUCHES - 1 : couche;
      if (couche !== c) continue;
      const s = f / (pz[i] + D);
      const x = ox + px[i] * s, y = oy - py[i] * s;
      if (x < -20 || x > L + 20 || y < -20 || y > H + 20) continue;
      // Petit trait orienté selon la vitesse projetée
      const k = 0.014 * s;
      ctx.moveTo(x + vx[i] * k, y - vy[i] * k);
      ctx.lineTo(x - vx[i] * k, y + vy[i] * k);
    }
    ctx.globalAlpha = theme.alphaOiseaux[c];
    ctx.strokeStyle = theme.oiseaux;
    ctx.lineWidth = Math.min(2.1, Math.max(0.7, 1.3 * echelle));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------- Boucle ----------
// Pas fixe de 1/60 s : simulation et affichage au plus à 60 Hz, quelle que soit la
// fréquence de l'écran. Sur une machine lente, on rattrape au plus 2 pas par image.
const PAS = 1 / 60;
let dernier = performance.now(), reserve = 0;
let cumul = 0, images = 0;
function boucle(t) {
  requestAnimationFrame(boucle);
  reserve += Math.min((t - dernier) / 1000, 0.25);
  dernier = t;
  if (reserve < PAS - 0.002) return; // écran plus rapide que 60 Hz : on saute cette image
  let pas = 0;
  while (reserve >= PAS - 0.002 && pas < 2) {
    if (!etat.pause) { sim.pas(PAS * etat.vitesse); suivreNuee(PAS); }
    reserve -= PAS; pas++;
  }
  if (reserve > PAS || reserve < 0) reserve = 0;
  dessiner();

  cumul += pas * PAS; images++;
  if (cumul >= 0.5) {
    $("fps").textContent = `${Math.round(images / cumul)} i/s`;
    cumul = 0; images = 0;
  }
}
requestAnimationFrame(boucle);

// ---------- Interaction ----------
let pointeurPrecedent = null;
function effrayer(e) {
  const [x, y, z] = ecranVersMonde(e.clientX, e.clientY);
  let vx = 0, vy = 0;
  if (pointeurPrecedent) {
    vx = (x - pointeurPrecedent[0]) * 20; vy = (y - pointeurPrecedent[1]) * 20;
  }
  pointeurPrecedent = [x, y];
  sim.effrayer(x, y, z, vx, vy, 0, 0.2);
}
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pointeurPrecedent = null; effrayer(e); });
canvas.addEventListener("pointermove", (e) => { if (e.buttons) effrayer(e); });
canvas.addEventListener("pointerup", () => { pointeurPrecedent = null; });

// ---------- Réglages ----------
const fmt = new Intl.NumberFormat("fr-FR");
$("nombre").addEventListener("input", (e) => {
  const n = +e.target.value;
  $("nombre-val").textContent = fmt.format(n);
  sim.definirNombre(n);
});

$("vitesse").addEventListener("input", (e) => {
  etat.vitesse = +e.target.value;
  $("vitesse-val").textContent = `${etat.vitesse.toFixed(1).replace(".", ",")}×`;
});

$("ciels").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-ciel]");
  if (!b) return;
  etat.ciel = b.dataset.ciel;
  for (const x of $("ciels").children) x.setAttribute("aria-pressed", String(x === b));
  document.body.style.background = CIELS[etat.ciel].haut;
  dessinerCiel(canvasCiel, CIELS[etat.ciel], etat.dpr);
});

$("faucon").addEventListener("click", (e) => {
  sim.faucon = !sim.faucon;
  e.currentTarget.setAttribute("aria-pressed", String(sim.faucon));
});

$("pause").addEventListener("click", (e) => {
  etat.pause = !etat.pause;
  e.currentTarget.setAttribute("aria-pressed", String(etat.pause));
  e.currentTarget.textContent = etat.pause ? "Reprendre" : "Pause";
});

$("replier").addEventListener("click", (e) => {
  const p = $("panneau");
  const replie = p.classList.toggle("replie");
  e.currentTarget.setAttribute("aria-expanded", String(!replie));
  e.currentTarget.style.transform = replie ? "rotate(180deg)" : "";
});

// Panneau replié par défaut sur petit écran
if (window.innerWidth < 600) $("replier").click();

// Pour les tests
window.__murmuration = sim;
