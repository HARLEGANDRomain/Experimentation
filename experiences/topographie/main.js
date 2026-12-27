import { dessinerFond } from "../../commun/fond.js";
import { TELEPHONE } from "../../commun/ecran.js";
import { ALTITUDE, TERRAINS, Relief } from "./relief.js";
import { creerCamera } from "./camera.js";
import { creerRendu } from "./rendu.js";
import { Sommets, Cotes, Cours } from "./reperes.js";

const TEINTE = "#e8833a", RVB = [0.91, 0.514, 0.227], BLEU = [0.36, 0.72, 1];
const $ = (id) => document.getElementById(id);
const canvasFond = $("fond"), canvas = $("terrain"), dessus = $("reperes"), ctx = dessus.getContext("2d");
const chargement = window.chargement;

const etat = {
  effet: 0, couleur: 0, pas: 60 / ALTITUDE, trait: 1, mer: -0.4, lumiere: 2.27, onde: false, reperage: true,
  inc: 0, hauteur: 0.3, evolution: 0.5, pinceau: 0.2, outil: "monter", az: 0, zoom: 1,
  voir: { courbes: 1, maitresses: 1, cotes: 1, sommets: 1, cours: 1, eau: 1, forets: 0, falaises: 0 },
  L: 1, H: 1, dpr: 1, dprMax: 2,
};

const relief = new Relief(256), C = creerCamera();
const sommets = new Sommets(relief), cotes = new Cotes(relief), cours = new Cours(relief);
let graine = 4, t = 0, onde = 0, haut = 1, bas = 0, isoA = 0, iso = 0, coupe = null, semis = 0;

await chargement.etape("Calcul du relief", 0.3);
relief.charger("massif", graine, false);
await chargement.etape("Préparation des lignes", 0.7);
const rendu = creerRendu(canvas);
if (!rendu) { chargement.echec("Cette expérience a besoin de WebGL2, que ce navigateur ne propose pas."); throw new Error("WebGL2 indisponible"); }
canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); chargement.echec("La carte graphique a interrompu l'affichage. Recharge la page."); });

// ---------- Réglages ----------
const fr = (v, d = 0) => Number(v).toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: d });
const metres = (h) => `${fr(Math.round(h * ALTITUDE / 5) * 5 || 0)} m`;
function curseur(id, fn, fmt) {
  const el = $(id), out = $(id + "-val");
  el.addEventListener("input", () => { const v = Number(el.value); fn(v); out.textContent = fmt(v); });
  return (v) => { el.value = v; el.dispatchEvent(new Event("input")); };
}
const regler = {
  pas: curseur("pas", (v) => (etat.pas = v / ALTITUDE), (v) => `${v} m`),
  trait: curseur("trait", (v) => (etat.trait = v), (v) => fr(v, 1)),
  mer: curseur("mer", (v) => (etat.mer = v / ALTITUDE), (v) => (v <= -900 ? "à sec" : `${fr(v)} m`)),
  lumiere: curseur("lumiere", (v) => (etat.lumiere = v * Math.PI / 180), (v) => `${v}°`),
  inclinaison: curseur("inclinaison", (v) => (etat.inc = v * Math.PI / 180), (v) => `${v}°`),
  hauteur: curseur("hauteur", (v) => (etat.hauteur = v), (v) => fr(v, 2)),
  evolution: curseur("evolution", (v) => (etat.evolution = v), (v) => (v ? fr(v, 1) : "figée")),
  pinceau: curseur("pinceau", (v) => (etat.pinceau = v), (v) => fr(v, 2)),
};
const presser = (sel, test) => { for (const b of document.querySelectorAll(sel)) b.setAttribute("aria-pressed", String(test(b))); };

// Chaque effet a l'angle de vue qui le montre le mieux ; on ne touche à la vue que si le réglage vient d'un autre effet.
let incAuto = 0;
function choisirEffet(n) {
  etat.effet = n;
  presser("#effets button", (b) => Number(b.dataset.effet) === n);
  const but = n === 4 ? 52 : 0;
  if (Math.abs(Number($("inclinaison").value) - incAuto) < 1 && but !== incAuto) { incAuto = but; regler.inclinaison(but); regler.hauteur(but ? 0.46 : 0.3); if (but) etat.az = 0; }
  $("ligne-lumiere").hidden = n < 1 || n > 3; $("ligne-pas").hidden = n > 2;
  const permis = { courbes: n < 3, maitresses: n < 2, cotes: n < 2, forets: n < 3, falaises: n < 3 };
  for (const b of document.querySelectorAll("#legende button")) b.disabled = permis[b.dataset.voir] === false;
}
for (const b of document.querySelectorAll("#effets button")) b.addEventListener("click", () => choisirEffet(Number(b.dataset.effet)));

function choisirTerrain(cle, nouvelle = false) {
  if (nouvelle) graine++;
  memoriser();
  relief.S.fill(0); cours.poses.length = 0;
  relief.charger(cle, graine);
  regler.mer(Math.round(Math.max(-900, TERRAINS[cle].mer * ALTITUDE) / 20) * 20);
  semis = 80; // les sources se placent quand le nouveau terrain est en place
  presser("#terrains button", (b) => b.dataset.terrain === cle);
}
for (const b of document.querySelectorAll("#terrains button")) b.addEventListener("click", () => (b.dataset.terrain === "hasard" ? choisirTerrain(relief.cle, true) : choisirTerrain(b.dataset.terrain)));
for (const b of document.querySelectorAll("#legende button")) b.addEventListener("click", () => {
  const k = b.dataset.voir; etat.voir[k] = etat.voir[k] ? 0 : 1; b.setAttribute("aria-pressed", String(!!etat.voir[k]));
});
for (const b of document.querySelectorAll("#couleurs button")) b.addEventListener("click", () => { etat.couleur = Number(b.dataset.v); presser("#couleurs button", (x) => x === b); });
for (const k of ["onde", "reperage"]) $(k).addEventListener("click", () => { etat[k] = !etat[k]; onde = 0; $(k).setAttribute("aria-pressed", String(etat[k])); });

const ASTUCES = {
  monter: "Reste appuyé pour soulever le terrain : les courbes se resserrent là où ça devient raide.",
  creuser: "Reste appuyé pour creuser. Sous le niveau de l'eau, le trou se remplit.",
  aplanir: "Glisse pour ramener le terrain à l'altitude du point de départ, comme un plateau.",
  source: "Clique pour faire jaillir une source : le cours d'eau trouve seul son chemin dans la pente.",
  coupe: "Glisse d'un point à un autre pour lire le relief en coupe.",
  tourner: "Glisse pour tourner et incliner la carte.",
};
function choisirOutil(o) {
  etat.outil = o; dessus.dataset.outil = o; presser("#outils button", (b) => b.dataset.outil === o);
  $("astuce").textContent = `${ASTUCES[o]} ${matchMedia("(hover: none)").matches ? "Deux doigts : zoomer et tourner." : "Molette : zoomer. Clic droit : tourner et incliner. Espace : figer."}`;
}
for (const b of document.querySelectorAll("#outils button")) b.addEventListener("click", () => choisirOutil(b.dataset.outil));

// ---------- Annuler ----------
const memoire = [];
function memoriser() { memoire.push({ S: relief.S.slice(), poses: cours.poses.slice(), cle: relief.cle, graine: relief.graine }); if (memoire.length > 25) memoire.shift(); $("annuler").disabled = false; }
function annuler() {
  const m = memoire.pop(); if (!m) return;
  $("annuler").disabled = !memoire.length;
  if (m.cle !== relief.cle || m.graine !== relief.graine) { graine = m.graine; choisirTerrain(m.cle); memoire.pop(); $("annuler").disabled = !memoire.length; }
  else { relief.avant.set(relief.H); relief.fondu = 0.5; }
  relief.S.set(m.S); cours.poses = m.poses;
}
$("annuler").addEventListener("click", annuler);
$("effacer").addEventListener("click", () => { memoriser(); relief.avant.set(relief.H); relief.fondu = 0; relief.S.fill(0); cours.poses = []; fermerCoupe(); });
function fermerCoupe() { coupe = null; $("profil").hidden = true; }
$("profil-fermer").addEventListener("click", fermerCoupe);

window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); annuler(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const o = Object.keys(ASTUCES)[Number(e.key) - 1];
  if (o) choisirOutil(o);
  else if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); regler.evolution(etat.evolution ? 0 : 0.5); }
  else if (e.key.toLowerCase() === "n") choisirTerrain(relief.cle, true);
  else if (e.key === "Escape") fermerCoupe();
});
$("replier").addEventListener("click", (e) => { const r = $("panneau").classList.toggle("replie"); e.currentTarget.setAttribute("aria-expanded", String(!r)); });
if (TELEPHONE.matches) $("replier").click();

// ---------- Pointeur ----------
const doigts = new Map();
const pointeur = { dedans: false, x: 0, y: 0, geste: null, vise: null, h0: 0 };
const borner = (v, a, b) => Math.max(a, Math.min(b, v));
function limiter() { const m = borner(1.02 - 0.86 / etat.zoom, 0, 0.8); C.x = borner(C.x, -m, m); C.y = borner(C.y, -m, m); }
function zoomer(k, x, y) {
  const a = C.viser(x, y, relief);
  etat.zoom = borner(etat.zoom * k, 0.55, 5); cadrer();
  const b = a && C.viser(x, y, relief);
  if (b) { C.x += a[0] - b[0]; C.y += a[1] - b[1]; }
  limiter(); C.zoom = etat.zoom;
}
function tourner(dx, dy) {
  etat.az += dx * 0.006;
  const v = borner(Number($("inclinaison").value) - dy * 0.25, 0, 75);
  $("inclinaison").step = "any"; regler.inclinaison(v); $("inclinaison-val").textContent = `${Math.round(v)}°`; $("inclinaison").step = 1;
}
dessus.addEventListener("contextmenu", (e) => e.preventDefault());
dessus.addEventListener("pointerdown", (e) => {
  dessus.setPointerCapture(e.pointerId);
  doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  pointeur.dedans = true; pointeur.x = e.clientX; pointeur.y = e.clientY;
  if (doigts.size === 2) {
    // Un second doigt : ce n'était pas un coup de pinceau, on reprend l'état d'avant
    if (["monter", "creuser", "aplanir"].includes(pointeur.geste) && performance.now() - pointeur.debut < 350) annuler();
    pointeur.geste = "pince"; return;
  }
  if (doigts.size > 2) return;
  pointeur.debut = performance.now();
  if (e.button === 2 || e.button === 1 || etat.outil === "tourner") { pointeur.geste = "tourner"; dessus.classList.add("tourne"); return; }
  const p = pointeur.vise = C.viser(e.clientX, e.clientY, relief);
  if (!p) return;
  if (etat.outil === "source") {
    memoriser();
    // Un clic sur une source posée la retire
    const i = cours.poses.findIndex((s) => Math.hypot(s.x - p[0], s.y - p[1]) < 0.025);
    if (i >= 0) cours.poses.splice(i, 1); else { cours.poses.push({ x: p[0], y: p[1] }); if (!etat.voir.cours) document.querySelector('[data-voir="cours"]').click(); }
    return;
  }
  if (etat.outil === "coupe") { pointeur.geste = "coupe"; coupe = { a: [p[0], p[1]], b: [p[0], p[1]] }; return; }
  memoriser(); pointeur.geste = etat.outil; pointeur.h0 = relief.h(p[0], p[1]);
});
dessus.addEventListener("pointermove", (e) => {
  const d = doigts.get(e.pointerId), dx = d ? e.clientX - d.x : 0, dy = d ? e.clientY - d.y : 0;
  if (pointeur.geste === "pince" && d) {
    const [a, b] = [...doigts.values()], avant = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
    d.x = e.clientX; d.y = e.clientY;
    if (!b) return;
    zoomer(Math.hypot(a.x - b.x, a.y - b.y) / Math.max(20, avant), (a.x + b.x) / 2, (a.y + b.y) / 2);
    let da = Math.atan2(b.y - a.y, b.x - a.x) - ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    etat.az -= da; tourner(0, dy / 2); return;
  }
  if (d) { d.x = e.clientX; d.y = e.clientY; }
  pointeur.dedans = true; pointeur.x = e.clientX; pointeur.y = e.clientY;
  if (pointeur.geste === "tourner") tourner(dx, dy);
});
function lever(e) {
  doigts.delete(e.pointerId);
  if (pointeur.geste === "pince") { if (!doigts.size) pointeur.geste = null; }
  else {
    if (pointeur.geste === "coupe" && coupe && Math.hypot(coupe.a[0] - coupe.b[0], coupe.a[1] - coupe.b[1]) < 0.03) fermerCoupe();
    pointeur.geste = null;
  }
  dessus.classList.remove("tourne");
  if (e.pointerType !== "mouse") pointeur.dedans = false;
}
dessus.addEventListener("pointerup", lever); dessus.addEventListener("pointercancel", lever);
dessus.addEventListener("pointerleave", () => { if (!doigts.size) pointeur.dedans = false; });
dessus.addEventListener("wheel", (e) => { e.preventDefault(); zoomer(Math.exp(-e.deltaY * (e.deltaMode ? 0.03 : 0.0012)), e.clientX, e.clientY); }, { passive: false });

// ---------- Vue ----------
const vue = { inc: 0, az: 0, hauteur: 0.3, mer: -0.4, zoom: 1, cx: 0 };
function cadrer() {
  const panneau = !$("panneau").classList.contains("replie") && etat.L > 860;
  C.relief = vue.hauteur; C.mer = etat.voir.eau ? vue.mer : -9; C.inc = vue.inc; C.az = vue.az; C.zoom = etat.zoom;
  C.preparer(etat.L, etat.H, etat.L / 2 - vue.cx, etat.H / 2 + Math.sin(vue.inc) * etat.H * 0.07);
  return panneau ? 168 : 0;
}
function redimensionner() {
  etat.L = innerWidth; etat.H = innerHeight;
  etat.dpr = Math.min(devicePixelRatio || 1, etat.dprMax);
  const d2 = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(etat.L * etat.dpr); canvas.height = Math.round(etat.H * etat.dpr);
  for (const c of [canvasFond, dessus]) { c.width = Math.round(etat.L * d2); c.height = Math.round(etat.H * d2); }
  dessinerFond(canvasFond, d2, TEINTE);
}
window.addEventListener("resize", redimensionner);

// ---------- Pas de simulation ----------
const projeter = (x, y, h, o) => C.projeter(x, y, h, o);
function pas(dt) {
  t += dt;
  const e = 1 - Math.exp(-dt * 7);
  vue.inc += (etat.inc - vue.inc) * e; vue.az += (etat.az - vue.az) * (1 - Math.exp(-dt * 16)); vue.hauteur += (etat.hauteur - vue.hauteur) * e; vue.mer += (etat.mer - vue.mer) * e;
  const but = cadrer(); vue.cx += (but - vue.cx) * e;

  const p = pointeur.vise = pointeur.dedans && pointeur.geste !== "tourner" && pointeur.geste !== "pince" ? C.viser(pointeur.x, pointeur.y, relief) : null;
  if (p) {
    const r = etat.pinceau / Math.sqrt(etat.zoom), g = pointeur.geste;
    if (g === "monter") relief.peindre(p[0], p[1], r, (h, f) => f * dt * 0.55 * Math.min(1, Math.max(0, 1.3 - h) * 4));
    else if (g === "creuser") relief.peindre(p[0], p[1], r, (h, f) => -f * dt * 0.55 * Math.min(1, Math.max(0, h + 0.36) * 4));
    else if (g === "aplanir") relief.peindre(p[0], p[1], r, (h, f) => (pointeur.h0 - h) * Math.min(1, f * dt * 7));
    else if (g === "coupe" && coupe) coupe.b = [p[0], p[1]];
  }
  relief.pas(dt, etat.evolution);

  // Étendue des altitudes, lissée
  let mi = 9, ma = -9; const H = relief.H;
  for (let i = 0; i < H.length; i += 7) { const v = H[i]; if (v < mi) mi = v; if (v > ma) ma = v; }
  bas += (mi - bas) * e; haut += (ma - haut) * e;

  if (semis > 0 && --semis === 0) cours.semer(graine);
  const mer = etat.voir.eau ? vue.mer : -9;
  sommets.pas(Math.max(mer, -0.35));
  const petit = etat.L < 600, dr = vue.cx > 100 ? 340 : 10;
  if (etat.voir.cotes && etat.effet < 2) cotes.pas(etat.pas, mer, Math.round(borner(etat.L * etat.H / 62000, 6, 20)), projeter, [10, petit ? 130 : 80, etat.L - dr, etat.H - 90]);
  if (etat.onde) { onde += dt / 3.6; if (onde > 1) onde -= 1; }
  const voulu = p && etat.reperage && pointeur.geste !== "coupe" ? 1 : 0;
  if (p) iso = relief.h(p[0], p[1]);
  isoA += (voulu - isoA) * (1 - Math.exp(-dt * 12));
}

// ---------- Dessin ----------
const trait = { pts: [], n: 0, largeur: () => 2.6, alpha: () => 1 };
function dessiner() {
  cadrer();
  const mer = etat.voir.eau ? vue.mer : -9;
  if (etat.voir.cours) cours.tracer(mer); else cours.traits.length = 0;
  if (coupe) { trait.n = 121; for (let i = 0; i <= 120; i++) { trait.pts[i * 2] = coupe.a[0] + (coupe.b[0] - coupe.a[0]) * i / 120; trait.pts[i * 2 + 1] = coupe.a[1] + (coupe.b[1] - coupe.a[1]) * i / 120; } }
  const avecCotes = etat.voir.cotes && etat.effet < 2;
  if (avecCotes) for (const c of cotes.liste) { cotes.placer(c, projeter); c.vu = visible(c.x, c.y, c.sx, c.sy, c.w); }
  const montrees = avecCotes ? cotes.liste.filter((c) => c.vu) : [];
  rendu.dessiner(relief, C, {
    dpr: etat.dpr, pas: etat.pas, trait: etat.trait, t, effet: etat.effet, couleur: etat.couleur, lumiere: etat.lumiere, haut, bas,
    onde: etat.onde ? onde : -1, iso, isoA, voir: etat.voir, teinte: RVB, cotes: montrees, cours: cours.traits,
    couleurCours: etat.couleur === 1 ? RVB : etat.couleur === 2 ? [0.95, 0.945, 0.92] : BLEU, coupe: coupe ? trait : null,
  });

  const d = dessus.width / etat.L;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, dessus.width, dessus.height); ctx.setTransform(d, 0, 0, d, 0, 0);
  const clair = etat.couleur === 1 ? TEINTE : "#f3f1ea";
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.fillStyle = clair;
  for (const c of montrees) { ctx.globalAlpha = c.a; ctx.save(); ctx.translate(c.sx, c.sy); ctx.rotate(c.angle); ctx.fillText(c.texte, 0, 0.5); ctx.restore(); }
  const o = [0, 0, 0];
  if (etat.voir.sommets) {
    ctx.textAlign = "left"; ctx.font = 'italic 800 16px "Barlow Condensed", sans-serif'; ctx.lineJoin = "round";
    for (const s of sommets.liste) {
      const h = relief.h(s.x, s.y); C.projeter(s.x, s.y, h, o);
      const vu = visible(s.x, s.y, o[0], o[1], o[2]); s.v = (s.v ?? 0) + ((vu ? 1 : 0) - (s.v ?? 0)) * 0.15;
      if (s.v * s.a < 0.02) continue;
      ctx.globalAlpha = s.a * s.v; ctx.fillStyle = TEINTE; ctx.strokeStyle = "rgba(14,15,19,.9)"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(o[0], o[1] - 8); ctx.lineTo(o[0] + 7, o[1] + 4); ctx.lineTo(o[0] - 7, o[1] + 4); ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.fillStyle = clair; const tx = fr(Math.round(s.h * ALTITUDE)); ctx.strokeText(tx, o[0] + 11, o[1] - 1); ctx.fillText(tx, o[0] + 11, o[1] - 1);
    }
  }
  // Sources posées à la main
  if (etat.voir.cours) for (const s of cours.poses) { C.projeter(s.x, s.y, relief.h(s.x, s.y), o); if (!visible(s.x, s.y, o[0], o[1], o[2])) continue; ctx.globalAlpha = 1; ctx.fillStyle = "#14161b"; ctx.strokeStyle = "#5cb8ff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o[0], o[1], 4.5, 0, 7); ctx.fill(); ctx.stroke(); }
  if (coupe) for (const [q, l] of [[coupe.a, "A"], [coupe.b, "B"]]) {
    C.projeter(q[0], q[1], relief.h(q[0], q[1]), o); ctx.globalAlpha = 1; ctx.fillStyle = TEINTE; ctx.beginPath(); ctx.arc(o[0], o[1], 9, 0, 7); ctx.fill();
    ctx.fillStyle = "#0b0b0e"; ctx.textAlign = "center"; ctx.font = '800 13px "Barlow Condensed", sans-serif'; ctx.fillText(l, o[0], o[1] + 1);
  }
  // Contour du pinceau, posé sur le relief
  const p = pointeur.vise;
  if (p && ["monter", "creuser", "aplanir"].includes(etat.outil)) {
    const r = etat.pinceau / Math.sqrt(etat.zoom) * 0.8; ctx.globalAlpha = pointeur.geste ? 0.9 : 0.45; ctx.strokeStyle = TEINTE; ctx.lineWidth = 1.5; ctx.setLineDash([5, 5]); ctx.beginPath();
    for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2, x = borner(p[0] + Math.cos(a) * r, -1, 1), y = borner(p[1] + Math.sin(a) * r, -1, 1); C.projeter(x, y, relief.h(x, y), o); if (i) ctx.lineTo(o[0], o[1]); else ctx.moveTo(o[0], o[1]); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
  lire(p);
  if (coupe) dessinerProfil();
}
// Un repère caché derrière une montagne ne s'affiche pas
function visible(x, y, sx, sy, w) {
  if (Math.hypot(x, y) > 1.05) return false;
  if (vue.inc < 0.12) return true;
  const v = C.viser(sx, sy, relief); return !v || v[2] > w - 0.05;
}

const g = [0, 0]; let lu = "";
function lire(p) {
  let nom = TERRAINS[relief.cle].nom, detail = `De ${metres(Math.max(bas, etat.voir.eau ? vue.mer : -9))} à ${metres(haut)}`, part = 0;
  if (p) {
    const h = relief.h(p[0], p[1]), mer = etat.voir.eau ? vue.mer : -9; part = borner((h - bas) / Math.max(0.05, haut - bas), 0, 1);
    relief.pente(p[0], p[1], g);
    nom = metres(h); detail = h < mer ? `Sous l'eau, ${metres(mer - h)} de fond` : `Pente ${Math.round(Math.atan(Math.hypot(g[0], g[1]) * 0.55) * 180 / Math.PI)}°`;
  }
  $("etat-barre").style.transform = `scaleX(${part.toFixed(3)})`;
  if (nom + detail !== lu) { lu = nom + detail; $("etat-nom").textContent = nom; $("etat-detail").textContent = detail; }
}

function dessinerProfil() {
  $("profil").hidden = false;
  const c = $("profil-canvas"), W = c.clientWidth, H = c.clientHeight, d = Math.min(devicePixelRatio || 1, 2);
  if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); }
  const x = c.getContext("2d"), n = 120, h = []; x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H);
  for (let i = 0; i <= n; i++) h.push(relief.h(coupe.a[0] + (coupe.b[0] - coupe.a[0]) * i / n, coupe.a[1] + (coupe.b[1] - coupe.a[1]) * i / n));
  const mer = etat.voir.eau ? vue.mer : -9; let mi = Math.min(...h), ma = Math.max(...h); const e = Math.max(0.08, ma - mi); mi -= e * 0.12; ma += e * 0.08;
  const X = (i) => 44 + i / n * (W - 46), Y = (v) => H - 4 - (v - mi) / (ma - mi) * (H - 12);
  x.font = '600 12px "Barlow Condensed", sans-serif'; x.textAlign = "right"; x.textBaseline = "middle"; x.lineWidth = 1;
  let P = etat.pas * 5; while ((ma - mi) / P > 5) P *= 2;
  for (let v = Math.ceil(mi / P) * P; v < ma; v += P) { x.strokeStyle = "rgba(255,255,255,.14)"; x.beginPath(); x.moveTo(44, Y(v)); x.lineTo(W, Y(v)); x.stroke(); x.fillStyle = "#a3a6a0"; x.fillText(fr(Math.round(v * ALTITUDE)), 38, Y(v)); }
  x.beginPath(); h.forEach((v, i) => (i ? x.lineTo(X(i), Y(v)) : x.moveTo(X(i), Y(v))));
  x.strokeStyle = TEINTE; x.lineWidth = 2.4; x.lineJoin = "round"; x.stroke();
  x.lineTo(X(n), H); x.lineTo(X(0), H); x.closePath(); x.fillStyle = "rgba(232,131,58,.18)"; x.fill();
  if (mer > mi) { x.fillStyle = "rgba(92,184,255,.3)"; x.beginPath(); x.moveTo(X(0), Y(mer)); for (let i = 0; i <= n; i++) x.lineTo(X(i), Math.max(Y(mer), Y(h[i]))); x.lineTo(X(n), Y(mer)); x.fill(); }
  // Dénivelé cumulé en montant, puis en descendant
  let plus = 0, moins = 0; for (let i = 1; i <= n; i++) { const v = h[i] - h[i - 1]; if (v > 0) plus += v; else moins -= v; }
  $("profil-texte").textContent = `${metres(plus)} de montée, ${metres(moins)} de descente`;
}

// ---------- Boucle à 60 Hz, pas fixe de 1/60 s ----------
const PAS = 1 / 60;
let dernier = performance.now(), reserve = 0, cumul = 0, images = 0, lent = 0;
function boucle(maintenant) {
  requestAnimationFrame(boucle);
  const ecart = (maintenant - dernier) / 1000; reserve += Math.min(ecart, 0.25); dernier = maintenant;
  if (reserve < PAS - 0.002) return;
  let n = 0;
  while (reserve >= PAS - 0.002 && n < 3) { pas(PAS); reserve -= PAS; n++; }
  if (reserve > PAS || reserve < 0) reserve = 0;
  dessiner();
  cumul += Math.min(ecart, 0.25) > n * PAS ? ecart : n * PAS; images++;
  if (cumul >= 0.5) {
    const ips = images / cumul; $("fps").textContent = `${Math.round(ips)} i/s`; cumul = 0; images = 0;
    // Écran trop dense pour la carte graphique : on dessine moins de pixels
    lent = ips < 45 ? lent + 1 : 0;
    if (lent >= 4 && etat.dpr > 1) { etat.dprMax = Math.max(1, etat.dpr - 0.5); lent = 0; redimensionner(); }
  }
}

// ---------- Démarrage ----------
if (TELEPHONE.matches) etat.dprMax = 1.5;
try { await Promise.race([Promise.all([document.fonts.load('700 13px "Barlow Condensed"'), document.fonts.load('italic 800 16px "Barlow Condensed"')]), new Promise((r) => setTimeout(r, 1500))]); } catch {}
for (const k in regler) regler[k](Number($(k).value));
choisirEffet(0); choisirOutil("monter");
redimensionner(); vue.cx = cadrer(); cours.semer(graine);
requestAnimationFrame((m) => { dernier = m; boucle(m); });
chargement.fini();
// Poignée pour les essais automatiques
window.topographie = { etat, relief, cours, sommets, cotes, C, pas, dessiner };
