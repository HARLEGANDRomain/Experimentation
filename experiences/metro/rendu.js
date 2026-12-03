// Dessin du réseau en Canvas 2D : rivière, lignes, stations, voyageurs, rames.
import { R_STATION, pointSur } from "./simulation.js";

const ENCRE = "#15161b";
const BLANC = "#f3f4f0";
const ROSE = "#ff3d7f";

// Pictogrammes des types de station, centrés en (x, y), demi-taille s.
export function glyphe(ctx, type, x, y, s) {
  ctx.beginPath();
  switch (type) {
    case "habitat": // maison
      ctx.moveTo(x - s, y + s); ctx.lineTo(x + s, y + s); ctx.lineTo(x + s, y - 0.15 * s);
      ctx.lineTo(x, y - s * 1.05); ctx.lineTo(x - s, y - 0.15 * s); ctx.closePath(); break;
    case "bureaux": // tour
      ctx.rect(x - 0.62 * s, y - 1.05 * s, 1.24 * s, 2.1 * s); break;
    case "parc": // feuille
      ctx.moveTo(x, y - 1.1 * s);
      ctx.quadraticCurveTo(x + 1.25 * s, y, x, y + 1.1 * s);
      ctx.quadraticCurveTo(x - 1.25 * s, y, x, y - 1.1 * s); break;
    case "sante": { // croix
      const e = 0.36 * s;
      ctx.moveTo(x - e, y - s); ctx.lineTo(x + e, y - s); ctx.lineTo(x + e, y - e); ctx.lineTo(x + s, y - e);
      ctx.lineTo(x + s, y + e); ctx.lineTo(x + e, y + e); ctx.lineTo(x + e, y + s); ctx.lineTo(x - e, y + s);
      ctx.lineTo(x - e, y + e); ctx.lineTo(x - s, y + e); ctx.lineTo(x - s, y - e); ctx.lineTo(x - e, y - e); ctx.closePath(); break;
    }
    case "monument": // étoile
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? s * 0.48 : s * 1.15;
        k ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      ctx.closePath(); break;
  }
  ctx.fill();
}

function teinte(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function cheminLigne(ctx, segs) {
  let premier = true;
  for (const seg of segs) for (const p of seg.pts) { premier ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y); premier = false; }
}

// Poignées en bout de ligne, pour la prolonger : un court tronçon terminé par une barre.
export function poignees(R) {
  const out = [];
  for (const l of R.lignes) {
    if (l.boucle || l.stations.length < 2) continue;
    const segs = R.geo.get(l.id);
    if (!segs || !segs.length) continue;
    for (const bout of ["debut", "fin"]) {
      const seg = bout === "debut" ? segs[0] : segs[segs.length - 1];
      const p = bout === "debut" ? seg.pts[0] : seg.pts[seg.pts.length - 1];
      const q = bout === "debut" ? seg.pts[1] : seg.pts[seg.pts.length - 2];
      const dx = p.x - q.x, dy = p.y - q.y, n = Math.hypot(dx, dy) || 1;
      const ux = dx / n, uy = dy / n, L = 24;
      out.push({ ligne: l, bout, x0: p.x + ux * R_STATION, y0: p.y + uy * R_STATION, x: p.x + ux * (R_STATION + L), y: p.y + uy * (R_STATION + L), ux, uy });
    }
  }
  return out;
}

export function dessinerReseau(ctx, R, o = {}) {
  R.calculer();
  const t = R.t, ech = o.echelle || 1;
  ctx.lineCap = "round"; ctx.lineJoin = "round";

  // Rivière : aplat sobre dans la teinte du fond
  if (R.eau) {
    ctx.beginPath();
    R.eau.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = "rgba(90, 130, 220, 0.13)"; ctx.fill();
    ctx.strokeStyle = "rgba(140, 175, 255, 0.28)"; ctx.lineWidth = 1.2; ctx.stroke();
  }

  // Lignes : un liseré sombre sous chaque ligne pour séparer les voies parallèles
  const largeur = 6 * ech;
  for (const l of R.lignes) {
    const segs = R.geo.get(l.id);
    if (!segs) continue;
    const vive = !o.focus || o.focus === l.id;
    ctx.beginPath(); cheminLigne(ctx, segs);
    ctx.strokeStyle = "rgba(14, 15, 19, 0.85)"; ctx.lineWidth = largeur + 3; ctx.stroke();
    ctx.strokeStyle = vive ? l.couleur : teinte(l.couleur, 0.35); ctx.lineWidth = largeur; ctx.stroke();
  }

  // Poignées de prolongement
  if (o.poignees) {
    for (const h of poignees(R)) {
      ctx.strokeStyle = h.ligne.couleur; ctx.lineWidth = largeur;
      ctx.beginPath(); ctx.moveTo(h.x0, h.y0); ctx.lineTo(h.x, h.y); ctx.stroke();
      ctx.lineWidth = largeur * 0.9;
      ctx.beginPath(); ctx.moveTo(h.x - h.uy * 9, h.y + h.ux * 9); ctx.lineTo(h.x + h.uy * 9, h.y - h.ux * 9); ctx.stroke();
    }
  }

  // Tracé en cours
  if (o.brouillon) {
    const b = o.brouillon;
    ctx.setLineDash([2, 10]); ctx.lineWidth = largeur; ctx.strokeStyle = teinte(b.couleur, 0.9);
    ctx.beginPath();
    for (const [a, p] of b.traits) { ctx.moveTo(a.x, a.y); ctx.lineTo(p.x, p.y); }
    ctx.stroke(); ctx.setLineDash([]);
  }

  // Rames
  for (const tr of R.trains) {
    const l = R.ligne(tr.ligne), p = tr.pos;
    if (!l || !p) continue;
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    const L = 26 * ech, H = 13 * ech;
    ctx.fillStyle = l.couleur;
    ctx.strokeStyle = "rgba(14, 15, 19, 0.9)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(-L / 2, -H / 2, L, H, 3 * ech); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ENCRE;
    tr.passagers.forEach((q, k) => {
      const col = k % 3, rang = Math.floor(k / 3);
      glyphe(ctx, q.dest, -L / 2 + 5 * ech + col * 8 * ech, -H / 2 + 3.6 * ech + rang * 5.8 * ech, 2.2 * ech);
    });
    ctx.restore();
  }

  // Stations
  const rs = R_STATION * ech;
  for (const s of R.stations) {
    const age = t - s.naiss, pop = age < 0.5 ? 1 + Math.sin(Math.min(1, age / 0.5) * Math.PI) * 0.35 : 1;
    const r = rs * Math.min(1, Math.max(0.01, age * 4)) * pop;
    // Jauge d'affluence
    const plein = s.attente.length / R.params.attenteMax;
    if (plein > 0.5) {
      ctx.strokeStyle = teinte(ROSE, 0.25 + 0.5 * plein); ctx.lineWidth = 3 * ech;
      ctx.beginPath(); ctx.arc(s.x, s.y, r + 5 * ech, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * plein); ctx.stroke();
    }
    const vivat = s.livres && t - s.livres < 0.6 ? 1 - (t - s.livres) / 0.6 : 0;
    if (vivat) { ctx.strokeStyle = `rgba(243,244,240,${vivat * 0.6})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y, r + 4 + (1 - vivat) * 12, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = ENCRE; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = o.survol === s ? "#d4ff2a" : BLANC; ctx.lineWidth = 2.6 * ech; ctx.stroke();
    ctx.fillStyle = BLANC; glyphe(ctx, s.type, s.x, s.y, r * 0.48);
  }

  // Voyageurs qui attendent, en rangée à côté de la station
  ctx.fillStyle = "rgba(243, 244, 240, 0.9)";
  const pv = 4 * ech, pas = 10.5 * ech;
  for (const s of R.stations) {
    const n = s.attente.length;
    for (let k = 0; k < n; k++) {
      const col = k % 6, rang = Math.floor(k / 6);
      const x = s.x + rs + 9 * ech + col * pas, y = s.y - rs + 4 * ech + rang * pas;
      const loin = R.distance(s.attente[k].dest, s.id) === Infinity;
      ctx.globalAlpha = loin ? 0.45 : 0.95;
      glyphe(ctx, s.attente[k].dest, x, y, pv);
    }
  }
  ctx.globalAlpha = 1;

}

export { pointSur };
