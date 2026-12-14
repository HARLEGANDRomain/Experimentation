// Socle commun des expériences de navigation (08 à 12) :
// boucle à 60 Hz en pas fixe, ressorts, défileur à inertie aimanté, glisser, thème clair/sombre, panneau de réglages.
import { dessinerFond } from "../fond.js";

export const PAS = 1 / 60;
export const reglages = { ralenti: 1, raideur: 1 };
export const mod = (a, n) => ((a % n) + n) % n;
// Écart le plus court sur une boucle de n éléments, dans [-n/2, n/2)
export const boucler = (d, n) => mod(d + n / 2, n) - n / 2;
export const lisse = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const melanger = (a, b, t) => a + (b - a) * t;
export const echapper = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export const ICONES = {
  soleil: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></svg>`,
  lune: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>`,
  fermer: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
  replier: `<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l4-4 4 4"/></svg>`,
  ouvrir: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>`,
  suivant: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`,
  precedent: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`,
  melanger: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h3c5 0 7 10 12 10h3M3 17h3c2 0 3.4-1.5 4.6-3.4M13.4 10.4C14.6 8.5 16 7 18 7h3M18 4l3 3-3 3M18 14l3 3-3 3"/></svg>`,
  souris: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 7v4"/></svg>`,
  main: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5M14 10.5V5.5a1.5 1.5 0 0 1 3 0V13M17 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.6-2.8L4 15a1.6 1.6 0 0 1 2.5-2L8 14.5"/></svg>`,
  clavier: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg>`,
};

// ---------- Thème ----------
const CLE_THEME = "experimentations-theme";
export function themeCourant() { return document.documentElement.dataset.theme === "clair" ? "clair" : "sombre"; }
function appliquerTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem(CLE_THEME, t); } catch {}
  window.dispatchEvent(new Event("theme"));
}
try { if (localStorage.getItem(CLE_THEME) === "clair") document.documentElement.dataset.theme = "clair"; } catch {}

// ---------- Ressort amorti (pas fixe) ----------
export class Ressort {
  constructor(x = 0, raideur = 170, amorti = 1) { this.x = x; this.v = 0; this.cible = x; this.k = raideur; this.z = amorti; }
  pas(dt) {
    const k = this.k * reglages.raideur, c = 2 * Math.sqrt(k) * this.z;
    this.v += (k * (this.cible - this.x) - c * this.v) * dt;
    this.x += this.v * dt;
  }
  fixer(x) { this.x = this.cible = x; this.v = 0; }
  get calme() { return Math.abs(this.cible - this.x) < 1e-3 && Math.abs(this.v) < 1e-3; }
}

// ---------- Défileur : position continue sur une boucle de n éléments ----------
// Glisser = la position suit le pointeur ; au lâcher, l'élan est projeté (inertie) puis arrondi à l'élément le plus proche,
// que l'on rejoint avec un ressort critique (aimant doux). La molette déplace la cible, arrondie après un court arrêt.
export class Defileur {
  constructor(n) {
    this.n = n; this.pos = 0; this.v = 0; this.cible = 0; this.glisse = false; this.attente = 0;
    this.aimant = 60; this.inertie = 0.32; this.amorti = 1;
  }
  pas(dt) {
    if (this.glisse) return;
    if (this.attente > 0 && (this.attente -= dt) <= 0) this.cible = Math.round(this.cible);
    const k = this.aimant * reglages.raideur, c = 2 * Math.sqrt(k) * this.amorti;
    this.v += (k * (this.cible - this.pos) - c * this.v) * dt;
    this.pos += this.v * dt;
  }
  saisir() { this.glisse = true; this.v = 0; }
  deplacer(d, vitesse) { this.pos += d; this.v = vitesse; this.cible = this.pos; }
  lacher() { this.glisse = false; this.cible = Math.round(this.pos + this.v * this.inertie); }
  molette(d) {
    // La cible ne s'éloigne jamais de plus de 3 éléments : la molette garde la main sans s'emballer.
    this.cible = Math.max(this.pos - 3, Math.min(this.pos + 3, this.cible + d));
    this.attente = 0.16;
  }
  aller(k) { this.cible = Math.round(this.cible) + k; this.attente = 0; }
  vers(i) { this.cible = Math.round(this.cible + boucler(i - this.cible, this.n)); this.attente = 0; }
  get index() { return mod(Math.round(this.pos), this.n); }
  get indexCible() { return mod(Math.round(this.cible), this.n); }
  decalage(i) { return boucler(i - this.pos, this.n); }
}

// ---------- Glisser au pointeur, avec mesure de la vitesse et distinction du clic ----------
export function suivrePointeur(el, { debut, mouvement, fin, clic }) {
  let actif = null;
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("button, a, input, .panneau")) return;
    actif = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, bouge: false, cible: e.target, traces: [[performance.now(), e.clientX, e.clientY]] };
  });
  window.addEventListener("pointermove", (e) => {
    if (!actif || e.pointerId !== actif.id) return;
    const dx = e.clientX - actif.x, dy = e.clientY - actif.y;
    if (!actif.bouge && Math.hypot(e.clientX - actif.x0, e.clientY - actif.y0) > 6) {
      actif.bouge = true; el.setPointerCapture?.(e.pointerId); debut?.(actif); document.body.classList.add("glisse");
    }
    actif.x = e.clientX; actif.y = e.clientY;
    const t = performance.now(); actif.traces.push([t, e.clientX, e.clientY]);
    while (actif.traces.length > 2 && t - actif.traces[0][0] > 90) actif.traces.shift();
    if (actif.bouge) {
      const [t0, x0, y0] = actif.traces[0], d = Math.max(16, t - t0) / 1000;
      mouvement?.(dx, dy, (e.clientX - x0) / d, (e.clientY - y0) / d);
    }
  });
  const finir = (e) => {
    if (!actif || e.pointerId !== actif.id) return;
    const a = actif; actif = null; document.body.classList.remove("glisse");
    if (a.bouge) {
      const t = performance.now(), [t0, x0, y0] = a.traces[0], d = Math.max(16, t - t0) / 1000;
      const recent = t - a.traces[a.traces.length - 1][0] < 60;
      fin?.(recent ? (a.x - x0) / d : 0, recent ? (a.y - y0) / d : 0);
    } else if (e.type === "pointerup") clic?.(a.cible, e);
  };
  window.addEventListener("pointerup", finir);
  window.addEventListener("pointercancel", finir);
}

// Molette normalisée en pixels (lignes et pages converties)
export function deltaMolette(e) {
  const f = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
  return { x: e.deltaX * f, y: e.deltaY * f };
}

// ---------- Démarrage d'une page : fond, thème, boucle à 60 Hz ----------
export function demarrer({ teinte, pas, dessiner, redimensionner }) {
  const fond = document.getElementById("fond");
  let L = 0, H = 0;
  function peindreFond() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    fond.width = Math.round(innerWidth * dpr); fond.height = Math.round(innerHeight * dpr);
    dessinerFond(fond, dpr, teinte, themeCourant());
  }
  function taille() {
    L = innerWidth; H = innerHeight;
    peindreFond(); redimensionner?.(L, H);
  }
  addEventListener("resize", taille);
  addEventListener("theme", peindreFond);
  taille();

  // Pas fixe de 1/60 s ; au plus 3 pas rattrapés par image ; rien n'est redessiné sans nouveau pas (écrans > 60 Hz).
  let dernier = performance.now(), reserve = 0;
  function image(t) {
    requestAnimationFrame(image);
    reserve += Math.min(0.1, (t - dernier) / 1000); dernier = t;
    let n = 0;
    while (reserve >= PAS - 0.002 && n < 3) { pas(PAS * reglages.ralenti); reserve -= PAS; n++; }
    if (reserve > PAS * 3) reserve = 0;
    if (n) dessiner();
  }
  requestAnimationFrame(image);
}

// ---------- Panneau de réglages ----------
// elements : [{ type: "segments", nom, options: [[valeur, libellé]], valeur, change }, { type: "curseur", nom, min, max, pas, valeur, format, change }, { type: "texte", html }]
export function creerPanneau(elements = []) {
  const p = document.createElement("section");
  p.className = "panneau verre"; p.id = "panneau";
  p.innerHTML = `<div class="entete"><strong>Réglages</strong>
      <button class="bouton-icone" id="theme" aria-label="Passer en mode clair">${ICONES.soleil}</button>
      <button class="bouton-icone" id="replier" aria-label="Replier les réglages" aria-expanded="true">${ICONES.replier}</button></div>
    <div class="corps"></div>`;
  const corps = p.querySelector(".corps");
  const communs = [
    { type: "segments", nom: "Vitesse des animations", options: [[1, "Normale"], [0.35, "Ralenti"], [0.1, "Très lent"]], valeur: 1, change: (v) => { reglages.ralenti = v; document.documentElement.style.setProperty("--ralenti", v); } },
    { type: "segments", nom: "Ressorts", options: [[0.45, "Souples"], [1, "Normaux"], [2.2, "Vifs"]], valeur: 1, change: (v) => (reglages.raideur = v) },
  ];
  for (const el of [...elements, ...communs]) corps.appendChild(construire(el));
  const bt = p.querySelector("#theme");
  const majTheme = () => {
    const clair = themeCourant() === "clair";
    bt.innerHTML = clair ? ICONES.lune : ICONES.soleil;
    bt.setAttribute("aria-label", clair ? "Passer en mode sombre" : "Passer en mode clair");
  };
  bt.addEventListener("click", () => { appliquerTheme(themeCourant() === "clair" ? "sombre" : "clair"); majTheme(); });
  majTheme();
  const rep = p.querySelector("#replier");
  rep.addEventListener("click", () => {
    const r = p.classList.toggle("replie");
    rep.setAttribute("aria-expanded", String(!r));
    rep.setAttribute("aria-label", r ? "Déplier les réglages" : "Replier les réglages");
  });
  rep.click(); // replié au départ : la navigation d'abord
  document.body.appendChild(p);
  return p;
}

function construire(el) {
  const d = document.createElement("div");
  if (el.type === "texte") { d.className = "astuce-panneau"; d.innerHTML = el.html; return d; }
  d.className = "ligne";
  if (el.type === "segments") {
    d.innerHTML = `<span class="ligne-tete">${el.nom}</span><div class="segments" style="grid-template-columns: repeat(${el.options.length}, 1fr)"></div>`;
    const seg = d.querySelector(".segments");
    for (const [v, lib] of el.options) {
      const b = document.createElement("button");
      b.textContent = lib; b.setAttribute("aria-pressed", String(v === el.valeur));
      b.addEventListener("click", () => {
        seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", "false"));
        b.setAttribute("aria-pressed", "true"); el.change(v);
      });
      seg.appendChild(b);
    }
  } else if (el.type === "curseur") {
    const f = el.format || ((v) => v);
    d.innerHTML = `<span class="ligne-tete">${el.nom}<output>${f(el.valeur)}</output></span><input type="range" min="${el.min}" max="${el.max}" step="${el.pas}" value="${el.valeur}" aria-label="${el.nom}">`;
    const inp = d.querySelector("input"), out = d.querySelector("output");
    const remplir = () => inp.style.setProperty("--rempli", ((inp.value - el.min) / (el.max - el.min)) * 100 + "%");
    inp.addEventListener("input", () => { const v = Number(inp.value); out.textContent = f(v); remplir(); el.change(v); });
    remplir();
  }
  return d;
}

// Découpe un texte en lettres (pour les animations lettre par lettre)
export function lettres(texte) {
  return [...texte].map((c, i) => `<span class="l" style="--i:${i}">${c === " " ? "&nbsp;" : echapper(c)}</span>`).join("");
}
