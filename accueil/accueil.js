import { experiences } from "../experiences.js";
import { creerApercu } from "./apercus.js";

const $ = (id) => document.getElementById(id);
const liste = [...experiences].sort((a, b) => a.date.localeCompare(b.date));
const num = (i) => String(i + 1).padStart(2, "0");
const mobile = () => window.matchMedia("(max-width: 860px)").matches;
const dateFr = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });

// ---------- Bandeau qui défile sur la scène ----------
$("defile").textContent = ([...liste.map((e) => e.titre), "Expérimentations"].join("  /  ") + "  /  ").repeat(5);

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
      <circle cx="240" cy="112" r="46" fill="rgba(255,214,160,.6)"/>
      <path d="M0 104 Q80 92 150 100 T300 96 V120 H0z" fill="#1a1424"/><g fill="#120f1c">${o}</g></svg>`;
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
};

// ---------- Cartes ----------
const cartes = $("cartes");
const elements = liste.map((e, i) => {
  const b = document.createElement("button");
  b.className = "carte"; b.type = "button";
  b.setAttribute("role", "option");
  b.style.setProperty("--c", e.couleur || "var(--accent)");
  b.innerHTML = `<div class="redresse"><div class="vign" style="background:${e.vignette}">${GLYPHES[e.slug] ? GLYPHES[e.slug]() : ""}</div><div class="degrade"></div></div>
    <span class="no">${num(i)}</span><div class="texte"><b></b><small></small></div>`;
  b.querySelector("b").textContent = e.titre;
  b.querySelector("small").textContent = e.tags.slice(0, 2).join(" / ");
  b.addEventListener("click", () => { if (mobile() && courant === i) location.href = lien(e); else choisir(i); });
  b.addEventListener("dblclick", () => { location.href = lien(e); });
  b.addEventListener("pointerenter", () => montrerFiche(i, b));
  b.addEventListener("focus", () => montrerFiche(i, b));
  b.addEventListener("pointerleave", cacherFiche);
  b.addEventListener("blur", cacherFiche);
  cartes.append(b);
  return b;
});
for (let k = 0; k < Math.max(2, 5 - liste.length); k++) {
  const d = document.createElement("div");
  d.className = "carte verrou"; d.setAttribute("aria-hidden", "true");
  d.innerHTML = `<div class="redresse"></div><span class="no">${num(liste.length + k)}</span><div class="texte"><b>
    <svg width="16" height="18" viewBox="0 0 22 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="3" y="10" width="16" height="12"/><path d="M7 10V7a4 4 0 0 1 8 0v3"/></svg>Bientôt</b></div>`;
  cartes.append(d);
}

function lien(e) { return `experiences/${e.slug}/index.html`; }

// ---------- Fiche ----------
const fiche = $("fiche");
function remplirFiche(i) {
  const e = liste[i];
  fiche.style.setProperty("--c", e.couleur || "var(--accent)");
  fiche.innerHTML = `<h3></h3><p></p><dl></dl>`;
  fiche.querySelector("h3").textContent = `${num(i)}  ${e.titre}`;
  fiche.querySelector("p").textContent = e.tags.join(" / ");
  const dl = fiche.querySelector("dl");
  for (const [k, v] of [["Ajoutée le", dateFr.format(new Date(e.date))], ...(e.fiche || [])]) {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = k; dd.textContent = v; dl.append(dt, dd);
  }
}
function montrerFiche(i, el) {
  if (mobile()) return;
  remplirFiche(i);
  const r = el.getBoundingClientRect(), h = fiche.offsetHeight || 200;
  fiche.style.left = Math.max(16, r.left - 350) + "px";
  fiche.style.top = Math.min(window.innerHeight - h - 16, Math.max(16, r.top + r.height / 2 - h / 2)) + "px";
  fiche.classList.add("visible");
}
function cacherFiche() { if (!mobile()) fiche.classList.remove("visible"); }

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
  $("compteur").textContent = `${num(i)} / ${num(liste.length - 1)}`;
  $("puces").innerHTML = "";
  for (const t of e.tags) { const s = document.createElement("span"); s.textContent = t; $("puces").append(s); }
  $("lancer").href = lien(e);
  if (mobile()) remplirFiche(i);
  try { localStorage.setItem("experience-choisie", e.slug); } catch {}
  if (!sansEffet) {
    const b = $("balayage"); b.classList.remove("actif"); void b.offsetWidth; b.classList.add("actif");
    setTimeout(() => brancher(e), 280);
    if (cartes.scrollWidth > cartes.clientWidth + 4) cartes.scrollTo({ left: elements[i].offsetLeft - 30, behavior: "smooth" });
  } else brancher(e);
}

function brancher(e) {
  apercu = creerApercu(e.slug, canvas);
  if (apercu) taille();
  else canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
}

function taille() {
  const r = canvas.getBoundingClientRect();
  if (apercu && r.width > 0) apercu.redimensionner(r.width, r.height, Math.min(devicePixelRatio || 1, 2));
}
new ResizeObserver(() => taille()).observe(canvas);

window.addEventListener("keydown", (ev) => {
  if (ev.key === "ArrowDown" || ev.key === "ArrowRight") { ev.preventDefault(); choisir(Math.min(liste.length - 1, courant + 1)); }
  else if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") { ev.preventDefault(); choisir(Math.max(0, courant - 1)); }
  else if (ev.key === "Enter" && courant >= 0 && document.activeElement?.tagName !== "A") location.href = lien(liste[courant]);
});

let depart = liste.length - 1;
try { const k = liste.findIndex((e) => e.slug === localStorage.getItem("experience-choisie")); if (k >= 0) depart = k; } catch {}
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
