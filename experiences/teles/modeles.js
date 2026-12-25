// Modèles de télés cathodiques, construits en code (aucun fichier 3D à charger).
// Chaque télé est une seule géométrie fusionnée : coque lissée par sections, boutons, haut-parleur, antenne.
// Unités : mètres. Origine au centre de la boîte, écran vers +z.
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";

const MAT = { plastique: 0, bois: 1, metal: 2 };

// Finition commune des morceaux : couleur, matière et part de lumière reçue de l'écran
function finir(geo, couleur, mat = 0, lueur = 0) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
  const n = g.attributes.position.count, c = new THREE.Color(couleur);
  const col = new Float32Array(n * 3), inf = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; inf[i * 2] = mat; inf[i * 2 + 1] = lueur; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aInfo", new THREE.BufferAttribute(inf, 2));
  return g;
}

// Contour en rectangle arrondi, sens direct vu de face
function contour(w, h, r, z, cx = 0, cy = 0, seg = 6) {
  const pts = [], X = w / 2 - r, Y = h / 2 - r;
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]])
    for (let i = 0; i <= seg; i++) {
      const a = (a0 + i / seg) * Math.PI / 2;
      pts.push([cx + sx * X + Math.cos(a) * r, cy + sy * Y + Math.sin(a) * r, z]);
    }
  return pts;
}
// Surface tendue entre des contours successifs
function sections(contours, fermerFond = false) {
  const p = [];
  for (let k = 0; k + 1 < contours.length; k++) {
    const A = contours[k], B = contours[k + 1], n = A.length;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; p.push(...A[i], ...A[j], ...B[j], ...A[i], ...B[j], ...B[i]); }
  }
  if (fermerFond) {
    const A = contours[0], n = A.length, m = [0, 0, 0];
    for (const q of A) for (let c = 0; c < 3; c++) m[c] += q[c] / n;
    for (let i = 0; i < n; i++) p.push(...m, ...A[(i + 1) % n], ...A[i]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return toCreasedNormals(g, 0.6);
}

const boite = (w, h, d, x, y, z, coul, mat = 0) => finir(new THREE.BoxGeometry(w, h, d).translate(x, y, z), coul, mat);
const bouton = (r, e, x, y, z, coul, mat = 0) => finir(new THREE.CylinderGeometry(r * 0.88, r, e, 24).rotateX(Math.PI / 2).translate(x, y, z), coul, mat);
function tige(a, b, r, coul, mat = 0) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 8);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return finir(g.translate(...A.add(B).multiplyScalar(0.5).toArray()), coul, mat);
}

// Familles de télés. l = largeur de référence ; ecran = [largeur, décalage x, décalage y] en fractions.
// Le reste (molettes, haut-parleur...) est posé par `details`.
const FAMILLES = {
  // Cube de salon des années 90 : bandeau sous l'écran, haut-parleurs, boutons
  salon: {
    ratioH: 0.86, prof: 0.84, rayon: 0.05, ecran: [0.86, 0, 0.055], coques: ["#1d1d20", "#26262a", "#3b3c40", "#77787a"],
    details(o, { w, h, zf, coul, r }) {
      const y = -h * 0.435;
      for (let i = 0; i < 6; i++) o.push(boite(w * 0.012, h * 0.045, 0.004, -w * 0.4 + i * w * 0.024, y, zf, "#08080a"), boite(w * 0.012, h * 0.045, 0.004, w * 0.28 + i * w * 0.024, y, zf, "#08080a"));
      for (let i = 0; i < 4; i++) o.push(boite(w * 0.035, h * 0.018, 0.008, -w * 0.09 + i * w * 0.05, y, zf + 0.002, "#0f0f11"));
      o.push(boite(w * 0.09, h * 0.014, 0.004, 0, y + h * 0.038, zf, "#b9bbbd", MAT.metal));
      o.push(bouton(w * 0.007, 0.006, w * 0.16, y, zf, "#ff2a1c"));
    },
  },
  // Téléviseur des années 70 : coque bois, façade à molettes à droite
  bois: {
    ratioH: 0.72, prof: 0.62, rayon: 0.025, ecran: [0.68, -0.115, 0], coques: ["#6b3f22", "#7b4a28", "#53301b"], mat: MAT.bois, facade: ["#23201d", "#b8ab90"],
    details(o, { w, h, zf }) {
      const x = w * 0.375;
      for (const [y, r] of [[0.3, 0.052], [0.115, 0.052]]) {
        o.push(bouton(w * r, 0.012, x, h * y, zf, "#c9c4b8", MAT.metal), bouton(w * r * 0.66, 0.034, x, h * y, zf + 0.01, "#191919"));
        o.push(boite(w * 0.007, w * r * 1.1, 0.006, x, h * y, zf + 0.028, "#e8e4d8"));
      }
      for (let i = 0; i < 9; i++) o.push(boite(w * 0.15, h * 0.012, 0.005, x, -h * 0.05 - i * h * 0.034, zf, "#0c0b0a"));
      for (let i = 0; i < 3; i++) o.push(bouton(w * 0.012, 0.014, x - w * 0.045 + i * w * 0.045, -h * 0.4, zf, "#c9c4b8", MAT.metal));
    },
  },
  // Petit portable à poignée
  portable: {
    ratioH: 0.8, prof: 0.78, rayon: 0.09, ecran: [0.76, -0.07, 0.05], coques: ["#d9d2bf", "#c8bfa8", "#a63a2b", "#d8dad8", "#c98a2e"], poignee: true, facade: ["#1b1b1c"],
    details(o, { w, h, zf }) {
      const x = w * 0.405;
      o.push(bouton(w * 0.045, 0.026, x, h * 0.27, zf, "#d8d4c8"), boite(w * 0.008, w * 0.07, 0.004, x, h * 0.27, zf + 0.014, "#333"));
      o.push(bouton(w * 0.03, 0.022, x, h * 0.1, zf, "#d8d4c8"));
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) o.push(bouton(w * 0.007, 0.003, x - w * 0.024 + j * w * 0.024, -h * 0.07 - i * w * 0.026, zf, "#050505"));
      o.push(boite(w * 0.16, h * 0.022, 0.004, -w * 0.3, -h * 0.42, zf, "#9a9a96", MAT.metal));
    },
  },
  // Moniteur de régie : boîte grise, rangée de touches
  moniteur: {
    ratioH: 0.9, prof: 0.95, rayon: 0.018, ecran: [0.84, 0, 0.07], coques: ["#8f918f", "#6f7274", "#b4b3aa"], facade: ["#2a2b2d", "#3a3b3d"],
    details(o, { w, h, zf }) {
      const y = -h * 0.42;
      for (let i = 0; i < 7; i++) o.push(boite(w * 0.055, h * 0.036, 0.01, -w * 0.38 + i * w * 0.068, y, zf + 0.003, i === 2 ? "#d8b04a" : "#a9aaa6"));
      for (let i = 0; i < 4; i++) o.push(bouton(w * 0.018, 0.018, w * 0.17 + i * w * 0.055, y, zf, "#0f0f10"));
      o.push(bouton(w * 0.008, 0.006, w * 0.42, y, zf, "#36e05a"));
      for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) o.push(bouton(w * 0.01, 0.004, sx * w * 0.47, sy * h * 0.47, zf, "#c4c4c0", MAT.metal));
    },
  },
};
export const NOMS_FAMILLES = Object.keys(FAMILLES);

// Tire les dimensions d'une télé (sans construire la géométrie : la disposition n'a besoin que des boîtes)
export function tirerTele(rnd, rang) {
  // Les premières forment le coeur ; ensuite de plus en plus de petites, qui bouchent les trous
  const noms = rang < 12 ? ["salon", "bois", "portable", "moniteur", "salon", "portable"] : ["portable", "moniteur", "portable", "salon", "moniteur", "portable"];
  const famille = rang < 5 ? ["salon", "bois", "moniteur", "portable", "salon"][rang] : noms[Math.floor(rnd() * noms.length)];
  const F = FAMILLES[famille];
  const l = { salon: [0.6, 0.8], bois: [0.66, 0.86], portable: [0.36, 0.5], moniteur: [0.42, 0.58] }[famille];
  const w = (l[0] + rnd() * (l[1] - l[0])) * (rang < 12 ? 1 : 0.88), h = w * F.ratioH, d = w * F.prof;
  const ew = w * F.ecran[0], eh = Math.min(ew * 0.75, h * 0.8);
  return {
    famille, w, h, d, ecran: { w: eh / 0.75, h: eh, x: w * F.ecran[1], y: h * F.ecran[2] },
    coque: F.coques[Math.floor(rnd() * F.coques.length)], facade: F.facade ? F.facade[Math.floor(rnd() * F.facade.length)] : null,
    antenne: rnd() < 0.55 && famille !== "moniteur" && famille !== "salon", graine: rnd(),
  };
}

export function construireTele(T, avecAntenne) {
  const { w, h, d, ecran: E } = T, F = FAMILLES[T.famille];
  const R = F.rayon * w, zf = d / 2, zc = d / 2 - d * 0.42; // zc : fin de la partie pleine, début du fuselage
  const mat = F.mat || 0, o = [], coque = T.coque, facade = T.facade || new THREE.Color(T.coque).multiplyScalar(0.92);
  const b = Math.min(0.012, R * 0.6);
  // Fuselage arrière, puis coque
  o.push(finir(sections([
    contour(w * 0.5, h * 0.46, R * 0.5, -zf, 0, -h * 0.05), contour(w * 0.55, h * 0.52, R * 0.6, -zf + d * 0.03, 0, -h * 0.05),
    contour(w * 0.72, h * 0.7, R * 0.8, -zf + d * 0.3, 0, -h * 0.03), contour(w * 0.93, h * 0.93, R, zc - 0.004),
  ], true), mat === MAT.bois ? "#2a2522" : coque));
  o.push(finir(sections([
    contour(w * 0.93, h * 0.93, R, zc - 0.004), contour(w, h, R, zc), contour(w, h, R, zf - b), contour(w - b * 0.6, h - b * 0.6, R, zf - b * 0.3), contour(w - b * 2, h - b * 2, Math.max(0.002, R - b), zf),
  ]), coque, mat));
  // Façade, percée pour l'écran
  const ow = E.w * 1.07, oh = E.h * 1.09, re = E.w * 0.075, zi = zf - 0.004;
  o.push(finir(sections([contour(w - b * 2, h - b * 2, Math.max(0.002, R - b), zf), contour(w - b * 3.2, h - b * 3.2, Math.max(0.002, R - b), zi), contour(ow, oh, re * 1.2, zi, E.x, E.y)]), facade));
  // Encadrement noir en pente jusqu'au verre : il reçoit la lumière de l'écran
  const prof = E.w * 0.055;
  o.push(finir(sections([contour(ow, oh, re * 1.2, zi, E.x, E.y), contour(ow * 0.99, oh * 0.99, re * 1.2, zi - 0.003, E.x, E.y)]), "#0b0b0c"));
  o.push(finir(sections([contour(ow * 0.99, oh * 0.99, re * 1.2, zi - 0.003, E.x, E.y), contour(E.w * 0.985, E.h * 0.985, re, zi - prof, E.x, E.y)]), "#17171a", 0, 1));
  F.details(o, { w, h, d, zf: zi, coul: coque });
  // Fentes d'aération sur les flancs et le dessus
  for (let i = 0; i < 7; i++) {
    const z = zc + 0.03 + i * d * 0.036;
    o.push(boite(0.003, h * 0.22, d * 0.014, w / 2, h * 0.16, z, "#0a0a0a"), boite(0.003, h * 0.22, d * 0.014, -w / 2, h * 0.16, z, "#0a0a0a"));
  }
  // Pieds
  for (const [sx, z] of [[-1, zf - d * 0.1], [1, zf - d * 0.1], [-1, zc + d * 0.06], [1, zc + d * 0.06]]) o.push(finir(new THREE.CylinderGeometry(w * 0.03, w * 0.024, 0.012, 14).translate(sx * w * 0.36, -h / 2 - 0.005, z), "#0c0c0c"));
  if (F.poignee) {
    const g = new THREE.TorusGeometry(w * 0.2, w * 0.018, 8, 24, Math.PI).scale(1.25, 0.42, 1).translate(0, h / 2 - 0.004, zf - d * 0.24);
    o.push(finir(g, "#1a1a1a"));
  }
  if (avecAntenne) {
    const y = h / 2, z = zf - d * 0.32, L = w * 0.85, a = 0.42 + T.graine * 0.35;
    o.push(finir(new THREE.SphereGeometry(w * 0.06, 16, 8, 0, 7, 0, Math.PI / 2).translate(0, y - 0.002, z), "#161616"));
    for (const s of [-1, 1]) {
      const X = s * Math.sin(a + s * 0.12) * L, Y = y + Math.cos(a) * L;
      o.push(tige([s * w * 0.02, y + w * 0.04, z], [X, Y, z - 0.05], 0.0028, "#c9cbcc", MAT.metal), finir(new THREE.SphereGeometry(0.007, 8, 6).translate(X, Y, z - 0.05), "#c9cbcc", MAT.metal));
    }
  }
  const corps = mergeGeometries(o);
  corps.computeBoundingSphere();
  return { corps, ecran: verre(E, zi - prof) };
}

// Dalle bombée ; ses coins passent derrière l'encadrement
function verre(E, z) {
  const g = new THREE.PlaneGeometry(E.w, E.h, 18, 14), p = g.attributes.position, b = E.w * 0.045;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (E.w / 2), y = p.getY(i) / (E.h / 2);
    p.setXYZ(i, p.getX(i) + E.x, p.getY(i) + E.y, z - 0.002 + b * (1 - 0.5 * (x * x + y * y)) - b * 0.35);
  }
  g.computeVertexNormals();
  return g;
}
