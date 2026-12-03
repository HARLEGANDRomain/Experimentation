import { Toile, TYPE } from "./physique.js";
import { creerDecor } from "./decor.js";
import { chargerPrereglage } from "./prereglages.js";
import { Araignee, Mouches } from "./araignee.js";

const $ = (id) => document.getElementById(id);
const canvasDecor = $("decor"), canvas = $("scene");
const ctx = canvas.getContext("2d");

const T = new Toile();
const araignee = new Araignee(T);
const mouches = new Mouches(T);
let D = null;

const etat = {
  outil: "tisser", typeFil: TYPE.SEC, rosee: true, anime: true, pause: false, retisse: true, vide: false,
  dpr: 1, W: 0, H: 0, preset: "orbe", modifie: false,
};

// ---------- Historique (pour annuler les fils tissés à la main) ----------
let historique = [];
T.ecouteurs.push({
  scission(c, u, c1, c2, p) {
    for (const h of historique) if (h.cons.has(c)) { h.cons.add(c1); h.cons.add(c2); h.parts.push(p); }
  },
});
function annuler() {
  const h = historique.pop();
  if (!h) return;
  annulation = true; // annuler ses propres fils n'abîme pas la toile
  for (const c of h.cons) T.couper(c);
  for (const p of h.parts) T.tuerParticule(p);
  annulation = false;
}

// ---------- Taille et chargement ----------
function redimensionner() {
  etat.dpr = Math.min(window.devicePixelRatio || 1, 2);
  etat.W = window.innerWidth; etat.H = window.innerHeight;
  for (const c of [canvas, canvasDecor]) { c.width = Math.round(etat.W * etat.dpr); c.height = Math.round(etat.H * etat.dpr); }
  D = creerDecor(etat.W, etat.H);
  D.dessiner(canvasDecor, etat.dpr);
  T.W = etat.W; T.H = etat.H;
  if (!etat.modifie && etat.preset && T.n) charger(etat.preset, false);
}

function charger(cle, anime) {
  chargerPrereglage(cle, T, D, etat.W, etat.H, anime);
  araignee.reinit(); mouches.vider(); historique = [];
  etat.preset = cle; etat.modifie = false; etat.vide = false;
}

function effacer() {
  T.vider(); araignee.reinit(); mouches.vider(); historique = [];
  etat.modifie = true; etat.vide = true; // une toile effacée exprès n'est pas retissée
}

// ---------- Retissage ----------
// Chaque fil coupé ou cassé devient une « plaie » que l'araignée va réparer elle-même :
// elle marche jusqu'à l'un des bouts, file un nouveau fil jusqu'à l'autre, puis le retend
// à sa longueur d'origine. Seuls les fils cassés sont retissés, le reste de la toile ne bouge pas.
T.ecouteurs.push({
  coupe(c) {
    if (T.enConstruction() || etat.vide || annulation) return;
    if (T.etat[T.ca[c]] === 2 || T.etat[T.cb[c]] === 2) return; // fil retiré, pas abîmé
    araignee.signalerPlaie(c);
  },
});
let annulation = false;

// ---------- Accroches ----------
function sonder(x, y, exclu = -1) {
  const i = T.plusProcheParticule(x, y, 9, (i) => i !== exclu && T.etat[i] !== 2 && (T.etat[i] === 1 || T.degre(i) > 0));
  if (i >= 0) return { k: "p", i, x: T.x[i], y: T.y[i] };
  const s = T.plusProcheSegment(x, y, 10, exclu >= 0 ? (c) => T.ca[c] === exclu || T.cb[c] === exclu : null);
  if (s) return { k: "s", c: s.c, u: s.u, x: s.x, y: s.y };
  const b = D.procheSupport(x, y, 22);
  if (b) return { k: "b", x: b.x, y: b.y };
  return { k: "v", x, y };
}
function resoudre(s) {
  if (s.k === "p") return s.i;
  if (s.k === "s") return T.scinder(s.c, s.u);
  return T.particule(s.x, s.y, s.k === "b", etat.typeFil);
}

// ---------- Pointeur ----------
const pointeur = { x: -100, y: -100, dedans: false, bas: false };
let geste = null;
let traitCoupe = [];

canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  const x = e.clientX, y = e.clientY;
  pointeur.x = x; pointeur.y = y; pointeur.bas = true;
  // toucher la toile pendant le tissage la termine d'un coup, pour pouvoir jouer avec
  if (T.enConstruction()) T.terminerConstruction();
  if (etat.outil === "tisser") {
    const s = sonder(x, y);
    const a = resoudre(s);
    const cree = s.k === "b" || s.k === "v";
    if (s.k === "v") T.etat[a] = 3; // retenu tant que le doigt est posé
    geste = { type: "tisser", a, cree, vide: s.k === "v" };
  } else if (etat.outil === "toucher") {
    if (araignee.touche(x, y) && araignee.saisir(x, y)) { geste = { type: "araignee" }; }
    else {
      const i = T.plusProcheParticule(x, y, 28, (i) => T.etat[i] === 0 && T.degre(i) > 0);
      if (i >= 0) { T.etat[i] = 3; T.saisie = { i, x, y }; geste = { type: "toucher", i }; }
    }
    canvas.classList.toggle("tient", !!geste);
  } else if (etat.outil === "couper") {
    geste = { type: "couper", x, y };
    traitCoupe.push({ x, y, t: performance.now(), debut: true });
  } else if (etat.outil === "insecte") {
    mouches.ajouter(x, y);
  }
});

canvas.addEventListener("pointermove", (e) => {
  const x = e.clientX, y = e.clientY;
  pointeur.x = x; pointeur.y = y; pointeur.dedans = true;
  if (!geste) return;
  if (geste.type === "toucher") { T.saisie.x = x; T.saisie.y = y; }
  else if (geste.type === "araignee") araignee.deplacerTenue(x, y);
  else if (geste.type === "couper") {
    T.segmentsCroises(geste.x, geste.y, x, y, (c) => { T.couper(c); etat.modifie = true; });
    geste.x = x; geste.y = y;
    traitCoupe.push({ x, y, t: performance.now() });
  }
});

function finGeste() {
  pointeur.bas = false;
  if (!geste) return;
  if (geste.type === "tisser") {
    const { a } = geste;
    const s = sonder(pointeur.x, pointeur.y, a);
    const long = Math.hypot(s.x - T.x[a], s.y - T.y[a]);
    if (geste.vide) T.etat[a] = 0;
    if (long < 10 || (s.k === "p" && s.i === a)) {
      if (geste.cree) T.tuerParticule(a);
    } else {
      const b = resoudre(s);
      const f = T.fil(a, b, etat.typeFil);
      const parts = f.parts.slice(1, -1);
      if (geste.cree) parts.push(a);
      if (s.k === "b" || s.k === "v") parts.push(b);
      historique.push({ cons: new Set(f.cons), parts });
      etat.modifie = true;
    }
  } else if (geste.type === "toucher") {
    if (T.etat[geste.i] === 3) T.etat[geste.i] = 0;
    T.saisie = null;
  } else if (geste.type === "araignee") araignee.lacher();
  geste = null;
  canvas.classList.remove("tient");
}
canvas.addEventListener("pointerup", finGeste);
canvas.addEventListener("pointercancel", finGeste);
canvas.addEventListener("pointerleave", () => { pointeur.dedans = false; });

// ---------- Interface ----------
const ASTUCES = {
  tisser: "Glisse d'un point à un autre pour tendre un fil. Il s'accroche aux branches, aux bords et aux autres fils ; lâché dans le vide, il pend.",
  toucher: "Attrape un fil, tire dessus et relâche pour le faire vibrer. Tire fort pour le casser. Tu peux aussi attraper l'araignée.",
  couper: "Trace un trait à travers les fils pour les couper.",
  insecte: "Touche l'écran pour lâcher une mouche. Si elle se prend dans la toile, l'araignée vient l'emballer.",
};
let minuterieAstuce = 0;
function choisirOutil(o) {
  etat.outil = o;
  canvas.dataset.outil = o;
  for (const b of $("outils").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.outil === o));
  const a = $("astuce"); a.textContent = ASTUCES[o]; a.style.opacity = 1;
  clearTimeout(minuterieAstuce);
  minuterieAstuce = setTimeout(() => { a.style.opacity = 0; }, 7000);
}
$("outils").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) choisirOutil(b.dataset.outil); });
choisirOutil("tisser");

$("presets").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) charger(b.dataset.preset, etat.anime); });
$("effacer").addEventListener("click", effacer);
$("annuler").addEventListener("click", annuler);
$("types").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  etat.typeFil = Number(b.dataset.type);
  for (const x of $("types").children) x.setAttribute("aria-pressed", String(x === b));
});

const pct = (v) => `${Math.round(v * 100)} %`;
function curseur(id, cle, format) {
  const el = $(id), out = $(id + "-val");
  const maj = () => { T.params[cle] = Number(el.value); out.textContent = format(Number(el.value)); };
  el.addEventListener("input", maj); maj();
}
curseur("elasticite", "elasticite", pct);
curseur("tension", "tension", (v) => (v < 0 ? `lâche ${Math.round(-v * 100)} %` : pct(v)));
curseur("vent", "vent", pct);

function interrupteur(id, f) {
  $(id).addEventListener("click", (e) => {
    const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
    e.currentTarget.setAttribute("aria-pressed", String(on));
    f(on);
  });
}
interrupteur("araignee", (on) => { araignee.active = on; if (!on) araignee.reinit(); });
interrupteur("rosee", (on) => { etat.rosee = on; });
interrupteur("anime", (on) => { etat.anime = on; if (!on && T.enConstruction()) T.terminerConstruction(); });
interrupteur("pause", (on) => { etat.pause = on; });
interrupteur("retisse", (on) => { etat.retisse = on; araignee.retisse = on; if (!on) araignee.plaies = []; });

$("replier").addEventListener("click", (e) => {
  const p = $("panneau"), replie = !p.classList.contains("replie");
  p.classList.toggle("replie", replie);
  e.currentTarget.setAttribute("aria-expanded", String(!replie));
  e.currentTarget.setAttribute("aria-label", replie ? "Déplier les réglages" : "Replier les réglages");
});
if (window.innerWidth < 700) $("replier").click();

window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); annuler(); return; }
  const o = { 1: "tisser", 2: "toucher", 3: "couper", 4: "insecte" }[e.key];
  if (o) choisirOutil(o);
  if (e.key === " ") { e.preventDefault(); $("pause").click(); }
});

// ---------- Rendu ----------
const LX = Math.cos(Math.PI * 0.75), LY = Math.sin(Math.PI * 0.75); // lumière venant d'en haut à droite
const ALPHAS = [0.2, 0.32, 0.46, 0.62, 0.86];
let niveaux = new Uint8Array(0);

function dessiner(tempsMs) {
  const { W, H, dpr } = etat;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const { x, y, ca, cb, ctype, vivant, cnaiss, m } = T;
  const t = T.t;
  if (niveaux.length < m) niveaux = new Uint8Array(T.capC);

  for (let c = 0; c < m; c++) {
    if (vivant[c] !== 1 || cnaiss[c] > t) { niveaux[c] = 255; continue; }
    const a = ca[c], b = cb[c];
    const dx = x[b] - x[a], dy = y[b] - y[a], l = Math.hypot(dx, dy) || 1;
    const reflet = Math.abs(dx * LY - dy * LX) / l;
    const r4 = reflet * reflet * reflet * reflet;
    const moire = 0.5 + 0.5 * Math.sin((x[a] + y[a]) * 0.014 - t * 0.7);
    niveaux[c] = Math.min(4, Math.floor((0.18 + 0.55 * r4 + 0.27 * moire) * 5));
  }
  ctx.lineCap = "round";
  for (let type = 0; type < 2; type++) {
    ctx.lineWidth = type === TYPE.GLU ? 0.8 : 1;
    for (let lv = 0; lv < 5; lv++) {
      ctx.strokeStyle = type === TYPE.GLU ? `rgba(244, 236, 220, ${ALPHAS[lv]})` : `rgba(222, 232, 244, ${ALPHAS[lv]})`;
      ctx.beginPath();
      for (let c = 0; c < m; c++) {
        if (niveaux[c] !== lv || ctype[c] !== type) continue;
        ctx.moveTo(x[ca[c]], y[ca[c]]); ctx.lineTo(x[cb[c]], y[cb[c]]);
      }
      ctx.stroke();
    }
  }
  // Fils qui viennent d'être tissés
  if (T.trajet && t < T.finConstruction + 0.5) {
    ctx.strokeStyle = "rgba(255, 205, 160, 0.9)"; ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let c = 0; c < m; c++) {
      if (niveaux[c] === 255 || t - cnaiss[c] > 0.3) continue;
      ctx.moveTo(x[ca[c]], y[ca[c]]); ctx.lineTo(x[cb[c]], y[cb[c]]);
    }
    ctx.stroke();
  }

  // Rosée sur les fils gluants, et points d'ancrage
  const { etat: et, ptype, naiss, n } = T;
  if (etat.rosee) {
    ctx.fillStyle = "rgba(200, 222, 240, 0.42)";
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (ptype[i] !== TYPE.GLU || et[i] === 2 || naiss[i] > t || et[i] === 1) continue;
      const r = 1.05 + ((i * 7919) % 7) * 0.12;
      ctx.moveTo(x[i] + r, y[i]); ctx.arc(x[i], y[i], r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.fillStyle = "rgba(255, 250, 240, 0.85)";
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (ptype[i] !== TYPE.GLU || et[i] === 2 || naiss[i] > t || et[i] === 1 || i % 2) continue;
      ctx.moveTo(x[i] + 0.1, y[i] - 0.45); ctx.arc(x[i] - 0.35, y[i] - 0.45, 0.45, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.fillStyle = "rgba(235, 240, 248, 0.45)";
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    if (et[i] !== 1 || naiss[i] > t) continue;
    ctx.moveTo(x[i] + 1.6, y[i]); ctx.arc(x[i], y[i], 1.6, 0, Math.PI * 2);
  }
  ctx.fill();

  // Retissage : fil en train d'être filé, puis fils réparés qui se retendent
  ctx.strokeStyle = "rgba(143, 233, 255, 0.95)"; ctx.lineWidth = 1.3;
  ctx.beginPath();
  const rep = araignee.mode === "retisse" ? araignee.rep : null;
  if (rep) { ctx.moveTo(x[rep.de], y[rep.de]); ctx.lineTo(araignee.x, araignee.y); }
  for (const r of araignee.tensions) { ctx.moveTo(x[ca[r.c]], y[ca[r.c]]); ctx.lineTo(x[cb[r.c]], y[cb[r.c]]); }
  ctx.stroke();

  mouches.dessiner(ctx, tempsMs / 1000);
  araignee.dessiner(ctx);

  // Aides visuelles des outils
  if (etat.outil === "tisser" && (pointeur.dedans || geste)) {
    const s = sonder(pointeur.x, pointeur.y, geste ? geste.a : -1);
    if (geste && geste.type === "tisser") {
      ctx.strokeStyle = "rgba(255, 210, 170, 0.85)"; ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(x[geste.a], y[geste.a]); ctx.lineTo(s.x, s.y); ctx.stroke();
      ctx.setLineDash([]);
    }
    marqueur(s);
  } else if (etat.outil === "toucher" && !geste && pointeur.dedans) {
    const i = T.plusProcheParticule(pointeur.x, pointeur.y, 28, (i) => T.etat[i] === 0 && T.degre(i) > 0);
    if (i >= 0) { ctx.strokeStyle = "rgba(255, 210, 170, 0.7)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x[i], y[i], 6, 0, Math.PI * 2); ctx.stroke(); }
  }
  // Trait de coupe qui s'efface
  const now = performance.now();
  traitCoupe = traitCoupe.filter((p) => now - p.t < 350);
  if (traitCoupe.length > 1) {
    ctx.lineWidth = 2;
    for (let k = 1; k < traitCoupe.length; k++) {
      const p = traitCoupe[k], q = traitCoupe[k - 1];
      if (p.debut) continue;
      ctx.strokeStyle = `rgba(255, 170, 130, ${0.8 * (1 - (now - p.t) / 350)})`;
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    }
  }
}

function marqueur(s) {
  ctx.lineWidth = 1.2;
  if (s.k === "v") {
    ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
    ctx.beginPath(); ctx.arc(s.x, s.y, 2, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.strokeStyle = s.k === "b" ? "rgba(170, 230, 190, 0.9)" : "rgba(255, 200, 150, 0.95)";
    ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, Math.PI * 2); ctx.stroke();
  }
}

// ---------- Boucle ----------
// Pas fixe de 1/60 s : la simulation et l'affichage tournent au plus à 60 Hz,
// quelle que soit la fréquence de l'écran (120 Hz, 144 Hz...). Sur une machine lente,
// on rattrape au plus 3 pas par image puis on laisse filer le retard.
const PAS = 1 / 60;
let dernier = performance.now(), reserve = 0, cumul = 0, images = 0;
function boucle(now) {
  requestAnimationFrame(boucle);
  reserve += Math.min(0.25, (now - dernier) / 1000);
  dernier = now;
  if (reserve < PAS - 0.002) return; // écran plus rapide que 60 Hz : on saute cette image
  let pas = 0;
  while (reserve >= PAS - 0.002 && pas < 3) {
    if (!etat.pause) {
      araignee.appliquerForces();
      mouches.appliquerForces();
      T.pas(PAS);
      mouches.update(PAS);
      araignee.update(PAS, mouches);
    }
    reserve -= PAS; pas++;
  }
  if (reserve > PAS) reserve = 0;
  if (reserve < 0) reserve = 0;
  dessiner(now);
  cumul += pas * PAS; images++;
  if (cumul > 0.5) { $("fps").textContent = `${Math.round(images / cumul)} i/s`; cumul = 0; images = 0; }
}

window.addEventListener("resize", redimensionner);
redimensionner();
charger("orbe", true);
requestAnimationFrame(boucle);

// Accès pour le débogage dans la console
window.toile = { T, araignee, mouches, charger };
