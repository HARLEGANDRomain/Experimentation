// 08 Liste de titres : les titres défilent en boucle à la verticale, le titre central est grand,
// les autres rétrécissent et s'estompent. Inertie au lâcher puis aimant doux sur le titre le plus proche.
import { PROJETS, visuel } from "../../commun/navigation/projets.js";
import { demarrer, Defileur, suivrePointeur, deltaMolette, creerPanneau, lettres, reglages, ICONES, echapper, lisse } from "../../commun/navigation/navigation.js";
import { ouvrirFiche, ficheOuverte } from "../../commun/navigation/fiche.js";

const TEINTE = "#ff5d73";
const N = PROJETS.length;
const $ = (id) => document.getElementById(id);
const liste = $("liste"), apercu = $("apercu"), rail = $("rail"), compteur = $("compteur");
const D = new Defileur(N);
const opts = { etalement: 1, flou: true };
let L = 0, H = 0, cy = 0, ecart = 100, x0 = 0, mobile = false;

// ---------- Construction ----------
const items = PROJETS.map((p, i) => {
  const el = document.createElement("div");
  el.className = "item"; el.setAttribute("role", "option"); el.dataset.i = i;
  el.innerHTML = `<span class="trait"></span><h2><span class="no">${p.num}</span><span class="mot">${lettres(p.nom)}</span></h2>
    <div class="sous"><b>${echapper(p.cat)}</b><span>${p.annee}</span></div>`;
  liste.appendChild(el);
  return { el, sous: el.querySelector(".sous"), trait: el.querySelector(".trait"), lettres: [...el.querySelectorAll(".l")] };
});
for (let k = 0; k < N; k++) { const b = document.createElement("b"); b.dataset.k = k; rail.appendChild(b); }
const repereRail = rail.querySelector("i"), traitsRail = [...rail.querySelectorAll("b")];
$("total").textContent = `/ ${String(N).padStart(2, "0")}`;
for (const col of compteur.querySelectorAll(".colonne")) col.innerHTML = Array.from({ length: 10 }, (_, k) => `<span>${k}</span>`).join("");
const colonnes = [...compteur.querySelectorAll(".colonne")];

$("aide").innerHTML = `<span>${ICONES.souris}Molette</span><span>${ICONES.main}Glisser</span><span>${ICONES.clavier}Haut, bas, Entrée</span>`;

creerPanneau([
  { type: "curseur", nom: "Inertie", min: 0, max: 0.8, pas: 0.02, valeur: D.inertie, format: (v) => v.toFixed(2) + " s", change: (v) => (D.inertie = v) },
  { type: "curseur", nom: "Aimant", min: 10, max: 200, pas: 5, valeur: D.aimant, format: (v) => Math.round(v), change: (v) => (D.aimant = v) },
  { type: "curseur", nom: "Étalement", min: 0.6, max: 1.6, pas: 0.05, valeur: 1, format: (v) => "× " + v.toFixed(2), change: (v) => { opts.etalement = v; taille(); } },
  { type: "segments", nom: "Lointains", options: [[true, "Flous"], [false, "Nets"]], valeur: true, change: (v) => (opts.flou = v) },
]);

// ---------- Mise en page ----------
function taille() {
  L = innerWidth; H = innerHeight; mobile = L < 760;
  cy = mobile ? H * 0.36 : H * 0.5;
  ecart = (mobile ? H * 0.105 : H * 0.15) * opts.etalement;
  x0 = mobile ? 22 : L * 0.075;
  const a = mobile ? { l: 16, t: H * 0.66, w: L - 32, h: H * 0.26 } : { l: L * 0.56, t: H * 0.2, w: L * 0.37, h: H * 0.6 };
  Object.assign(apercu.style, { left: a.l + "px", top: a.t + "px", width: a.w + "px", height: a.h + "px" });
  Object.assign(compteur.style, mobile ? { left: "auto", right: "18px", top: a.t - 48 + "px" } : { left: a.l + "px", right: "auto", top: a.t + a.h + 18 + "px" });
  Object.assign(rail.style, { left: (mobile ? 8 : L * 0.03) + "px", top: cy - H * 0.3 + "px", height: H * 0.6 + "px" });
  traitsRail.forEach((b, k) => (b.style.top = (k / N) * H * 0.6 + "px"));
  for (const it of items) it.h = it.el.offsetHeight;
}
document.fonts?.ready.then(taille);

// Position verticale d'un titre selon son écart au centre : les écarts sont plus grands près du centre
// (le titre central est plus haut), puis réguliers.
const yDe = (d) => Math.sign(d) * (ecart * Math.abs(d) + ecart * 0.42 * lisse(Math.min(1, Math.abs(d))));
const echelleDe = (a) => 0.42 + 0.58 * Math.exp(-a * a * 1.5);

// ---------- Aperçu : changement de visuel en rideau ----------
let indexAffiche = -1, sens = 1;
const EASE = "cubic-bezier(.2, .8, .2, 1)";
function changerApercu(i) {
  const premiere = indexAffiche < 0;
  indexAffiche = i;
  const c = document.createElement("div");
  c.className = "couche"; c.innerHTML = visuel(PROJETS[i], 0);
  apercu.appendChild(c);
  apercu.setAttribute("aria-label", `Ouvrir le projet ${PROJETS[i].nom}`);
  if (premiere) return;
  const t = 680 / reglages.ralenti;
  c.animate([{ clipPath: sens > 0 ? "inset(100% 0 0 0)" : "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: t, easing: EASE });
  c.firstElementChild.animate([{ transform: `translateY(${sens * 18}%) scale(1.25)` }, { transform: "none" }], { duration: t, easing: EASE });
  const anciennes = [...apercu.querySelectorAll(".couche")].slice(0, -1);
  for (const a of anciennes) {
    a.firstElementChild.animate([{ transform: "none" }, { transform: `translateY(${-sens * 12}%) scale(.92)` }], { duration: t, easing: EASE, fill: "forwards" });
  }
  // On garde au plus 3 couches empilées pendant un défilement rapide
  setTimeout(() => { const cs = apercu.querySelectorAll(".couche"); for (let k = 0; k < cs.length - 1; k++) if (cs[k] !== c && cs.length > 1) cs[k].remove(); }, t + 20);
  while (apercu.querySelectorAll(".couche").length > 3) apercu.querySelector(".couche").remove();
}

// Vague de lettres sur le titre qui devient central
let indexVague = -1;
function vague(i) {
  if (indexVague === i) return; indexVague = i;
  items[i].lettres.forEach((l, k) => l.animate(
    [{ transform: "translateY(0)" }, { transform: "translateY(-.14em) skewX(-6deg)", color: TEINTE, offset: 0.35 }, { transform: "translateY(0)" }],
    { duration: 620 / reglages.ralenti, delay: (k * 34) / reglages.ralenti, easing: "cubic-bezier(.3, .7, .3, 1)" }));
}

function majCompteur(i) {
  const s = String(i + 1).padStart(2, "0");
  colonnes.forEach((c, k) => (c.style.transform = `translateY(${-Number(s[k])}em)`));
}

// ---------- Entrées ----------
suivrePointeur($("scene"), {
  debut: () => D.saisir(),
  mouvement: (dx, dy, vx, vy) => D.deplacer(-dy / ecart, -vy / ecart),
  fin: () => D.lacher(),
  clic: (cible) => {
    if (cible.closest("#apercu")) return ouvrir();
    const it = cible.closest(".item");
    if (!it) return;
    const i = Number(it.dataset.i);
    if (i === D.index && Math.abs(D.decalage(i)) < 0.2) ouvrir(); else D.vers(i);
  },
});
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
  else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ouvrir(); }
});
function ouvrir() {
  D.cible = Math.round(D.cible);
  ouvrirFiche(apercu, PROJETS[D.indexCible], { rayon: 18 });
}

// ---------- Boucle ----------
demarrer({
  teinte: TEINTE,
  redimensionner: taille,
  pas: (dt) => D.pas(dt),
  dessiner() {
    const v = D.v;
    for (let i = 0; i < N; i++) {
      const d = D.decalage(i), a = Math.abs(d), it = items[i];
      if (a > 3.6) { it.el.style.opacity = 0; it.el.style.pointerEvents = "none"; continue; }
      it.el.style.pointerEvents = "";
      const s = echelleDe(a), y = cy + yDe(d);
      const h = it.h || 100;
      // Léger décalage horizontal selon la vitesse : les titres éloignés traînent un peu
      const traine = -v * 6 * Math.min(a, 2);
      it.el.style.transform = `translate3d(${x0 + traine + a * 6}px, ${y - (h * s) / 2}px, 0) scale(${s})`;
      it.el.style.opacity = Math.max(0, Math.min(1, 1.15 - a * 0.3)) * (a > 3 ? (3.6 - a) / 0.6 : 1);
      it.el.style.filter = opts.flou && a > 1.2 ? `blur(${Math.min(4, (a - 1.2) * 1.8).toFixed(2)}px)` : "";
      const p = lisse(1 - a * 1.6);
      it.sous.style.opacity = p; it.sous.style.transform = `translateY(${(1 - p) * -14}px)`;
      it.trait.style.width = `${p * 1.6}vw`;
      it.el.setAttribute("aria-selected", String(i === D.index));
    }
    const i = D.index;
    if (i !== indexAffiche) {
      sens = D.v >= 0 ? 1 : -1;
      changerApercu(i); majCompteur(i);
    }
    if (Math.abs(D.cible - D.pos) < 0.08 && Math.abs(v) < 0.4) vague(D.indexCible);
    else if (indexVague !== D.indexCible) indexVague = -1;
    // L'aperçu penche et glisse avec la vitesse de défilement
    const vv = Math.max(-6, Math.min(6, v));
    apercu.style.transform = `translateY(${-vv * 6}px) rotate(${vv * 0.6}deg) skewY(${vv * 0.5}deg)`;
    const r = (((D.pos % N) + N) % N) / N;
    repereRail.style.top = r * parseFloat(rail.style.height) + "px";
  },
});
