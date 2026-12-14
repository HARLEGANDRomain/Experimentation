// 11 Arc de cercle : les cartes glissent sur un cercle (ou une ellipse) dont on ne voit qu'une partie,
// dans les deux sens, en boucle. La carte au point le plus avancé de la courbe est la plus grande.
// Les réglages permettent de modeler la courbe : rayon, aplatissement, côté, espacement, orientation des cartes.
import { PROJETS, visuel } from "../../commun/navigation/projets.js";
import { demarrer, Defileur, suivrePointeur, deltaMolette, creerPanneau, reglages, ICONES, echapper } from "../../commun/navigation/navigation.js";
import { ouvrirFiche, ficheOuverte } from "../../commun/navigation/fiche.js";

const TEINTE = "#2fe0c8";
const N = PROJETS.length;
const $ = (id) => document.getElementById(id);
const D = new Defileur(N);
D.inertie = 0.38; D.aimant = 55;
const forme = { rayon: 0.85, aplatissement: 1, cote: 1, espacement: 1, orientation: 0, profondeur: 1, trace: true };
let L = 0, H = 0, cw = 300, ch = 180, cx = 0, cy = 0, rx = 500, ry = 500, xFocus = 0;

const cartes = PROJETS.map((p, i) => {
  const el = document.createElement("div");
  el.className = "carte"; el.dataset.i = i; el.style.background = p.couleur;
  el.setAttribute("role", "option"); el.setAttribute("aria-label", p.nom);
  el.innerHTML = visuel(p, i % 4);
  $("cartes").appendChild(el);
  return { el };
});
$("ouvrir").innerHTML = `${ICONES.ouvrir}Ouvrir le projet`;
$("aide").innerHTML = `<span>${ICONES.souris}Molette</span><span>${ICONES.main}Glisser</span><span>${ICONES.clavier}Haut, bas, Entrée</span>`;

creerPanneau([
  { type: "curseur", nom: "Rayon du cercle", min: 0.45, max: 3, pas: 0.05, valeur: 0.85, format: (v) => "× " + v.toFixed(2), change: (v) => { forme.rayon = v; taille(); } },
  { type: "curseur", nom: "Aplatissement", min: 0.35, max: 2, pas: 0.05, valeur: 1, format: (v) => (Math.abs(v - 1) < 0.03 ? "cercle" : v < 1 ? "ellipse large" : "ellipse haute"), change: (v) => { forme.aplatissement = v; taille(); } },
  { type: "curseur", nom: "Espacement", min: 0.6, max: 1.8, pas: 0.05, valeur: 1, format: (v) => "× " + v.toFixed(2), change: (v) => (forme.espacement = v) },
  { type: "curseur", nom: "Profondeur", min: 0, max: 1.6, pas: 0.05, valeur: 1, format: (v) => "× " + v.toFixed(2), change: (v) => (forme.profondeur = v) },
  { type: "segments", nom: "Côté de l'arc", options: [[1, "Droite"], [-1, "Gauche"]], valeur: 1, change: (v) => { forme.cote = v; taille(); } },
  { type: "segments", nom: "Cartes", options: [[0, "Droites"], [1, "Sur le cercle"], [0.5, "Mi-chemin"]], valeur: 0, change: (v) => (forme.orientation = v) },
  { type: "segments", nom: "Tracé", options: [[true, "Visible"], [false, "Caché"]], valeur: true, change: (v) => { forme.trace = v; $("trace").style.display = v ? "" : "none"; } },
  { type: "curseur", nom: "Inertie", min: 0, max: 0.9, pas: 0.02, valeur: D.inertie, format: (v) => v.toFixed(2) + " s", change: (v) => (D.inertie = v) },
]);

function taille() {
  L = innerWidth; H = innerHeight;
  cw = Math.max(200, Math.min(420, L * 0.24)); ch = Math.round(cw * 0.6);
  for (const c of cartes) { c.el.style.width = cw + "px"; c.el.style.height = ch + "px"; }
  ry = H * 0.62 * forme.rayon; rx = ry / forme.aplatissement;
  // Point le plus avancé de la courbe (là où se pose la carte choisie)
  xFocus = forme.cote > 0 ? L * 0.62 : L * 0.38;
  cy = H * 0.5;
  cx = xFocus + forme.cote * rx;
  const ell = $("cercle");
  ell.setAttribute("cx", cx); ell.setAttribute("cy", cy); ell.setAttribute("rx", rx); ell.setAttribute("ry", ry);
  $("repere").setAttribute("cx", xFocus - forme.cote * (cw * 0.5 + 23)); $("repere").setAttribute("cy", cy);
  const inf = $("infos");
  Object.assign(inf.style, forme.cote > 0 ? { left: "6vw", right: "auto", textAlign: "left", justifyItems: "start" } : { left: "auto", right: "6vw", textAlign: "right", justifyItems: "end" });
  inf.style.top = H * 0.5 - inf.offsetHeight / 2 + "px";
  if (L < 760) { Object.assign(inf.style, { left: "16px", right: "auto", top: "auto", bottom: "60px", textAlign: "left", justifyItems: "start" }); }
}

// Angle d'une carte selon son écart d : l'espacement est une longueur d'arc, il reste le même quel que soit le rayon.
const pasAngle = () => ((ch * 1.08 + 16) * forme.espacement) / ((rx + ry) / 2);
// ---------- Infos : le texte sort par le haut et le nouveau entre par le bas (ou l'inverse selon le sens) ----------
let indexInfos = -1;
const EASE = "cubic-bezier(.2, .8, .2, 1)";
function majInfos(i, sens) {
  const p = PROJETS[i];
  const valeurs = { "i-num": p.num, "i-titre": p.nom, "i-cat": `${p.cat} / ${p.annee}`, "i-resume": p.resume };
  if (indexInfos < 0) { for (const [id, v] of Object.entries(valeurs)) $(id).textContent = v; indexInfos = i; return; }
  indexInfos = i;
  Object.entries(valeurs).forEach(([id, v], k) => {
    const el = $(id), fen = el.parentElement;
    fen.querySelectorAll(".sortant").forEach((s) => s.remove());
    const vieux = el.cloneNode(true); vieux.removeAttribute("id"); vieux.classList.add("sortant");
    fen.appendChild(vieux);
    el.textContent = v;
    const t = 520 / reglages.ralenti, dl = (k * 45) / reglages.ralenti;
    vieux.animate([{ transform: "none", opacity: 1 }, { transform: `translateY(${-sens * 100}%)`, opacity: 0 }], { duration: t * 0.8, delay: dl, easing: EASE, fill: "both" }).finished.then(() => vieux.remove());
    el.animate([{ transform: `translateY(${sens * 100}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: t, delay: dl, easing: EASE, fill: "both" });
  });
  $("ouvrir").setAttribute("aria-label", `Ouvrir le projet ${p.nom}`);
}

// ---------- Entrées ----------
const pasPx = () => ch * 1.08 * forme.espacement;
suivrePointeur($("scene"), {
  debut: () => D.saisir(),
  mouvement: (dx, dy, vx, vy) => D.deplacer(-dy / pasPx(), -vy / pasPx()),
  fin: () => D.lacher(),
  clic: (cible) => {
    const c = cible.closest(".carte"); if (!c) return;
    const i = Number(c.dataset.i);
    if (i === D.index && Math.abs(D.decalage(i)) < 0.2) ouvrir(); else D.vers(i);
  },
});
$("ouvrir").addEventListener("click", () => ouvrir());
addEventListener("wheel", (e) => {
  if (ficheOuverte() || e.target.closest(".panneau")) return;
  e.preventDefault();
  const d = deltaMolette(e);
  D.molette((Math.abs(d.y) > Math.abs(d.x) ? d.y : d.x) / 110);
}, { passive: false });
addEventListener("keydown", (e) => {
  if (ficheOuverte() || e.target.closest?.(".panneau")) return;
  if (e.key === "ArrowDown") { e.preventDefault(); D.aller(1); }
  else if (e.key === "ArrowUp") { e.preventDefault(); D.aller(-1); }
  else if (e.key === "Enter") { e.preventDefault(); ouvrir(); }
});
function ouvrir() { const i = D.indexCible; D.vers(i); ouvrirFiche(cartes[i].el, PROJETS[i], { variante: i % 4, rayon: 16 }); }

// ---------- Boucle ----------
const crans = $("crans");
demarrer({
  teinte: TEINTE,
  redimensionner: taille,
  pas: (dt) => D.pas(dt),
  dessiner() {
    const pa = pasAngle();
    const maxAngle = Math.min(Math.PI * 0.92, (N / 2) * pa);
    let svgCrans = "";
    for (let i = 0; i < N; i++) {
      const c = cartes[i], d = D.decalage(i);
      const ang = d * pa; // angle parcouru depuis le point avancé
      // Arc à droite : centre du cercle à droite, la carte choisie à t = π ; arc à gauche : centre à gauche, t = 0.
      const t = forme.cote > 0 ? Math.PI - ang : ang;
      const x = cx + rx * Math.cos(t), y = cy + ry * Math.sin(t);
      const a = Math.abs(d);
      const s = 1 - forme.profondeur * 0.45 * (1 - Math.exp(-a * a * 0.6));
      const fondu = Math.max(0, Math.min(1, (maxAngle - Math.abs(ang)) / 0.35));
      const rot = forme.orientation * (-forme.cote * ang * 180 / Math.PI);
      c.el.style.transform = `translate3d(${x - cw / 2}px, ${y - ch / 2}px, 0) rotate(${rot}deg) scale(${Math.max(0.1, s)})`;
      c.el.style.opacity = fondu;
      c.el.style.pointerEvents = fondu > 0.3 ? "" : "none";
      c.el.style.zIndex = Math.round(100 - a * 10);
      c.el.setAttribute("aria-selected", String(i === D.index));
      if (forme.trace && fondu > 0) {
        const ux = x - cx, uy = y - cy, n = Math.hypot(ux, uy) || 1, r0 = (cw * s) / 2 + 16, r1 = r0 + 14;
        svgCrans += `<line class="cran" x1="${x + (ux / n) * r0}" y1="${y + (uy / n) * r0}" x2="${x + (ux / n) * r1}" y2="${y + (uy / n) * r1}" opacity="${fondu}"/>`;
      }
    }
    crans.innerHTML = svgCrans;
    const i = D.index;
    if (i !== indexInfos) majInfos(i, D.v >= 0 ? 1 : -1);
  },
});
