// Formes de base et leurs champs de distance signée (en pixels, négatif à l'intérieur).
// Les mêmes formules existent en GLSL (GLSL_SDF) pour le rendu WebGL, et en JavaScript
// pour le repli Canvas 2D, la détection sous le pointeur et l'aperçu de l'accueil.
//
// Fusion « metaballs » : chaque forme apporte exp(-d / k) ; le champ total vaut D = -k ln(somme).
// C'est un minimum adouci : loin des autres, une forme garde son contour exact ; proches,
// elles se rejoignent par un pont de matière dont la largeur dépend de k (réglage Fusion).
// Comme c'est une simple somme, chaque forme peut être « tamponnée » indépendamment (GPU ou CPU).

export const TYPES = [
  { cle: "cercle", nom: "Cercle" },
  { cle: "carre", nom: "Carré" },
  { cle: "triangle", nom: "Triangle" },
  { cle: "anneau", nom: "Anneau" },
  { cle: "barre", nom: "Barre" },
  { cle: "etoile", nom: "Étoile" },
];

// Rayon d'influence d'une forme, en multiple de son rayon : au-delà, sa distance est > 0 partout.
export const ETENDUE = 1.6;

const K1X = 0.809016994375, K1Y = -0.587785252292;

// Distance signée de la forme de type t, rayon r, au point local (x, y) (axe y vers le bas).
export function sdf(t, x, y, r) {
  switch (t) {
    case 0: return Math.hypot(x, y) - r;
    case 1: { // carré aux coins à peine arrondis
      const b = r * 0.8, qx = Math.abs(x) - b, qy = Math.abs(y) - b;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r * 0.08;
    }
    case 2: { // triangle équilatéral, pointe en haut
      const k = Math.sqrt(3), a = r * 1.22;
      let px = Math.abs(x) - a, py = -y + a / k;
      if (px + k * py > 0) { const nx = (px - k * py) / 2, ny = (-k * px - py) / 2; px = nx; py = ny; }
      px -= Math.min(Math.max(px, -2 * a), 0);
      return -Math.hypot(px, py) * Math.sign(py) - r * 0.04;
    }
    case 3: return Math.abs(Math.hypot(x, y) - r * 0.68) - r * 0.32;
    case 4: { // barre horizontale aux bouts ronds
      const px = Math.max(Math.abs(x) - r * 0.68, 0);
      return Math.hypot(px, y) - r * 0.4;
    }
    case 5: { // étoile à cinq branches
      const R = r * 1.12, rf = 0.48;
      let px = Math.abs(x), py = -y;
      let d = K1X * px + K1Y * py; if (d > 0) { px -= 2 * d * K1X; py -= 2 * d * K1Y; }
      d = -K1X * px + K1Y * py; if (d > 0) { px -= 2 * d * -K1X; py -= 2 * d * K1Y; }
      px = Math.abs(px); py -= R;
      const bax = rf * -K1Y, bay = rf * K1X - 1;
      const h = Math.min(Math.max((px * bax + py * bay) / (bax * bax + bay * bay), 0), R);
      return Math.hypot(px - bax * h, py - bay * h) * Math.sign(py * bax - px * bay);
    }
  }
  return 1e4;
}

// Forme de la fusion : chaque forme apporte un poids w(d) qui vaut 1 sur son contour (d = 0).
//  - n = 0 : w = exp(-d / k), fusion classique, le creux entre quatre cercles est un losange ;
//  - n > 0 : w = (1 - d / L)^n, nul au-delà de L ; n = 1,5 donne un creux rond, n = 1 un creux carré.
// L est choisi pour que deux formes se touchent à la même distance quel que soit n (réglage Fusion = k).
// Le contour fusionné est là où la somme des poids vaut 1 ; D (distance approchée) en est tiré par l'inverse de w.
export function porteeNoyau(n, k) { return n > 0 ? (k * Math.LN2) / (1 - Math.pow(2, -1 / n)) : k * 7; }
export function poids(d, n, k, L) {
  if (n > 0) { const u = 1 - Math.max(d, -6 * k) / L; return u > 0 ? Math.pow(u, n) : 0; }
  return Math.exp(-Math.max(d, -6 * k) / k);
}
export function distanceChamp(S, n, k, L) {
  if (n > 0) return S > 0 ? L * (1 - Math.pow(S, 1 / n)) : L * 1.5;
  return S > 1e-6 ? -k * Math.log(S) : 14 * k;
}

// Distance d'une forme de la scène au point écran (x, y), métamorphose comprise.
export function distance(f, x, y) {
  const r = f.r * f.e;
  if (r < 0.5) return 1e4;
  const c = Math.cos(f.rot), s = Math.sin(f.rot), dx = x - f.x, dy = y - f.y;
  const lx = c * dx + s * dy, ly = -s * dx + c * dy;
  const a = sdf(f.a, lx, ly, r);
  return f.m > 0.001 ? a + (sdf(f.b, lx, ly, r) - a) * f.m : a;
}

// Même chose en GLSL (WebGL2). Le rendu prend le type sous forme d'entier.
export const GLSL_SDF = /* glsl */ `
float sdfForme(int t, vec2 p, float r) {
  if (t == 0) return length(p) - r;
  if (t == 1) {
    vec2 q = abs(p) - vec2(r * 0.8);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r * 0.08;
  }
  if (t == 2) {
    const float k = 1.7320508;
    float a = r * 1.22;
    vec2 q = vec2(abs(p.x) - a, -p.y + a / k);
    if (q.x + k * q.y > 0.0) q = vec2(q.x - k * q.y, -k * q.x - q.y) / 2.0;
    q.x -= clamp(q.x, -2.0 * a, 0.0);
    return -length(q) * sign(q.y) - r * 0.04;
  }
  if (t == 3) return abs(length(p) - r * 0.68) - r * 0.32;
  if (t == 4) return length(vec2(max(abs(p.x) - r * 0.68, 0.0), p.y)) - r * 0.4;
  if (t == 5) {
    const vec2 k1 = vec2(0.809016994375, -0.587785252292);
    const vec2 k2 = vec2(-0.809016994375, -0.587785252292);
    float R = r * 1.12;
    vec2 q = vec2(abs(p.x), -p.y);
    q -= 2.0 * max(dot(k1, q), 0.0) * k1;
    q -= 2.0 * max(dot(k2, q), 0.0) * k2;
    q.x = abs(q.x); q.y -= R;
    vec2 ba = 0.48 * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
    float h = clamp(dot(q, ba) / dot(ba, ba), 0.0, R);
    return length(q - ba * h) * sign(q.y * ba.x - q.x * ba.y);
  }
  return 1e4;
}
`;

// Tracé 2D d'une forme seule (contour fin du « squelette », fantôme sous le pointeur, icônes).
export function tracer(ctx, t, x, y, r, rot) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath();
  if (t === 0) ctx.arc(0, 0, r, 0, Math.PI * 2);
  else if (t === 1) { const b = r * 0.88; ctx.rect(-b, -b, 2 * b, 2 * b); }
  else if (t === 2) {
    const a = r * 1.22, k = Math.sqrt(3);
    ctx.moveTo(0, -2 * a / k); ctx.lineTo(a, a / k); ctx.lineTo(-a, a / k); ctx.closePath();
  } else if (t === 3) { ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.moveTo(r * 0.36, 0); ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2, true); }
  else if (t === 4) {
    const l = r * 0.68, e = r * 0.4;
    ctx.moveTo(-l, -e); ctx.lineTo(l, -e); ctx.arc(l, 0, e, -Math.PI / 2, Math.PI / 2); ctx.lineTo(-l, e); ctx.arc(-l, 0, e, Math.PI / 2, Math.PI * 1.5);
  } else if (t === 5) {
    const R = r * 1.12, ri = R * 0.43;
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? ri : R;
      i ? ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q) : ctx.moveTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    ctx.closePath();
  }
  ctx.restore();
}
