import { experiences } from "../experiences.js";
import { creerApercu } from "./apercus.js";

const $ = (id) => document.getElementById(id);
const liste = [...experiences].sort((a, b) => a.date.localeCompare(b.date) || 0);
const num = (i) => String(i + 1).padStart(2, "0");

// ---------- Bandeaux qui défilent en fond ----------
{
  const mots = ["Expérimentations", ...liste.map((e) => e.titre)].join("  /  ");
  $("defile1").textContent = (mots + "  /  ").repeat(4);
  $("defile2").textContent = ("Simulation  /  Physique  /  Génératif  /  Interactif  /  ").repeat(4);
}

// ---------- Vignettes dessinées des cartes ----------
function alea(g) { let s = g; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

const GLYPHES = {
  murmuration() {
    const r = alea(7); let oiseaux = "";
    for (let i = 0; i < 70; i++) {
      const t = i / 70 * Math.PI * 2;
      const x = 60 + Math.sin(t) * 38 + (r() - 0.5) * 14, y = 66 + Math.sin(2 * t) * 22 + (r() - 0.5) * 12;
      const s = 1.2 + r() * 1.6, a = Math.cos(t) * 30;
      oiseaux += `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(0)}) scale(${s.toFixed(2)})" d="M-3 -1L0 0.6L3 -1L0 0.2z"/>`;
    }
    return `<svg viewBox="0 0 120 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <circle cx="84" cy="126" r="30" fill="rgba(255,214,160,.55)"/>
      <path d="M0 132 Q30 120 60 128 T120 124 V160 H0z" fill="#1a1424"/>
      <g fill="#120f1c">${oiseaux}</g></svg>`;
  },
  toile() {
    let rayons = "", spirale = "";
    const cx = 60, cy = 64, n = 14;
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; rayons += `M${cx} ${cy}L${(cx + Math.cos(a) * 70).toFixed(1)} ${(cy + Math.sin(a) * 70).toFixed(1)}`; }
    for (let j = 1; j < 9; j++) {
      const R = 6 + j * 6.5; let d = "";
      for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2; d += (k ? "L" : "M") + (cx + Math.cos(a) * R).toFixed(1) + " " + (cy + Math.sin(a) * R).toFixed(1); }
      spirale += d;
    }
    return `<svg viewBox="0 0 120 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <path d="M-5 10 Q50 0 125 18" stroke="#1b130e" stroke-width="5" fill="none"/>
      <path d="${rayons}" stroke="rgba(222,232,244,.75)" stroke-width=".7" fill="none"/>
      <path d="${spirale}" stroke="rgba(244,236,220,.55)" stroke-width=".6" fill="none"/>
      <g transform="translate(60 64)"><ellipse cx="0" cy="5" rx="4.5" ry="5.5" fill="#5a3a1f"/><ellipse cx="0" cy="-2.5" rx="3" ry="2.8" fill="#2b1d12"/>
      <path d="M-2-3L-9-8M-2-2L-10-1M-2 0L-9 6M-2 1L-7 11M2-3L9-8M2-2L10-1M2 0L9 6M2 1L7 11" stroke="#2b1d12" stroke-width="1.1"/></g></svg>`;
  },
};

// ---------- Cartes ----------
const cartes = $("cartes");
const elements = liste.map((e, i) => {
  const b = document.createElement("button");
  b.className = "carte"; b.type = "button";
  b.setAttribute("role", "option");
  b.style.setProperty("--c", e.couleur || "var(--accent)");
  b.innerHTML = `<div class="vign" style="background:${e.vignette}">${GLYPHES[e.slug] ? GLYPHES[e.slug]() : ""}</div>
    <span class="no">${num(i)}</span>
    <div class="pied"><b></b><small></small></div><i class="barre-c"></i>`;
  b.querySelector("b").textContent = e.titre;
  b.querySelector("small").textContent = e.tags[0] || "";
  b.addEventListener("click", () => choisir(i));
  b.addEventListener("dblclick", () => { location.href = lien(e); });
  cartes.append(b);
  return b;
});
const vides = Math.max(6, Math.ceil((liste.length + 1) / 3) * 3) - liste.length;
for (let k = 0; k < vides; k++) {
  const d = document.createElement("div");
  d.className = "carte verrou"; d.setAttribute("aria-hidden", "true");
  d.innerHTML = `<span class="no" style="color:rgba(255,255,255,.18)">${num(liste.length + k)}</span><div class="centre">
    <svg width="22" height="24" viewBox="0 0 22 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="10" width="16" height="12"/><path d="M7 10V7a4 4 0 0 1 8 0v3"/></svg>Bientôt</div>`;
  cartes.append(d);
}
$("cpt-total").textContent = num(liste.length - 1);

function lien(e) { return `experiences/${e.slug}/index.html`; }

// ---------- Sélection ----------
let courant = -1, apercu = null;
const canvas = $("apercu");

function choisir(i, sansEffet) {
  if (i === courant || !liste[i]) return;
  courant = i;
  const e = liste[i];
  elements.forEach((b, k) => b.setAttribute("aria-selected", String(k === i)));
  document.body.style.setProperty("--sel", e.couleur || "var(--accent)");
  $("titre").textContent = e.titre;
  $("resume").textContent = e.resume;
  $("numero").textContent = num(i);
  $("cpt-sel").textContent = num(i);
  $("puces").innerHTML = "";
  for (const t of e.tags) { const s = document.createElement("span"); s.textContent = t; $("puces").append(s); }
  $("lancer").href = lien(e);
  try { localStorage.setItem("experience-choisie", e.slug); } catch {}
  if (!sansEffet) {
    const b = $("balayage"); b.classList.remove("actif"); void b.offsetWidth; b.classList.add("actif");
    setTimeout(() => brancher(e), 260);
  } else brancher(e);
  // fiche technique sous les cartes
  const dateFr = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const lignes = [["Ajoutée le", dateFr.format(new Date(e.date))], ...(e.fiche || [])];
  $("fiche").innerHTML = "";
  for (const [k, v] of lignes) {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = k; dd.textContent = v; $("fiche").append(dt, dd);
  }
  if (!sansEffet && cartes.scrollWidth > cartes.clientWidth + 4) cartes.scrollTo({ left: elements[i].offsetLeft - 8, behavior: "smooth" });
}

function brancher(e) {
  apercu = creerApercu(e.slug, canvas);
  if (apercu) taille();
  else { const c = canvas.getContext("2d"); c.clearRect(0, 0, canvas.width, canvas.height); }
}

function taille() {
  const r = canvas.getBoundingClientRect();
  if (apercu && r.width > 0) apercu.redimensionner(r.width, r.height, Math.min(devicePixelRatio || 1, 2));
}
new ResizeObserver(() => taille()).observe(canvas);

window.addEventListener("keydown", (ev) => {
  if (ev.key === "ArrowRight" || ev.key === "ArrowDown") { ev.preventDefault(); choisir(Math.min(liste.length - 1, courant + 1)); }
  else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") { ev.preventDefault(); choisir(Math.max(0, courant - 1)); }
  else if (ev.key === "Enter" && courant >= 0 && document.activeElement?.tagName !== "A") location.href = lien(liste[courant]);
});

let depart = liste.length - 1;
try { const s = localStorage.getItem("experience-choisie"); const k = liste.findIndex((e) => e.slug === s); if (k >= 0) depart = k; } catch {}
choisir(depart, true);

// ---------- Boucle à 60 Hz, pas fixe ----------
const PAS = 1 / 60;
let dernier = performance.now(), reserve = 0;
function boucle(now) {
  requestAnimationFrame(boucle);
  reserve += Math.min(0.25, (now - dernier) / 1000);
  dernier = now;
  if (reserve < PAS - 0.002) return;
  let n = 0;
  while (reserve >= PAS - 0.002 && n < 2) { if (apercu && !document.hidden) apercu.pas(PAS); reserve -= PAS; n++; }
  if (reserve > PAS || reserve < 0) reserve = 0;
  if (apercu) apercu.dessiner();
}
requestAnimationFrame(boucle);
