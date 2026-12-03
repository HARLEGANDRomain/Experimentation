import { Reseau, R_STATION, NOMS_TYPES, distSegment } from "./simulation.js";
import { dessinerReseau, poignees } from "./rendu.js";
import { chargerSituation } from "./situations.js";
import { dessinerFond } from "../../commun/fond.js";

const $ = (id) => document.getElementById(id);
const canvasFond = $("fond"), canvas = $("scene");
const ctx = canvas.getContext("2d");
const TEINTE = "#c29bff";

const R = new Reseau();
const etat = { outil: "tracer", type: "habitat", vitesse: 1, pause: false, dpr: 1, W: 0, H: 0 };

// ---------- Taille ----------
function cadre() {
  const { W, H } = etat;
  const droite = W > 900 ? 350 : 34, haut = W > 600 ? 96 : 150;
  R.cadrer(34, haut, W - 34 - droite, H - haut - 130);
}
function redimensionner() {
  etat.dpr = Math.min(window.devicePixelRatio || 1, 2);
  etat.W = window.innerWidth; etat.H = window.innerHeight;
  for (const c of [canvas, canvasFond]) { c.width = Math.round(etat.W * etat.dpr); c.height = Math.round(etat.H * etat.dpr); }
  dessinerFond(canvasFond, etat.dpr, TEINTE);
  cadre();
  R.synchroniser();
}

// ---------- Annuler ----------
let historique = [];
function memoriser() { historique.push(R.instantane()); if (historique.length > 60) historique.shift(); }
function annuler() {
  const s = historique.pop();
  if (!s) return;
  R.restaurer(s); majListe();
}

function charger(cle) {
  chargerSituation(R, cle);
  historique = [];
  $("croissance").setAttribute("aria-pressed", String(R.params.croissance));
  majListe();
}

// ---------- Repérage ----------
function segmentProche(x, y, r = 9) {
  R.calculer();
  let best = null, bd = r;
  for (const l of R.lignes) {
    const segs = R.geo.get(l.id) || [];
    segs.forEach((seg, k) => {
      for (let i = 1; i < seg.pts.length; i++) {
        const d = distSegment(x, y, seg.pts[i - 1], seg.pts[i]);
        if (d < bd) { bd = d; best = { ligne: l, k }; }
      }
    });
  }
  return best;
}
function poigneeProche(x, y) {
  let best = null, bd = 16;
  for (const h of poignees(R)) {
    const d = Math.min(Math.hypot(h.x - x, h.y - y), distSegment(x, y, { x: h.x0, y: h.y0 }, h) + 4);
    if (d < bd) { bd = d; best = h; }
  }
  return best;
}

// ---------- Tracé ----------
// Ajoute la station s au bout « geste.bout » de la ligne, ou revient en arrière si s est l'avant-dernière.
function etendre(g, s) {
  if (g.ferme) return;
  if (g.type === "nouvelle") {
    if (s.id === g.ids[0]) return;
    const l = R.creerLigne([g.ids[0], s.id]);
    if (!l) { g.ids = [s.id]; return; }
    Object.assign(g, { type: "prolonger", ligne: l, bout: "fin", cree: true });
    R.synchroniser(); majListe();
    return;
  }
  const l = g.ligne, st = l.stations, fin = g.bout === "fin";
  const bout = fin ? st[st.length - 1] : st[0], avant = fin ? st[st.length - 2] : st[1], autre = fin ? st[0] : st[st.length - 1];
  if (s.id === bout) return;
  if (s.id === avant) {
    if (st.length > 2) fin ? st.pop() : st.shift();
    else if (g.cree) { R.retirerLigne(l); Object.assign(g, { type: "nouvelle", ids: [s.id], ligne: null }); majListe(); return; }
    else return;
  } else if (s.id === autre) {
    if (st.length < 3) return;
    l.boucle = true; g.ferme = true;
  } else if (!st.includes(s.id)) {
    fin ? st.push(s.id) : st.unshift(s.id);
  } else return;
  R.sale = true; R.synchroniser(); majListe();
}

// ---------- Pointeur ----------
const pointeur = { x: -100, y: -100, dedans: false };
let geste = null;

canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  const x = e.clientX, y = e.clientY;
  pointeur.x = x; pointeur.y = y;
  const s = R.stationProche(x, y);
  if (etat.outil === "tracer") {
    const h = poigneeProche(x, y);
    if (h && !(s && Math.hypot(s.x - x, s.y - y) < R_STATION)) { memoriser(); geste = { type: "prolonger", ligne: h.ligne, bout: h.bout, avant: historique[historique.length - 1] }; }
    else if (s) {
      if (!R.couleurLibre()) { montrerAstuce("Les 8 couleurs sont prises : efface une ligne pour en tracer une nouvelle."); return; }
      memoriser(); geste = { type: "nouvelle", ids: [s.id], avant: historique[historique.length - 1] };
    } else {
      const sg = segmentProche(x, y);
      if (sg) { memoriser(); geste = { type: "inserer", ligne: sg.ligne, k: sg.k, avant: historique[historique.length - 1] }; }
    }
  } else if (etat.outil === "station") {
    if (s) { memoriser(); geste = { type: "deplacer", s, dx: s.x - x, dy: s.y - y }; canvas.classList.add("tient"); }
    else if (R.placeLibre(x, y, R_STATION * 2.6)) {
      memoriser();
      const n = R.versNorm(x, y);
      R.ajouterStation(n.u, n.v, etat.type);
    }
  } else if (etat.outil === "gomme") {
    if (s) { memoriser(); R.retirerStation(s); majListe(); }
    else {
      const sg = segmentProche(x, y, 12);
      if (sg) { memoriser(); R.retirerLigne(sg.ligne); majListe(); }
    }
  }
});

canvas.addEventListener("pointermove", (e) => {
  const x = e.clientX, y = e.clientY;
  pointeur.x = x; pointeur.y = y; pointeur.dedans = true;
  if (!geste) return;
  if (geste.type === "nouvelle" || geste.type === "prolonger") {
    const s = R.stationProche(x, y, R_STATION + 6);
    if (s) etendre(geste, s);
  } else if (geste.type === "inserer" && !geste.fait) {
    const s = R.stationProche(x, y, R_STATION + 6);
    const l = geste.ligne;
    if (s && !l.stations.includes(s.id)) {
      l.stations.splice(geste.k + 1, 0, s.id);
      geste.fait = true;
      R.sale = true; R.synchroniser(); majListe();
    }
  } else if (geste.type === "deplacer") {
    R.deplacerStation(geste.s, x + geste.dx, y + geste.dy);
    R.synchroniser();
  }
});

function finGeste() {
  if (geste && geste.avant !== undefined && geste.avant === R.instantane()) historique.pop(); // rien n'a changé
  geste = null;
  canvas.classList.remove("tient");
}
canvas.addEventListener("pointerup", finGeste);
canvas.addEventListener("pointercancel", finGeste);
canvas.addEventListener("pointerleave", () => { pointeur.dedans = false; });

// Traits pointillés du tracé en cours
function brouillon() {
  if (!geste) return null;
  const p = { x: pointeur.x, y: pointeur.y };
  if (geste.type === "nouvelle") {
    const s = R.station(geste.ids[0]);
    return s ? { couleur: R.couleurLibre() || "#ffffff", traits: [[s, p]] } : null;
  }
  if (geste.type === "prolonger" && !geste.ferme) {
    const st = geste.ligne.stations, s = R.station(geste.bout === "fin" ? st[st.length - 1] : st[0]);
    return s ? { couleur: geste.ligne.couleur, traits: [[s, p]] } : null;
  }
  if (geste.type === "inserer" && !geste.fait) {
    const st = geste.ligne.stations, a = R.station(st[geste.k]), b = R.station(st[(geste.k + 1) % st.length]);
    return a && b ? { couleur: geste.ligne.couleur, traits: [[a, p], [b, p]] } : null;
  }
  return null;
}

// ---------- Interface ----------
const ASTUCES = {
  tracer: "Glisse d'une station à l'autre pour tracer une ligne. Tire la barre au bout d'une ligne pour la prolonger, reviens en arrière pour la raccourcir, rejoins son départ pour la boucler. Tire une ligne existante jusqu'à une station pour l'y faire passer.",
  station: "Touche un endroit libre pour poser une station du type choisi dans le panneau. Fais glisser une station pour la déplacer.",
  gomme: "Touche une station pour la supprimer, ou une ligne pour la retirer. Annuler (Ctrl+Z) remet tout en place.",
};
let minuterieAstuce = 0;
function montrerAstuce(txt) {
  const a = $("astuce"); a.textContent = txt; a.style.opacity = 1;
  clearTimeout(minuterieAstuce);
  minuterieAstuce = setTimeout(() => { a.style.opacity = 0; }, 8000);
}
function choisirOutil(o) {
  etat.outil = o; canvas.dataset.outil = o;
  for (const b of $("outils").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.outil === o));
  montrerAstuce(ASTUCES[o]);
}
$("outils").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) choisirOutil(b.dataset.outil); });

$("situations").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) charger(b.dataset.situation); });
$("annuler").addEventListener("click", annuler);
$("effacer").addEventListener("click", () => {
  if (!R.lignes.length) return;
  memoriser(); R.lignes = []; R.sale = true; R.synchroniser(); majListe();
});

function segments(id, attr, f) {
  $(id).addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    for (const x of $(id).children) x.setAttribute("aria-pressed", String(x === b));
    f(b.dataset[attr], b);
  });
}
segments("types", "type", (t) => { etat.type = t; $("type-val").textContent = NOMS_TYPES[t]; if (etat.outil !== "station") choisirOutil("station"); });
segments("vitesses", "v", (v) => { etat.vitesse = Number(v); });

const aff = $("affluence");
const majAff = () => { R.params.affluence = Number(aff.value); $("affluence-val").textContent = `${Math.round(aff.value * 100)} %`; };
aff.addEventListener("input", majAff); majAff();

function interrupteur(id, f) {
  $(id).addEventListener("click", (e) => {
    const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
    e.currentTarget.setAttribute("aria-pressed", String(on));
    f(on);
  });
}
interrupteur("croissance", (on) => { R.params.croissance = on; R.prochaineStation = R.t + 4; });
interrupteur("pause", (on) => { etat.pause = on; });

$("replier").addEventListener("click", (e) => {
  const p = $("panneau"), replie = !p.classList.contains("replie");
  p.classList.toggle("replie", replie);
  e.currentTarget.setAttribute("aria-expanded", String(!replie));
  e.currentTarget.setAttribute("aria-label", replie ? "Déplier les réglages" : "Replier les réglages");
});
if (window.innerWidth < 700) $("replier").click();

// Liste des lignes : rames par ligne, suppression
const ICONES = {
  moins: `<svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 6h8"/></svg>`,
  plus: `<svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 6h8M6 2v8"/></svg>`,
  suppr: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>`,
  train: `<svg class="train" width="16" height="12" viewBox="0 0 16 12" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="1" y="1.5" width="14" height="7.5" rx="2"/><path d="M4 11h1M11 11h1"/></svg>`,
  boucle: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="5"/></svg>`,
};
let signature = "";
function majListe() {
  const sig = JSON.stringify(R.lignes.map((l) => [l.id, l.couleur, l.stations.length, l.rames, l.boucle]));
  if (sig === signature) return;
  signature = sig;
  $("nb-lignes").textContent = `${R.lignes.length} / 8`;
  const liste = $("liste");
  if (!R.lignes.length) { liste.innerHTML = `<p class="vide">Aucune ligne. Glisse d'une station à une autre pour en tracer une.</p>`; return; }
  liste.innerHTML = R.lignes.map((l, i) => `<div class="rang" style="--c:${l.couleur}" data-id="${l.id}">
    <span>Ligne ${i + 1} <small>${l.stations.length} stations</small>${l.boucle ? ICONES.boucle : ""}</span>
    ${ICONES.train}
    <button data-act="moins" aria-label="Retirer une rame">${ICONES.moins}</button>
    <output>${l.rames}</output>
    <button data-act="plus" aria-label="Ajouter une rame">${ICONES.plus}</button>
    <button data-act="suppr" aria-label="Supprimer la ligne">${ICONES.suppr}</button></div>`).join("");
}
$("liste").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const l = R.ligne(Number(b.closest(".rang").dataset.id)); if (!l) return;
  if (b.dataset.act === "suppr") { memoriser(); R.retirerLigne(l); }
  else { l.rames = Math.max(1, Math.min(5, l.rames + (b.dataset.act === "plus" ? 1 : -1))); R.synchroniser(); }
  majListe();
});

window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); annuler(); return; }
  const o = { 1: "tracer", 2: "station", 3: "gomme" }[e.key];
  if (o) choisirOutil(o);
  if (e.key === " ") { e.preventDefault(); $("pause").click(); }
});

// ---------- Rendu ----------
function dessiner() {
  const { W, H, dpr } = etat;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const survol = pointeur.dedans ? R.stationProche(pointeur.x, pointeur.y) : null;
  dessinerReseau(ctx, R, { poignees: etat.outil === "tracer", brouillon: brouillon(), survol, focus: geste && geste.ligne ? geste.ligne.id : null });
  if (etat.outil === "gomme" && pointeur.dedans && !survol) {
    const sg = segmentProche(pointeur.x, pointeur.y, 12);
    if (sg) {
      ctx.strokeStyle = "rgba(255, 61, 127, 0.9)"; ctx.lineWidth = 3; ctx.setLineDash([6, 6]);
      ctx.beginPath();
      for (const seg of R.geo.get(sg.ligne.id)) seg.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
}

function majStats() {
  $("st-arrives").textContent = R.stats.arrives;
  let n = 0; for (const s of R.stations) n += s.attente.length;
  for (const t of R.trains) n += t.passagers.length;
  $("st-attente").textContent = n;
  const r = R.stats.recents;
  $("st-trajet").textContent = r.length ? `${Math.round(r.reduce((a, b) => a + b.duree, 0) / r.length)} s` : "0 s";
}

// ---------- Boucle ----------
// Pas fixe de 1/60 s, au plus 60 images par seconde quelle que soit la fréquence de l'écran.
// La vitesse x2 ou x4 enchaîne plusieurs pas fixes par image : le comportement reste identique.
const PAS = 1 / 60;
let dernier = performance.now(), reserve = 0, cumul = 0, images = 0, nbStations = 0;
function boucle(now) {
  requestAnimationFrame(boucle);
  reserve += Math.min(0.25, (now - dernier) / 1000);
  dernier = now;
  if (reserve < PAS - 0.002) return;
  let pas = 0;
  while (reserve >= PAS - 0.002 && pas < 3) {
    if (!etat.pause) for (let k = 0; k < etat.vitesse; k++) R.pas(PAS);
    reserve -= PAS; pas++;
  }
  if (reserve > PAS || reserve < 0) reserve = 0;
  dessiner();
  if (R.stations.length !== nbStations) { nbStations = R.stations.length; majListe(); }
  cumul += pas * PAS; images++;
  if (cumul > 0.5) { $("fps").textContent = `${Math.round(images / cumul)} i/s`; cumul = 0; images = 0; majStats(); }
}

window.addEventListener("resize", redimensionner);
redimensionner();
charger("depart");
choisirOutil("tracer");
requestAnimationFrame(boucle);

window.metro = { R, charger };
