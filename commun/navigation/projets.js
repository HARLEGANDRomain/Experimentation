// Projets fictifs, communs aux expériences de navigation (08 à 12).
// Aucun visuel réel : chaque projet est un aplat de couleur, son nom qui traverse la carte et une forme graphique.
// Les variantes (0 à 3) donnent plusieurs « images » d'un même projet (utile pour la planche).

export const PROJETS = [
  { nom: "Atlas", cat: "Identité visuelle", annee: 2024, couleur: "#eebfc0", forme: "cercle" },
  { nom: "Nordlys", cat: "Édition", annee: 2023, couleur: "#c0ecc8", forme: "arcs" },
  { nom: "Halo", cat: "Application", annee: 2025, couleur: "#c2ecea", forme: "anneau" },
  { nom: "Méridien", cat: "Signalétique", annee: 2022, couleur: "#c4c9ee", forme: "rayures" },
  { nom: "Origami", cat: "Packaging", annee: 2024, couleur: "#e2c4ee", forme: "losange" },
  { nom: "Prisme", cat: "Site web", annee: 2025, couleur: "#eeeac2", forme: "grille" },
  { nom: "Sillage", cat: "Motion", annee: 2023, couleur: "#c2e2ee", forme: "vague" },
  { nom: "Basalte", cat: "Scénographie", annee: 2022, couleur: "#d9d2c6", forme: "demi" },
  { nom: "Cobalt", cat: "Typographie", annee: 2024, couleur: "#9fc3f2", forme: "croix" },
  { nom: "Lumen", cat: "Installation", annee: 2025, couleur: "#f2d59f", forme: "soleil" },
  { nom: "Vertige", cat: "Affiche", annee: 2023, couleur: "#f2a9a0", forme: "spirale" },
  { nom: "Opale", cat: "Exposition", annee: 2024, couleur: "#b9e6d3", forme: "cercle" },
].map((p, i) => ({
  ...p, i, num: String(i + 1).padStart(2, "0"),
  resume: `${p.cat} imaginaire : un projet fictif qui sert de contenu neutre pour tester la navigation.`,
  fiche: [["Catégorie", p.cat], ["Année", String(p.annee)], ["Statut", "Projet fictif"]],
}));

// ---------- Couleurs ----------
function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function hex([r, g, b]) { return "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join(""); }
function melange(a, b, t) { const A = rgb(a), B = rgb(b); return hex(A.map((v, k) => v + (B[k] - v) * t)); }
export const encre = (p) => melange(p.couleur, "#101114", 0.78);
export const ombre = (p) => melange(p.couleur, "#101114", 0.22);
export const clair = (p) => melange(p.couleur, "#ffffff", 0.55);

// ---------- Formes ----------
// Coordonnées dans un carré de 600 × 600 ; c = couleur, s = échelle, (x, y) = centre.
function forme(type, x, y, s, c, fond) {
  const r = 150 * s;
  switch (type) {
    case "cercle": return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
    case "anneau": return `<circle cx="${x}" cy="${y}" r="${r * 0.82}" fill="none" stroke="${c}" stroke-width="${r * 0.36}"/>`;
    case "demi": return `<path d="M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}Z" fill="${c}"/><path d="M${x - r} ${y + 22 * s}A${r} ${r} 0 0 0 ${x + r} ${y + 22 * s}Z" fill="none" stroke="${c}" stroke-width="${6 * s}"/>`;
    case "losange": return `<path d="M${x} ${y - r * 1.2}L${x + r} ${y}L${x} ${y + r * 1.2}L${x - r} ${y}Z" fill="${c}"/><path d="M${x} ${y - r * 0.6}L${x + r * 0.5} ${y}L${x} ${y + r * 0.6}L${x - r * 0.5} ${y}Z" fill="${fond}"/>`;
    case "arcs": { let o = ""; for (let k = 1; k <= 5; k++) o += `<path d="M${x - r * 1.3} ${y + r * 1.3 - k * r * 0.42}A${k * r * 0.42} ${k * r * 0.42} 0 0 1 ${x - r * 1.3 + k * r * 0.42} ${y + r * 1.3}" fill="none" stroke="${c}" stroke-width="${10 * s}"/>`; return o; }
    case "rayures": { let o = `<g transform="rotate(-30 ${x} ${y})">`; for (let k = -4; k <= 4; k++) o += `<rect x="${x - r * 1.4}" y="${y + k * r * 0.3 - r * 0.07}" width="${r * 2.8}" height="${r * 0.14}" fill="${c}"/>`; return o + "</g>"; }
    case "grille": { let o = ""; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const d = Math.hypot(i, j); if (d <= 3.3) o += `<circle cx="${x + i * r * 0.36}" cy="${y + j * r * 0.36}" r="${(10 - d * 1.9) * s}" fill="${c}"/>`; } return o; }
    case "vague": { let o = ""; for (let k = -2; k <= 2; k++) { let d = `M${x - r * 1.6} ${y + k * r * 0.34}`; for (let i = 0; i < 4; i++) d += ` q${r * 0.2} ${-r * 0.26} ${r * 0.4} 0 t${r * 0.4} 0`; o += `<path d="${d}" fill="none" stroke="${c}" stroke-width="${9 * s}" stroke-linecap="round"/>`; } return o; }
    case "croix": return `<path d="M${x - r * 0.25} ${y - r}h${r * 0.5}v${r * 0.75}h${r * 0.75}v${r * 0.5}h${-r * 0.75}v${r * 0.75}h${-r * 0.5}v${-r * 0.75}h${-r * 0.75}v${-r * 0.5}h${r * 0.75}z" fill="${c}"/>`;
    case "soleil": { let o = `<circle cx="${x}" cy="${y}" r="${r * 0.45}" fill="${c}"/>`; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; o += `<line x1="${x + Math.cos(a) * r * 0.62}" y1="${y + Math.sin(a) * r * 0.62}" x2="${x + Math.cos(a) * r * 1.05}" y2="${y + Math.sin(a) * r * 1.05}" stroke="${c}" stroke-width="${12 * s}" stroke-linecap="round"/>`; } return o; }
    case "spirale": { let d = ""; for (let t = 0; t < 22; t += 0.2) { const rr = r * 0.05 * t; d += `${t ? "L" : "M"}${(x + Math.cos(t) * rr).toFixed(1)} ${(y + Math.sin(t) * rr).toFixed(1)}`; } return `<path d="${d}" fill="none" stroke="${c}" stroke-width="${10 * s}" stroke-linecap="round"/>`; }
  }
  return "";
}
const FORMES = ["cercle", "anneau", "demi", "losange", "arcs", "rayures", "grille", "vague", "croix", "soleil", "spirale"];

// Visuel d'un projet en SVG (à insérer dans le DOM pour profiter de la police du site).
// Recadré en « slice » : il remplit toute carte, quel que soit son format.
export function visuel(p, variante = 0) {
  const fond = p.couleur, ink = encre(p), sombre = ombre(p), blanc = clair(p);
  const v = variante % 4, nom = p.nom.toUpperCase();
  const autre = FORMES[(FORMES.indexOf(p.forme) + 3 + p.i) % FORMES.length];
  const police = `font-family="Barlow Condensed, Arial Narrow, sans-serif" font-style="italic" font-weight="900"`;
  let o = `<svg viewBox="0 0 600 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="600" height="600" fill="${fond}"/>`;
  if (v === 0) {
    o += forme(p.forme, 360, 270, 1.15, sombre, fond);
    o += `<text x="300" y="345" text-anchor="middle" ${police} font-size="190" fill="${ink}" transform="rotate(-8 300 300)" letter-spacing="-4">${nom}</text>`;
  } else if (v === 1) {
    o += forme(autre, 230, 330, 1.25, blanc, fond);
    o += `<text x="300" y="300" text-anchor="middle" dominant-baseline="middle" ${police} font-size="150" fill="none" stroke="${ink}" stroke-width="3" transform="rotate(90 300 300)">${nom} ${nom}</text>`;
  } else if (v === 2) {
    o += `<rect x="0" y="330" width="600" height="270" fill="${sombre}"/>`;
    o += forme(p.forme, 300, 330, 0.95, ink, sombre);
    o += `<text x="-20" y="250" ${police} font-size="250" fill="${blanc}" letter-spacing="-6">${nom}</text>`;
  } else {
    o += forme(p.forme, 300, 250, 1.7, sombre, fond);
    o += `<text x="300" y="440" text-anchor="middle" ${police} font-size="92" fill="${ink}" transform="rotate(-4 300 440)">${p.num} / ${nom}</text>`;
  }
  return o + "</svg>";
}
