import { experiences, types } from "../experiences.js";
import { creerApercu } from "./apercus.js";
import { creerGrille } from "./grille.js";
import { creerMobile } from "./mobile.js";
import { TELEPHONE } from "../commun/ecran.js";

const $ = (id) => document.getElementById(id);
const liste = [...experiences].sort((a, b) => a.date.localeCompare(b.date));
const num = (i) => String(i + 1).padStart(2, "0");
const mobile = () => TELEPHONE.matches;
const dateFr = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });

// ---------- Bandeau qui défile sur la scène ----------
// Quatre lignes de mots propres à l'expérience choisie (numéro, titre, tags, mots-clés), dans un ordre différent par ligne.
function remplirBandeau(e, i, bandeau = $("defile"), tours = 4) {
  const mots = [num(i), e.titre, ...e.tags, ...(e.mots || [])];
  bandeau.querySelectorAll("span").forEach((span, k) => {
    const d = (k * 3) % mots.length, ligne = [...mots.slice(d), ...mots.slice(0, d)];
    span.textContent = (ligne.join("  /  ") + "  /  ").repeat(tours);
  });
}

// ---------- Vignettes dessinées des cartes (format paysage) ----------
function alea(g) { let s = g; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const GLYPHES = {
  murmuration() {
    const r = alea(7); let o = "";
    for (let i = 0; i < 90; i++) {
      const t = i / 90 * Math.PI * 2;
      const x = 200 + Math.sin(t) * 70 + (r() - 0.5) * 20, y = 52 + Math.sin(2 * t) * 22 + (r() - 0.5) * 12;
      const s = 1.3 + r() * 1.6;
      o += `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(Math.cos(t) * 30).toFixed(0)}) scale(${s.toFixed(2)})" d="M-3 -1L0 .6L3 -1L0 .2z"/>`;
    }
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
<g fill="rgba(241,237,230,.85)">${o}</g></svg>`;
  },
  toile() {
    let ray = "", spi = "";
    const cx = 215, cy = 58, n = 16;
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; ray += `M${cx} ${cy}L${(cx + Math.cos(a) * 90).toFixed(1)} ${(cy + Math.sin(a) * 90).toFixed(1)}`; }
    for (let j = 1; j < 10; j++) {
      const R = 6 + j * 7.5; let d = "";
      for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2; d += (k ? "L" : "M") + (cx + Math.cos(a) * R).toFixed(1) + " " + (cy + Math.sin(a) * R).toFixed(1); }
      spi += d;
    }
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <path d="${ray}" stroke="rgba(222,232,244,.7)" stroke-width=".8" fill="none"/>
      <path d="${spi}" stroke="rgba(244,236,220,.5)" stroke-width=".7" fill="none"/>
      <g transform="translate(${cx} ${cy})"><ellipse cx="0" cy="6" rx="5" ry="6" fill="#5a3a1f"/><ellipse cx="0" cy="-3" rx="3.4" ry="3" fill="#2b1d12"/>
      <path d="M-2-3L-10-9M-2-2L-11-1M-2 0L-10 7M-2 1L-8 12M2-3L10-9M2-2L11-1M2 0L10 7M2 1L8 12" stroke="#2b1d12" stroke-width="1.2"/></g></svg>`;
  },
  metro() {
    const L = [["#ff4b5c", "M120 30H175L205 60H290"], ["#25c4e8", "M200 5V40L180 60V115"], ["#ffd84a", "M290 20L250 60V95L230 115"]];
    const st = [[175, 30], [205, 60], [250, 60], [180, 60], [200, 22], [250, 95]];
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      ${L.map(([c, d]) => `<path d="${d}" stroke="#15161b" stroke-width="9" fill="none" stroke-linejoin="round"/><path d="${d}" stroke="${c}" stroke-width="6" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`).join("")}
      ${st.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#15161b" stroke="#f3f4f0" stroke-width="2"/>`).join("")}</svg>`;
  },
  ascii() {
    // Une sphère en caractères, de plus en plus dense vers la lumière
    const rampe = " .:-=+*x#%@"; let o = "";
    for (let j = 0; j < 9; j++) for (let i = 0; i < 22; i++) {
      const x = (i - 10.5) / 10, y = (j - 4) / 4.4, d = x * x + y * y;
      if (d >= 1) continue;
      const z = Math.sqrt(1 - d), l = Math.max(0, -0.5 * x - 0.55 * y + 0.67 * z);
      const c = rampe[Math.min(rampe.length - 1, 1 + Math.floor(l * (rampe.length - 1)))];
      o += `<text x="${150 + i * 6.4}" y="${17 + j * 11}">${c === "&" ? "&amp;" : c}</text>`;
    }
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <g fill="rgba(109,255,179,.9)" font-family="JetBrains Mono, Consolas, monospace" font-weight="700" font-size="10.5">${o}</g></svg>`;
  },
  morphing() {
    // Un cercle qui devient une étoile : points répartis sur le tracé, de plus en plus étoilés vers la droite
    let o = "";
    const n = 44;
    for (const [cx, m, a] of [[130, 0, .35], [190, .5, .6], [250, 1, .95]]) {
      for (let i = 0; i < n; i++) {
        const t = i / n * Math.PI * 2 - Math.PI / 2, k = (i % (n / 5)) / (n / 5);
        const etoile = 1 - Math.abs(k - 0.5) * 2, r = 30 * (1 - m) + m * (13 + 19 * (1 - etoile) ** 1.6);
        o += `<rect x="${(cx + Math.cos(t + Math.PI / 2 * 0) * r - 1.1).toFixed(1)}" y="${(60 + Math.sin(t) * r - 1.1).toFixed(1)}" width="2.2" height="2.2" opacity="${a}"/>`;
      }
    }
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <g fill="rgba(255,122,198,.95)">${o}</g></svg>`;
  },
  metaballs() {
    // Trois gouttes (cercle, carré, étoile) qui se rejoignent : flou puis seuil (filtre « goo »)
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs><filter id="goo-metaballs" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="7"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11"/></filter></defs>
      <g fill="rgba(255,201,74,.95)" filter="url(#goo-metaballs)">
        <circle cx="150" cy="62" r="24"/><rect x="183" y="30" width="38" height="38" transform="rotate(14 202 49)"/>
        <circle cx="236" cy="82" r="17"/><circle cx="268" cy="44" r="11"/><circle cx="112" cy="40" r="9"/>
      </g></svg>`;
  },
  blob() {
    // Un blob : une masse qui s'ouvre en éventail et des veines qui filent vers deux tas d'avoine
    const veines = "M150 64C176 58 196 40 228 30M150 64C182 72 214 86 252 92M205 80C214 66 222 58 238 56M184 50C190 40 196 34 204 30";
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs><filter id="goo-blob" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="3"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"/></filter></defs>
      <g fill="rgba(247,230,65,.95)" stroke="rgba(247,230,65,.95)" filter="url(#goo-blob)">
        <path d="${veines}" fill="none" stroke-width="4" stroke-linecap="round"/>
        <circle cx="146" cy="64" r="20"/><circle cx="128" cy="52" r="12"/><circle cx="132" cy="80" r="11"/>
        <circle cx="230" cy="30" r="9"/><circle cx="254" cy="92" r="10"/>
      </g>
      <g fill="#ece2c6"><ellipse cx="232" cy="28" rx="3.4" ry="2.2" transform="rotate(-20 232 28)"/><ellipse cx="256" cy="94" rx="3.4" ry="2.2" transform="rotate(25 256 94)"/></g></svg>`;
  },
  // Expériences de navigation : un croquis de chaque disposition, dans la teinte du projet
  liste() {
    const t = [[22, 13, .35], [44, 20, .6], [70, 30, 1], [96, 20, .6], [116, 13, .35]];
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <g fill="rgba(255,93,115,.95)">${t.map(([y, h, a]) => `<rect x="${130 + (30 - h) * 1.2}" y="${y - h / 2}" width="${h * 4.6}" height="${h * 0.62}" rx="2" opacity="${a}"/>`).join("")}
      <rect x="122" y="66" width="5" height="3"/></g></svg>`;
  },
  defile() {
    const l = [10, 12, 16, 46, 16, 12, 10];
    let x = 132, o = "";
    for (const [k, w] of l.entries()) { o += `<rect x="${x}" y="22" width="${w}" height="76" rx="2" opacity="${k === 3 ? 1 : .45}"/>`; x += w + 4; }
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><g fill="rgba(61,139,255,.95)">${o}</g></svg>`;
  },
  planche() {
    const r = alea(5); let o = "";
    for (let i = 0; i < 9; i++) o += `<rect x="${(120 + r() * 150).toFixed(0)}" y="${(8 + r() * 86).toFixed(0)}" width="28" height="17" rx="3" opacity=".4"/>`;
    o += `<rect x="186" y="40" width="30" height="18" rx="3" opacity=".75"/><rect x="214" y="58" width="30" height="18" rx="3" opacity=".75"/><rect x="194" y="48" width="38" height="23" rx="3" stroke="#fff" stroke-width="1.2"/>`;
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><g fill="rgba(143,209,79,.95)">${o}</g></svg>`;
  },
  arc() {
    let o = "";
    for (let d = -2; d <= 2; d++) {
      const a = d * 0.42, s = 1 - 0.18 * Math.abs(d), x = 290 - 90 * Math.cos(a), y = 60 + 90 * Math.sin(a);
      o += `<rect x="${(x - 20 * s).toFixed(1)}" y="${(y - 12 * s).toFixed(1)}" width="${(40 * s).toFixed(1)}" height="${(24 * s).toFixed(1)}" rx="3" opacity="${d ? .5 : 1}"/>`;
    }
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <circle cx="290" cy="60" r="112" fill="none" stroke="rgba(47,224,200,.45)" stroke-dasharray="1 5" stroke-linecap="round"/><g fill="rgba(47,224,200,.95)">${o}</g></svg>`;
  },
  bento() {
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><g fill="rgba(124,108,255,.95)">
      <rect x="132" y="14" width="44" height="58" rx="3" opacity=".5"/><rect x="132" y="76" width="44" height="30" rx="3" opacity=".5"/>
      <rect x="180" y="14" width="66" height="44" rx="3"/><rect x="250" y="14" width="34" height="44" rx="3" opacity=".5"/>
      <rect x="180" y="62" width="36" height="44" rx="3" opacity=".5"/><rect x="220" y="62" width="64" height="44" rx="3" opacity=".5"/></g></svg>`;
  },
  teles() {
    // Des télés pendues à un seul point
    const T = [[196, 44, 40, 30, -8, "#8fc2ee"], [236, 50, 34, 26, 9, "#f2efe6"], [168, 70, 32, 24, 10, "#d9bd58"], [210, 80, 42, 31, 3, "#cfe6df"], [250, 84, 30, 22, -12, "#3a3ff0"], [186, 104, 30, 22, -7, "#ff9a55"], [228, 108, 28, 21, 8, "#f2efe6"]];
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <circle cx="212" cy="66" r="62" fill="rgba(242,239,230,.22)"/>
      <path d="${T.map(([x, y]) => `M212 0Q${(212 + x) / 2 + (x - 212) * .2} ${y * .4} ${x} ${y}`).join("")}" stroke="#08080a" stroke-width="1.6" fill="none"/>
      ${T.map(([x, y, w, h, a, c]) => `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="3" fill="#17171a" stroke="rgba(242,239,230,.5)" stroke-width=".8"/><rect x="${-w * .4}" y="${-h * .39}" width="${w * .8}" height="${h * .7}" rx="3" fill="${c}"/></g>`).join("")}</svg>`;
  },
  topographie() {
    // Un massif : des courbes emboîtées, une maîtresse plus forte de temps en temps
    let fines = "", fortes = "";
    for (let k = 0; k < 11; k++) {
      const R = 7 + k * 8.5; let d = "";
      for (let i = 0; i < 72; i++) {
        const a = i / 72 * Math.PI * 2, r = R * (1 + (0.2 * Math.sin(2 * a + 0.6) + 0.13 * Math.sin(3 * a + k * 0.12) + 0.05 * Math.sin(7 * a + k * 0.3)) * (1 - k * 0.035));
        d += `${i ? "L" : "M"}${(214 + k * 1.5 + Math.cos(a) * r * 1.25).toFixed(1)} ${(52 + Math.sin(a) * r * 0.8).toFixed(1)}`;
      }
      if (k % 4 === 2) fortes += d + "z"; else fines += d + "z";
    }
    return `<svg viewBox="0 0 300 120" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><g fill="none" stroke-linejoin="round">
      <path d="${fines}" stroke="rgba(243,241,234,.6)" stroke-width=".8"/><path d="${fortes}" stroke="#e8833a" stroke-width="2"/></g><path d="M214 46l5 8.500h-10z" fill="#f3f1ea"/></svg>`;
  },
};
// ---------- Grille de cartes ----------
// Les emplacements verrouillés gardent leur place dans la séquence, après les expériences.
const CADENAS = `<svg width="15" height="17" viewBox="0 0 22 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="3" y="10" width="16" height="12" rx="2"/><path d="M7 10V7a4 4 0 0 1 8 0v3"/></svg>`;
// Pour l'instant, la grille compte 20 emplacements : les expériences, puis des emplacements verrouillés.
const TOTAL = 20;
const nbVerrous = liste.length ? Math.max(0, TOTAL - liste.length) : 0;
// Chaque entrée garde son numéro global (id) : la carte 08 reste « 08 » quel que soit le filtre.
const toutes = [
  ...liste.map((e, i) => ({ id: i, dispo: true, label: `${num(i)}, ${e.titre}` })),
  ...Array.from({ length: nbVerrous }, (_, j) => ({ id: liste.length + j, dispo: false, label: `${num(liste.length + j)}, emplacement verrouillé, bientôt disponible` })),
];
const echapper = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
toutes.forEach((en) => (en.html = contenuCarte(en, en.id)));
function contenuCarte(en, k) {
  if (!en.dispo) return `<div class="forme"><span class="no">${num(k)}</span><div class="texte"><b>${CADENAS}Verrouillé</b><small>Bientôt</small></div></div>`;
  const e = liste[k];
  return `<div class="forme" style="--c:${e.couleur || "var(--accent)"}"><div class="vign" style="background:${e.vignette}">${GLYPHES[e.slug] ? GLYPHES[e.slug]() : ""}</div><div class="degrade"></div>
    <span class="no">${num(k)}</span><div class="texte"><b>${echapper(e.titre)}</b><small>${echapper(e.tags.slice(0, 2).join(" / "))}</small></div></div>`;
}

// ---------- Filtres par type ----------
// Types d'une expérience : une clé ou une liste de clés (champ `type` d'experiences.js).
const typesDe = (e) => [].concat(e.type || []);
// Chaque type du registre devient un filtre, dans l'ordre du registre, même sans projet pour l'instant.
const filtres = [
  { cle: "tout", nom: "Tout", icone: `<path d="M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z"/>`, nb: liste.length },
  ...Object.entries(types).map(([cle, t]) => ({ cle, nom: t.nom, icone: t.icone, nb: liste.filter((e) => typesDe(e).includes(cle)).length })),
];
const svgIcone = (icone, t) => `<svg width="${t}" height="${t}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icone}</svg>`;
// Chaque filtre a, lui aussi, ses 20 emplacements : ses expériences, puis des emplacements
// verrouillés marqués de l'icône du type (une place réservée aux prochains projets de ce type).
const fictifs = new Map(); // id d'emplacement -> filtre
const parFiltre = new Map([["tout", toutes]]);
for (const f of filtres.slice(1)) {
  const siens = toutes.filter((en) => en.dispo && typesDe(liste[en.id]).includes(f.cle));
  const places = Array.from({ length: Math.max(0, TOTAL - siens.length) }, (_, j) => {
    const id = `${f.cle}-${j}`;
    fictifs.set(id, f);
    return { id, dispo: false, label: `Emplacement verrouillé, prochain projet : ${f.nom.toLowerCase()}`,
      html: `<div class="forme"><span class="no">${svgIcone(f.icone, 20)}</span><div class="texte"><b>${CADENAS}Verrouillé</b><small>Bientôt / ${echapper(f.nom)}</small></div></div>` };
  });
  parFiltre.set(f.cle, [...siens, ...places]);
}
const entreesPour = (cle) => parFiltre.get(cle) || toutes;
let filtre = "tout";
try { const f = localStorage.getItem("accueil-filtre"); if (filtres.some((x) => x.cle === f)) filtre = f; } catch {}

// Case décorative qui complète la dernière rangée d'un tour (marque de la boucle).
const JONCTION = `<div class="forme"><svg viewBox="0 0 30 30" aria-hidden="true"><path d="M3 24L13 4h6L9 24z"/><path d="M15 24L25 4h3L18 24z"/></svg></div>`;

const zone = $("grille");
let grille = null;
if (!toutes.length) {
  const v = document.createElement("p");
  v.className = "grille-vide"; v.textContent = "Aucune expérience pour le moment";
  zone.append(v);
  $("grille-aide").hidden = true;
} else {
  grille = creerGrille({
    zone, piste: $("piste"), entrees: entreesPour(filtre), jonction: JONCTION,
    ouvrir: (k) => ouvrir(k),
    choisir: (k) => choisir(k),
    survol: (k, el) => {
      clearTimeout(attenteSurvol);
      if (k == null) { cacherFiche(); return; }
      montrerFiche(k, el);
      if (liste[k] && k !== courant) attenteSurvol = setTimeout(() => choisir(k), 260);
    },
    // Au toucher, l'aperçu suit la carte disponible la plus proche du centre quand la grille s'arrête.
    repos: (k) => { if (window.matchMedia("(hover: none)").matches) choisir(k); },
  });
}
let attenteSurvol = 0;

// Barre de filtres : un bouton par type, un témoin dans la teinte choisie qui glisse vers le filtre actif.
const barre = $("filtres");
const temoin = barre.querySelector(".temoin");
if (filtres.length > 1 && grille) {
  for (const f of filtres) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "filtre"; b.dataset.cle = f.cle;
    const nb = String(f.nb).padStart(2, "0");
    b.innerHTML = `${svgIcone(f.icone, 20)}<small aria-hidden="true">${nb}</small><span class="nom"></span>`;
    b.querySelector(".nom").textContent = f.nom;
    b.querySelector(".nom").insertAdjacentHTML("beforeend", `<small>${nb}</small>`);
    b.setAttribute("aria-label", `${f.nom}, ${f.nb} projet${f.nb > 1 ? "s" : ""}`);
    b.addEventListener("click", () => filtrer(f.cle));
    barre.append(b);
  }
  // Flèches haut et bas pour passer d'un onglet de filtre à l'autre.
  barre.addEventListener("keydown", (ev) => {
    if (ev.key !== "ArrowUp" && ev.key !== "ArrowDown") return;
    const bs = [...barre.querySelectorAll(".filtre")], i = bs.indexOf(document.activeElement);
    if (i < 0) return;
    ev.preventDefault();
    bs[(i + (ev.key === "ArrowDown" ? 1 : bs.length - 1)) % bs.length].focus();
  });
  marquerFiltre(false);
  new ResizeObserver(() => marquerFiltre(false)).observe(barre);
} else {
  barre.hidden = true;
  document.body.classList.add("sans-filtres");
  filtre = "tout";
}
function marquerFiltre(anime) {
  let actif = null;
  for (const b of barre.querySelectorAll(".filtre")) {
    const oui = b.dataset.cle === filtre;
    b.setAttribute("aria-pressed", String(oui));
    if (oui) actif = b;
  }
  if (!actif) return;
  temoin.classList.toggle("instant", !anime);
  temoin.style.height = actif.offsetHeight + "px";
  temoin.style.transform = `translateY(${actif.offsetTop}px)`;
  if (anime) {
    // Le nom du filtre choisi sort un instant à côté de l'onglet (utile au toucher, sans survol).
    clearTimeout(attenteAnnonce);
    barre.querySelectorAll(".annonce").forEach((b) => b.classList.remove("annonce"));
    actif.classList.add("annonce");
    attenteAnnonce = setTimeout(() => actif.classList.remove("annonce"), 1300);
  }
}
let attenteAnnonce = 0;
function filtrer(cle) {
  if (cle === filtre || !grille) return;
  filtre = cle;
  try { localStorage.setItem("accueil-filtre", cle); } catch {}
  marquerFiltre(true);
  grille.remplacer(entreesPour(cle));
  // L'expérience affichée reste si elle fait partie du filtre, sinon la première du filtre prend sa place.
  if (!grille.contient(courant)) {
    const premiere = entreesPour(cle).find((en) => en.dispo);
    if (premiere) setTimeout(() => choisir(premiere.id), 180);
  }
  const f = filtres.find((x) => x.cle === cle);
  $("filtres-etat").textContent = cle === "tout" ? `Toutes les expériences, ${liste.length}` : `${f.nom}, ${f.nb} projet${f.nb > 1 ? "s" : ""}`;
}

// Ouvrir une expérience en gardant de quoi revenir au même endroit de la grille.
function ouvrir(k) {
  const e = liste[k];
  if (!e) return;
  try { sessionStorage.setItem("accueil-retour", JSON.stringify({ centre: grille ? grille.position() : 0, k })); } catch {}
  location.href = lien(e);
}
$("lancer").addEventListener("click", (ev) => { if (courant >= 0) { ev.preventDefault(); ouvrir(courant); } });

function lien(e) { return `experiences/${e.slug}/index.html`; }

// ---------- Fiche ----------
const fiche = $("fiche");
function remplirFiche(i, fiche = $("fiche")) {
  const e = liste[i];
  if (fictifs.has(i)) {
    const f = fictifs.get(i);
    fiche.style.setProperty("--c", "rgba(255,255,255,.3)");
    fiche.innerHTML = `<h3>Verrouillé</h3><p></p>`;
    fiche.querySelector("p").textContent = `Emplacement réservé. Un prochain projet de la catégorie ${f.nom.toLowerCase()} viendra ici.`;
    return;
  }
  if (!e) {
    fiche.style.setProperty("--c", "rgba(255,255,255,.3)");
    fiche.innerHTML = `<h3></h3><p>Emplacement verrouillé. Une prochaine expérience viendra ici.</p>`;
    fiche.querySelector("h3").textContent = `${num(i)}  Verrouillé`;
    return;
  }
  fiche.style.setProperty("--c", e.couleur || "var(--accent)");
  fiche.innerHTML = `<h3></h3><p></p><dl></dl>`;
  fiche.querySelector("h3").textContent = `${num(i)}  ${e.titre}`;
  fiche.querySelector("p").textContent = e.tags.join(" / ");
  const dl = fiche.querySelector("dl");
  const nomsTypes = typesDe(e).map((t) => types[t]?.nom).filter(Boolean).join(", ");
  for (const [k, v] of [["Ajoutée le", dateFr.format(new Date(e.date))], ...(nomsTypes ? [["Type", nomsTypes]] : []), ...(e.fiche || [])]) {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = k; dd.textContent = v; dl.append(dt, dd);
  }
}
function montrerFiche(i, el) {
  if (mobile()) return;
  remplirFiche(i);
  const r = el.getBoundingClientRect(), h = fiche.offsetHeight || 200;
  fiche.style.left = Math.max(16, r.left - 340) + "px";
  fiche.style.top = Math.min(window.innerHeight - h - 16, Math.max(16, r.top + r.height / 2 - h / 2)) + "px";
  fiche.classList.add("visible");
}
function cacherFiche() { if (!mobile()) fiche.classList.remove("visible"); }

// ---------- Sélection ----------
let courant = -1, apercu = null;
// Le bandeau de mots passe entre les deux : fond, bandeau, éléments de l'aperçu.
const canvas = $("apercu"), fondApercu = $("apercu-fond");

function choisir(i, sansEffet) {
  if (i === courant || !liste[i]) return;
  courant = i;
  const e = liste[i];
  grille?.marquer(i);
  document.body.style.setProperty("--sel", e.couleur || "var(--accent)");
  $("titre").textContent = e.titre;
  $("resume").textContent = e.resume;
  $("numero").textContent = num(i);
  remplirBandeau(e, i);
  $("compteur").textContent = `${num(i)} / ${num(liste.length - 1)}`;
  $("puces").innerHTML = "";
  for (const t of e.tags) { const s = document.createElement("span"); s.textContent = t; $("puces").append(s); }
  $("lancer").href = lien(e);
  if (!sansEffet) {
    const b = $("balayage"); b.classList.remove("actif"); void b.offsetWidth; b.classList.add("actif");
    setTimeout(() => brancher(e), 280);
  } else brancher(e);
}

function brancher(e) {
  if (mobile()) { apercu = null; return; } // sur téléphone, accueil/mobile.js gère son propre aperçu
  apercu = creerApercu(e.slug, canvas, fondApercu);
  if (apercu) taille();
  else for (const c of [canvas, fondApercu]) c.getContext("2d").clearRect(0, 0, c.width, c.height);
}

function taille() {
  const r = canvas.getBoundingClientRect();
  if (apercu && r.width > 0) apercu.redimensionner(r.width, r.height, Math.min(devicePixelRatio || 1, 2));
}
new ResizeObserver(() => taille()).observe(canvas);

// À l'arrivée, toujours la première expérience ; seul un retour depuis une expérience garde la sienne.
let depart = 0, retour = null;
try { retour = JSON.parse(sessionStorage.getItem("accueil-retour")); sessionStorage.removeItem("accueil-retour"); } catch {}
if (retour && liste[retour.k]) depart = retour.k;
if (grille && !grille.contient(depart)) depart = entreesPour(filtre).find((en) => en.dispo)?.id ?? depart;
if (liste.length) choisir(depart, true);
else { $("titre").textContent = "Bientôt"; $("lancer").hidden = true; }
if (grille) {
  // Retour depuis une expérience : même position de grille, focus sur la carte d'origine.
  if (retour && liste[retour.k] && grille.contient(retour.k)) { if (Number.isFinite(retour.centre)) grille.centrer(retour.centre); else grille.debut(); grille.focaliserEntree(retour.k); }
  else grille.debut();
}
// ---------- Accueil sur téléphone ----------
// Même liste, mêmes filtres, mais une autre interface (accueil/mobile.js). On passe de l'une à l'autre
// si la fenêtre change de taille, en gardant l'expérience choisie et le filtre.
let vue = null;
function basculer() {
  if (!liste.length) return;
  if (mobile()) {
    apercu = null;
    vue ??= creerMobile({
      racine: $("mobile"), liste, num, filtres, svgIcone, ouvrir,
      idsPour: (cle) => entreesPour(cle).filter((en) => en.dispo).map((en) => en.id),
      motsBandeau: (i, bandeau) => remplirBandeau(liste[i], i, bandeau, 2),
      remplirDetails: (el, i) => remplirFiche(i, el),
    });
    vue.montrer(courant, filtre);
  } else if (vue) {
    const k = vue.courant;
    vue.cacher();
    filtrer(vue.filtre);
    if (k !== courant) choisir(k, true); else brancher(liste[k]);
    document.body.style.setProperty("--sel", liste[k].couleur || "var(--accent)");
  }
}
TELEPHONE.addEventListener("change", basculer);
if (mobile()) {
  // Derrière le message d'entrée, la molette attend : elle arrive en roulant une fois qu'il est fermé.
  basculer();
  const avert = $("avertissement");
  if (avert?.open) avert.addEventListener("close", () => { if (mobile()) vue?.montrer(vue.courant, vue.filtre); }, { once: true });
}

// Page restaurée depuis le cache du navigateur : on oublie un éventuel geste en cours.
window.addEventListener("pageshow", (ev) => { if (ev.persisted) { grille?.relacher(); try { sessionStorage.removeItem("accueil-retour"); } catch {} } });

// ---------- Boucle à 60 Hz, pas fixe ----------
const PAS = 1 / 60;
let dernier = performance.now(), reserve = 0;
function boucle(now) {
  requestAnimationFrame(boucle);
  reserve += Math.min(0.25, (now - dernier) / 1000);
  dernier = now;
  if (reserve < PAS - 0.002) return;
  const tel = vue && mobile();
  let n = 0;
  while (reserve >= PAS - 0.002 && n < 2) { if (apercu && !document.hidden) apercu.pas(PAS); if (tel) vue.pas(PAS); else grille?.pas(PAS); reserve -= PAS; n++; }
  if (reserve > PAS || reserve < 0) reserve = 0;
  if (tel) { vue.dessiner(); return; }
  if (apercu) apercu.dessiner();
  grille?.dessiner();
}
requestAnimationFrame(boucle);
