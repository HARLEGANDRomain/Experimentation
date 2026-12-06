// Simulation du blob (Physarum polycephalum) sur le GPU, en WebGL2.
// Modèle à agents de Jeff Jones (2010) : chaque agent est une parcelle de plasmode qui avance,
// sent sa piste chimique avec trois capteurs (gauche, devant, droite), tourne vers le plus fort et en dépose à son tour.
// La piste diffuse et s'évapore : les chemins empruntés se renforcent et deviennent des veines.
//
// Textures :
//   agents  RGBA32F 1024 × 1024 : position (px CSS), cap, libre. Seuls les `actif` premiers indices vivent.
//   piste   RGBA16F à la résolution de calcul (px CSS × k) : canal R = piste chimique.
//   milieu  RGBA8 : R = mur, G = avoine (nourriture), B = sel (répulsif). Dessiné par objets.js.
//   odeur   R16F basse résolution : odeur de l'avoine qui contourne les murs (calculée par objets.js).
//
// Croissance : à chaque pas, de nouveaux agents naissent par copie de la position d'un agent vivant au hasard,
// la masse grandit donc là où le blob est déjà. Rétraction : un agent qui ne sent presque rien
// se replace sur un autre agent, ce qui fait se retirer les branches mortes.

const CAP_L = 1024, CAP = CAP_L * CAP_L;

const VS_PLEIN = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const ENTETE = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;

const FS_AGENTS = ENTETE + `
uniform sampler2D uAg, uTr, uEnv, uOd, uTer;
uniform vec2 uTaille;      // zone en px CSS
uniform vec2 uCellules;    // résolution de la piste
uniform float uK;          // cellules par px
uniform float uSA, uSD, uRA, uV, uFood, uSalt, uRetr, uSeuil, uSat, uFront, uLod;
uniform int uActif, uCroitA, uCroitB, uSporeA, uSporeB, uParents;
uniform vec3 uSpore, uCoupe;
uniform uint uGraine;
out vec4 o;

uint h(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
float rnd(inout uint s) { s = h(s); return float(s >> 8) / 16777216.0; }
vec4 lire(int i) { return texelFetch(uAg, ivec2(i & 1023, i >> 10), 0); }
vec2 dir(float a) { return vec2(cos(a), sin(a)); }
bool dedans(vec2 p) { return p.x >= 1.0 && p.y >= 1.0 && p.x < uTaille.x - 1.0 && p.y < uTaille.y - 1.0; }
ivec2 cel(vec2 p) { return clamp(ivec2(p * uK), ivec2(0), ivec2(uCellules) - 1); }
bool vivant(ivec2 c) { return texelFetch(uTer, c, 0).r > 0.5; }
float sentir(vec2 p, float aller) {
  if (!dedans(p)) return -1e4;
  ivec2 c = cel(p);
  vec4 e = texelFetch(uEnv, c, 0);
  vec4 te = texelFetch(uTer, c, 0);
  if (e.r > 0.5 || te.r < 0.5) return -1e4;   // les parcelles restent dans le territoire du blob
  vec2 tr = texelFetch(uTr, c, 0).rg;
  // Saturation : au-delà de uSat, une veine attire moins (les parcelles ne peuvent pas toutes s'y entasser)
  // L'avoine (canal G) attire aussi, mais plafonnée : le blob la couvre sans s'y entasser tout entier
  float t = tr.r / (1.0 + (tr.r * tr.r) / (uSat * uSat)) ;
  float od = texture(uOd, p / uTaille).r;
  // L'odeur ne guide que les éclaireurs, là où il n'y a pas encore de piste : sinon tout le blob glisserait d'un bloc
  // le front jeune attire : les parcelles s'y précipitent et tirent des veines depuis l'arrière
  // Va-et-vient (comme le flux du protoplasme) : à l'aller, le front jeune attire ; au retour, le cœur ancien et l'avoine.
  // Ce trafic dans les deux sens creuse des veines qui relient le front à l'arrière.
  // à l'aller, la jeunesse est lue aussi en flou large (niveau de mipmap) : le front se sent de loin, même au bout d'un couloir
  float but = aller > 0.5 ? te.g + 2.0 * textureLod(uTer, p / uTaille, uLod).g : (1.0 - te.g) * 0.6 + min(tr.g, 1.0) * 0.8;
  return t + uFront * but + uFood * od * (1.0 - smoothstep(0.0, 0.3 * uSat, tr.r)) - uSalt * e.b;
}
bool mur(vec2 p) { return !dedans(p) || texelFetch(uEnv, cel(p), 0).r > 0.5; }
bool bloque(vec2 p) { return mur(p) || !vivant(cel(p)); }

void main() {
  ivec2 fc = ivec2(gl_FragCoord.xy);
  int i = fc.y * 1024 + fc.x;
  vec4 a = texelFetch(uAg, fc, 0);
  if (i >= uActif) { o = a; return; }
  uint s = h(uint(i) * 1664525u ^ h(uGraine));
  // Nouvelle spore : disque autour du point semé
  if (i >= uSporeA && i < uSporeB) {
    vec2 p;
    for (int k = 0; k < 6; k++) {
      float r = sqrt(rnd(s)) * uSpore.z, t = rnd(s) * 6.2831853;
      p = uSpore.xy + r * dir(t);
      if (!mur(p)) break;
    }
    o = vec4(p, rnd(s) * 6.2831853, rnd(s) < 0.5 ? 1.0 : 0.0); return;
  }
  vec2 p = a.xy; float ang = a.z;
  bool replacer = i >= uCroitA && i < uCroitB;
  if (!replacer && (!dedans(p) || !vivant(cel(p)) || (uCoupe.z > 0.0 && distance(p, uCoupe.xy) < uCoupe.z))) replacer = true;
  if (!replacer) {
    // Navette : à l'aller jusqu'au front, au retour jusqu'au cœur ancien ou à l'avoine, puis demi-tour
    float al = a.w;
    float ici = texelFetch(uTer, cel(p), 0).g, mange = texelFetch(uTr, cel(p), 0).g;
    float bascule = al > 0.5 ? (ici > 0.85 ? 0.04 : 0.0012) : ((ici < 0.12 || mange > 0.3) ? 0.04 : 0.0012);
    if (rnd(s) < bascule) al = 1.0 - al;
    a.w = al;
    float F = sentir(p + uSD * dir(ang), al);
    float FG = sentir(p + uSD * dir(ang + uSA), al);
    float FD = sentir(p + uSD * dir(ang - uSA), al);
    if (F >= FG && F >= FD) {}
    else if (F < FG && F < FD) ang += (rnd(s) < 0.5 ? 1.0 : -1.0) * uRA;
    else if (FG > FD) ang += uRA;
    else ang -= uRA;
    ang += (rnd(s) - 0.5) * 0.08;
    if (uRetr > 0.0 && max(F, max(FG, FD)) < uSeuil && rnd(s) < uRetr) replacer = true;
  }
  if (replacer) {
    // Copie la position d'un agent vivant (hors de la zone coupée), avec un léger écart
    int lim = max(uParents, 1);
    vec2 q = p; bool trouve = false;
    for (int k = 0; k < 5; k++) {
      vec2 b = lire(int(rnd(s) * float(lim))).xy;
      if (dedans(b) && vivant(cel(b)) && (uCoupe.z <= 0.0 || distance(b, uCoupe.xy) > uCoupe.z)) { q = b; trouve = true; break; }
    }
    if (!trouve && !dedans(q)) q = clamp(q, vec2(2.0), uTaille - 2.0);
    o = vec4(q + (vec2(rnd(s), rnd(s)) - 0.5) * 0.8, rnd(s) * 6.2831853, rnd(s) < 0.5 ? 1.0 : 0.0); return;
  }
  vec2 np = p + uV * dir(ang);
  if (bloque(np)) { ang = rnd(s) * 6.2831853; np = p; }
  o = vec4(np, ang, a.w);
}`;


// Territoire du blob : R = vivant, G = jeunesse (1 à la naissance, décroît), B = mucus (là où il est déjà passé).
// Le front (cellules jeunes) gagne les cellules voisines au hasard, plus vite vers l'avoine, moins vite sur son propre mucus.
// Une cellule vieillie meurt si aucune veine ni avoine ne la retient : il ne reste que le réseau.
const FS_TERRAIN = ENTETE + `
uniform sampler2D uTer, uTr, uEnv, uOd;
uniform vec2 uCellules; uniform float uK, uCroit, uDecJ, uSat, uFood, uTemps, uMucus;
uniform vec3 uSpore, uCoupe; uniform uint uGraine;
out vec4 o;
uint h(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
float hh(vec2 q) { return float(h(uint(int(q.x) * 73856093) ^ h(uint(int(q.y) * 19349663))) >> 8) / 16777216.0; }
float bruit(vec2 q) {
  vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), m = ivec2(uCellules) - 1;
  vec4 t = texelFetch(uTer, c, 0), e = texelFetch(uEnv, c, 0);
  vec2 p = (vec2(c) + 0.5) / uK;
  uint s = h(uint(c.x) * 1973u ^ uint(c.y) * 9277u ^ h(uGraine));
  float r = float(s >> 8) / 16777216.0;
  if (e.r > 0.5) { o = vec4(0.0); return; }
  if (uCoupe.z > 0.0 && distance(p, uCoupe.xy) < uCoupe.z) { o = vec4(0.0, 0.0, t.b, 1.0); return; }
  if (uSpore.z > 0.0 && distance(p, uSpore.xy) < uSpore.z * 1.5) { o = vec4(1.0); return; }
  if (t.r > 0.5) {
    float j = t.g * uDecJ;
    float tr = texelFetch(uTr, c, 0).r;
    if (tr > uSat * 0.12 || e.g > 0.08) j = max(j, 0.06);      // une veine ou de l'avoine la garde en vie
    // une cellule du bord qui touche un terrain encore jamais exploré reste un front actif
    if (t.g > 0.4) {
      bool frontiere = false;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        ivec2 q = clamp(c + ivec2(x, y), ivec2(0), m);
        vec4 v = texelFetch(uTer, q, 0);
        if (v.r < 0.5 && v.b < 0.3 && texelFetch(uEnv, q, 0).r < 0.5) frontiere = true;
      }
      if (frontiere) j = max(j, 0.75);
    }
    if (j < 0.05 && r < 0.15) { o = vec4(0.0, 0.0, t.b, 1.0); return; }
    o = vec4(1.0, j, 1.0, 1.0); return;
  }
  float n = 0.0, tous = 0.0, jm = 0.0, nourri = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 q = clamp(c + ivec2(x, y), ivec2(0), m);
    vec4 v = texelFetch(uTer, q, 0);
    if (v.r > 0.5) { tous += 1.0; jm = max(jm, v.g); if (v.g > 0.4) n += 1.0; }
    nourri = max(nourri, texelFetch(uTr, q, 0).r);
  }
  float muc = t.b * uMucus;
  // une cellule presque entourée est comblée : le front reste une nappe pleine, sans trous de bruit
  if (tous >= 6.0 && jm > 0.4) { o = vec4(1.0, jm * 0.97, 1.0, 1.0); return; }
  if (n == 0.0) { o = vec4(0.0, 0.0, muc, 1.0); return; }
  // lobes : le front avance par vagues inégales, qui dérivent lentement
  float lobe = 0.25 + 1.5 * bruit(p * 0.011 + vec2(uTemps * 0.04, -uTemps * 0.03)) * (0.6 + 0.8 * bruit(p * 0.05 - uTemps * 0.1));
  float od = texture(uOd, p * uK / uCellules).r;
  // le front n'avance vite que s'il est nourri : des parcelles doivent y arriver (sinon il rampe à peine)
  float flux = 0.3 + 0.7 * smoothstep(0.02 * uSat, 0.3 * uSat, nourri);
  float pr = uCroit * flux * pow(n / 5.0, 1.5) * lobe * (1.0 + uFood * od) * (1.0 - 0.8 * min(t.b, 1.0)) * (1.0 - min(e.b * 1.5, 1.0));
  o = r < pr ? vec4(1.0) : vec4(0.0, 0.0, muc, 1.0);
}`;

const VS_DEPOT = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uAg; uniform int uActif; uniform float uK; uniform vec2 uCellules; uniform float uTaillePoint;
void main() {
  int i = gl_VertexID;
  gl_PointSize = uTaillePoint;
  if (i >= uActif) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; }
  vec2 p = texelFetch(uAg, ivec2(i & 1023, i >> 10), 0).xy * uK;
  gl_Position = vec4((floor(p) + 0.5) / uCellules * 2.0 - 1.0, 0.0, 1.0);
}`;
const FS_DEPOT = ENTETE + `uniform vec4 uValeur; out vec4 o; void main() { o = uValeur; }`;

const FS_DIFFUSION = ENTETE + `
uniform sampler2D uTr, uEnv; uniform vec2 uCellules; uniform float uK, uDecroit, uDiff, uEmet; uniform vec3 uCoupe;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), m = ivec2(uCellules) - 1;
  vec2 somme = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) somme += texelFetch(uTr, clamp(c + ivec2(x, y), ivec2(0), m), 0).rg;
  vec2 v = mix(texelFetch(uTr, c, 0).rg, somme / 9.0, uDiff) * uDecroit;
  vec4 e = texelFetch(uEnv, c, 0);
  v.g += e.g * uEmet;   // l'avoine émet dans un canal à part : il attire sans s'afficher
  if (e.r > 0.5) v = vec2(0.0);
  vec2 p = (vec2(c) + 0.5) / uK;
  if (uCoupe.z > 0.0 && distance(p, uCoupe.xy) < uCoupe.z) v.r = 0.0;
  o = vec4(min(v, vec2(6e4)), 0.0, 1.0);
}`;

// Recopie de la piste lors d'un redimensionnement (même position en px)
const FS_COPIE = ENTETE + `
uniform sampler2D uSrc; uniform vec2 uEchelle; out vec4 o;
void main() { o = texture(uSrc, gl_FragCoord.xy * uEchelle); }`;

const FS_AFFICHAGE = ENTETE + `
uniform sampler2D uTr, uOd, uTer; uniform vec2 uEcran, uTaille; uniform vec2 uTexel;
uniform vec3 uCol, uSombre, uClair; uniform float uGain, uOdeur, uFond; uniform int uMode;
out vec4 o;
float dens(vec2 uv) { return 1.0 - exp(-texture(uTr, uv).r * uGain); }
void main() {
  vec2 px = vec2(gl_FragCoord.x, uEcran.y - gl_FragCoord.y) / uEcran;  // 0..1, haut = 0
  float c = dens(px);
  vec3 col; float a;
  if (uMode == 0) {
    // Matière : gelée en relief, éclairée d'en haut à gauche
    float dx = dens(px + vec2(uTexel.x, 0.0)) - dens(px - vec2(uTexel.x, 0.0));
    float dy = dens(px + vec2(0.0, uTexel.y)) - dens(px - vec2(0.0, uTexel.y));
    vec3 n = normalize(vec3(-dx * 3.0, dy * 3.0, 1.0));
    vec3 l = normalize(vec3(-0.5, 0.6, 0.75));
    float diff = clamp(dot(n, l), 0.0, 1.0);
    float spec = pow(max(dot(reflect(-l, n), vec3(0.0, 0.0, 1.0)), 0.0), 18.0);
    col = mix(uSombre, uCol, smoothstep(0.0, 0.45, c));
    col = mix(col, uClair, smoothstep(0.8, 1.0, c) * 0.45);
    col *= 0.72 + 0.4 * diff;
    col += spec * 0.3 * smoothstep(0.1, 0.6, c);
    a = smoothstep(0.015, 0.25, c) * (0.5 + 0.5 * c);
  } else if (uMode == 1) {
    // Veines : aplat net, la couleur exacte au cœur des veines
    col = mix(uCol, uClair, smoothstep(0.85, 1.0, c) * 0.5);
    a = smoothstep(0.04, 0.55, c);
  } else {
    // Agents : la piste en voile léger, les agents sont dessinés par-dessus
    col = uCol; a = c * uFond;
  }
  // Territoire sous les veines : mucus laissé derrière, nappe vivante, front jeune plus dense avec un liseré
  // petit flou à 5 points : un bord net mais sans le grain de la croissance cellule par cellule
  vec2 d2 = uTexel * 1.6;
  vec4 te = (texture(uTer, px) * 2.0 + texture(uTer, px + vec2(d2.x, 0.0)) + texture(uTer, px - vec2(d2.x, 0.0))
           + texture(uTer, px + vec2(0.0, d2.y)) + texture(uTer, px - vec2(0.0, d2.y))) / 6.0;
  float viv = smoothstep(0.4, 0.6, te.r);
  float jeune = smoothstep(0.55, 1.0, te.g) * viv;
  float bord = smoothstep(0.2, 0.5, te.r) * (1.0 - smoothstep(0.5, 0.8, te.r)) * smoothstep(0.4, 0.9, te.g);
  float an = (1.0 - viv) * min(te.b, 1.0) * 0.04 + viv * (0.035 + 0.5 * jeune) + bord * 0.6;
  vec3 cn = mix(uSombre, uCol, 0.35 + 0.65 * jeune);
  if (uMode != 2) { col = (col * a + cn * an * (1.0 - a)) / max(a + an * (1.0 - a), 1e-4); a = a + an * (1.0 - a); }
  // Odeur de l'avoine : lignes de niveau discrètes
  if (uOdeur > 0.0) {
    float od = texture(uOd, px).r;
    float f = od * 12.0, w = fwidth(f);
    float ecart = abs(fract(f + 0.5) - 0.5);
    float ligne = (1.0 - smoothstep(0.5 * w, 1.5 * w, ecart)) * step(0.01, od);
    float al = ligne * 0.28 * (1.0 - a);
    col = (col * a + uCol * al) / max(a + al, 1e-4); a += al;
  }
  o = vec4(col * a, a);
}`;

const VS_POINTS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uAg; uniform int uActif; uniform vec2 uTaille; uniform float uTaillePoint;
void main() {
  int i = gl_VertexID;
  gl_PointSize = uTaillePoint;
  if (i >= uActif) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; }
  vec2 p = texelFetch(uAg, ivec2(i & 1023, i >> 10), 0).xy / uTaille;
  gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}`;
const FS_POINTS = ENTETE + `uniform vec4 uValeur; out vec4 o; void main() { o = uValeur; }`;

function compiler(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let k = 0; k < n; k++) { const nom = gl.getActiveUniform(p, k).name; u[nom] = gl.getUniformLocation(p, nom); }
  return { p, u };
}

const rgbf = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

export const PARAMS_DEFAUT = {
  angleCapteurs: 30,   // degrés
  distanceCapteurs: 10, // px
  virage: 32,          // degrés
  vitesse: 1.1,        // px par pas
  depot: 1,
  evaporation: 0.12,   // part perdue par pas
  diffusion: 0.85,
  croissance: 0.35,    // par seconde
  population: 250000,
  retraction: 0.25,
  saturation: 0.5,    // épaisseur des veines
  memoire: 40,        // s
  front: 1,
  densite: 0.13,
  attirance: 2.8,
  sel: 1,
  emission: 1.6,
};

export function creerPhysarum(canvas) {
  const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false });
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
  let prog;
  try {
    prog = {
      agents: compiler(gl, VS_PLEIN, FS_AGENTS),
      depot: compiler(gl, VS_DEPOT, FS_DEPOT),
      diffusion: compiler(gl, VS_PLEIN, FS_DIFFUSION),
      copie: compiler(gl, VS_PLEIN, FS_COPIE),
      affichage: compiler(gl, VS_PLEIN, FS_AFFICHAGE),
      terrain: compiler(gl, VS_PLEIN, FS_TERRAIN),
      points: compiler(gl, VS_POINTS, FS_POINTS),
    };
  } catch (e) { console.error(e); return null; }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  function texture(w, h, interne, format, type, filtre, donnees = null) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, interne, w, h, 0, format, type, donnees);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtre);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtre);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function fbo(t) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return f;
  }
  function lier(unite, t) { gl.activeTexture(gl.TEXTURE0 + unite); gl.bindTexture(gl.TEXTURE_2D, t); }

  const agents = [0, 1].map(() => { const t = texture(CAP_L, CAP_L, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST); return { t, f: fbo(t) }; });
  let pistes = null, terrains = null, env = texture(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST, new Uint8Array(4));
  let odeur = texture(1, 1, gl.R16F, gl.RED, gl.FLOAT, gl.LINEAR, new Float32Array(1));
  let a = 0, p = 0, tp = 0;

  const S = {
    gl, L: 1, H: 1, k: 1, cw: 1, ch: 1,
    actif: 0, graine: 1, spores: [],
    couleurs: { teinte: [1, 0.9, 0.25], sombre: [0.6, 0.45, 0.1], clair: [1, 1, 0.85] },
  };

  S.redimensionner = function (L, H, k) {
    const cw = Math.max(2, Math.round(L * k)), ch = Math.max(2, Math.round(H * k));
    const anciennes = pistes, ancien = { cw: S.cw, ch: S.ch, k: S.k };
    pistes = [0, 1].map(() => { const t = texture(cw, ch, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR); return { t, f: fbo(t) }; });
    const anciensT = terrains;
    terrains = [0, 1].map(() => {
      const t = texture(cw, ch, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      return { t, f: fbo(t) };
    });
    for (const q of [...pistes, ...terrains]) { gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    for (const q of terrains) { gl.bindTexture(gl.TEXTURE_2D, q.t); gl.generateMipmap(gl.TEXTURE_2D); }
    if (anciennes) {
      // même position en px : cellule (x, y) → px = x / k → ancienne coordonnée = px × k_ancien / taille_ancienne
      gl.useProgram(prog.copie.p);
      lier(0, anciennes[p].t); gl.uniform1i(prog.copie.u.uSrc, 0);
      gl.uniform2f(prog.copie.u.uEchelle, ancien.k / k / ancien.cw, ancien.k / k / ancien.ch);
      gl.bindFramebuffer(gl.FRAMEBUFFER, pistes[0].f); gl.viewport(0, 0, cw, ch); gl.disable(gl.BLEND);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      lier(0, anciensT[tp].t);
      gl.bindFramebuffer(gl.FRAMEBUFFER, terrains[0].f);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      for (const q of [...anciennes, ...anciensT]) { gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); }
    }
    p = 0; tp = 0;
    Object.assign(S, { L, H, k, cw, ch });
    // milieu vide tant que objets.js n'a rien envoyé
    gl.bindTexture(gl.TEXTURE_2D, env);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  };

  S.majMilieu = function (source) {
    gl.bindTexture(gl.TEXTURE_2D, env);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
  };
  S.majOdeur = function (donnees, w, h) {
    gl.bindTexture(gl.TEXTURE_2D, odeur);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, donnees);
  };
  S.couleurs = function (c) { S._col = { teinte: rgbf(c.teinte), sombre: rgbf(c.sombre), clair: rgbf(c.clair) }; };
  S.couleurs({ teinte: "#f7e641", sombre: "#a8870f", clair: "#fffbd6" });

  // Semer une spore : n agents dans un disque de rayon r
  S.semer = function (x, y, n = 1500, r = 14) { S.spores.push({ x, y, n, r }); };
  S.vider = function () {
    S.actif = 0; S.spores.length = 0; S.temps = 0; S.aire = 0;
    for (const q of [...pistes, ...terrains]) { gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    for (const q of terrains) { gl.bindTexture(gl.TEXTURE_2D, q.t); gl.generateMipmap(gl.TEXTURE_2D); }
  };

  function plein(f, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  S.pas = function (P, dt, coupe = null) {
    const max = Math.min(CAP, Math.max(1000, Math.round(P.population)));
    // Spores en attente (une par pas)
    let spA = 0, spB = 0, sp = null;
    const parents = Math.min(S.actif, max);
    if (S.spores.length) {
      sp = S.spores.shift();
      const n = Math.min(sp.n, max);
      if (S.actif + n <= max) { spA = S.actif; spB = S.actif + n; S.actif = spB; }
      else { spA = Math.floor(Math.random() * Math.max(1, S.actif - n)); spB = spA + n; } // plein : on recycle une tranche
    }
    // Croissance de la masse : le nombre de parcelles suit la surface du territoire (densité ≈ réseau de veines)
    const cible = Math.min(max, Math.max(sp ? sp.n : 0, Math.round(S.aire * (P.densite ?? 0.13))));
    let crA = S.actif, crB = S.actif;
    if (parents > 0 && S.actif < cible) {
      const n = Math.max(1, Math.round(S.actif * 1.2 * dt));
      crB = Math.min(cible, S.actif + n);
    } else if (!sp && S.actif > cible * 1.15 && S.actif > 2000) {
      // territoire qui recule : des parcelles en fin de liste s'endorment (elles sont interchangeables)
      S.actif = Math.max(cible, Math.round(S.actif * (1 - 0.6 * dt))); crA = crB = S.actif;
    }
    if (S.actif > max) { S.actif = max; crA = crB = max; }
    S.actif = crB;
    const echelle = P.depot / Math.max(0.02, P.evaporation);
    const sat = echelle * P.saturation;
    gl.disable(gl.BLEND);

    // 0. Territoire : le front avance, les zones sans veine meurent après leur durée de vie
    S.temps = (S.temps || 0) + dt;
    const vie = 4 + 26 * Math.pow(1 - Math.min(1, P.retraction), 1.5);   // secondes
    const w = prog.terrain.u;
    gl.useProgram(prog.terrain.p);
    lier(0, terrains[tp].t); lier(1, pistes[p].t); lier(2, env); lier(3, odeur);
    gl.uniform1i(w.uTer, 0); gl.uniform1i(w.uTr, 1); gl.uniform1i(w.uEnv, 2); gl.uniform1i(w.uOd, 3);
    gl.uniform2f(w.uCellules, S.cw, S.ch); gl.uniform1f(w.uK, S.k);
    gl.uniform1f(w.uCroit, Math.min(1, P.croissance * 0.9 / S.k));
    gl.uniform1f(w.uDecJ, Math.exp(-dt * 3 / vie));
    gl.uniform1f(w.uSat, sat); gl.uniform1f(w.uFood, P.attirance * 0.8); gl.uniform1f(w.uTemps, S.temps);
    gl.uniform1f(w.uMucus, Math.exp(-dt / Math.max(1, P.memoire ?? 40)));
    gl.uniform3f(w.uSpore, sp ? sp.x : 0, sp ? sp.y : 0, sp ? sp.r : 0);
    gl.uniform3f(w.uCoupe, coupe ? coupe.x : 0, coupe ? coupe.y : 0, coupe ? coupe.r : 0);
    gl.uniform1ui(w.uGraine, (S.graine = (S.graine * 1103515245 + 12345) >>> 0));
    plein(terrains[1 - tp].f, S.cw, S.ch);
    tp = 1 - tp;
    if ((S.compte = (S.compte || 0) + 1) % 15 === 1) mesurerAire();

    if (S.actif === 0) { return; }
    const rows = Math.ceil(S.actif / CAP_L);
    const d2r = Math.PI / 180;

    // 1. Agents : capter, tourner, avancer
    const u = prog.agents.u;
    gl.useProgram(prog.agents.p);
    lier(0, agents[a].t); lier(1, pistes[p].t); lier(2, env); lier(3, odeur); lier(4, terrains[tp].t);
    gl.uniform1i(u.uAg, 0); gl.uniform1i(u.uTr, 1); gl.uniform1i(u.uEnv, 2); gl.uniform1i(u.uOd, 3); gl.uniform1i(u.uTer, 4);
    gl.uniform2f(u.uTaille, S.L, S.H); gl.uniform2f(u.uCellules, S.cw, S.ch); gl.uniform1f(u.uK, S.k);
    gl.uniform1f(u.uSA, P.angleCapteurs * d2r); gl.uniform1f(u.uSD, P.distanceCapteurs); gl.uniform1f(u.uRA, P.virage * d2r);
    gl.uniform1f(u.uV, P.vitesse);
    // la piste vaut ~depot / evaporation dans une veine : l'attirance et le sel sont exprimés dans cette échelle
    gl.uniform1f(u.uFood, P.attirance * sat * 0.25); gl.uniform1f(u.uSalt, P.sel * echelle * 3);
    gl.uniform1f(u.uSat, sat); gl.uniform1f(u.uFront, sat * 0.9 * (P.front ?? 1)); gl.uniform1f(u.uLod, Math.log2(140 * S.k));
    // la rétraction n'agit qu'une fois le blob proche de sa taille maximale : la masse se redistribue au lieu de grandir
    gl.uniform1f(u.uRetr, P.retraction * 0.03 * Math.pow(Math.min(1, S.actif / max), 6)); gl.uniform1f(u.uSeuil, sat * 0.08);
    gl.uniform1i(u.uActif, S.actif); gl.uniform1i(u.uCroitA, crA); gl.uniform1i(u.uCroitB, crB); gl.uniform1i(u.uParents, parents);
    gl.uniform1i(u.uSporeA, spA); gl.uniform1i(u.uSporeB, spB);
    gl.uniform3f(u.uSpore, sp ? sp.x : 0, sp ? sp.y : 0, sp ? sp.r : 0);
    gl.uniform3f(u.uCoupe, coupe ? coupe.x : 0, coupe ? coupe.y : 0, coupe ? coupe.r : 0);
    gl.uniform1ui(u.uGraine, (S.graine = (S.graine * 1103515245 + 12345) >>> 0));
    plein(agents[1 - a].f, CAP_L, rows);
    a = 1 - a;

    // 2. Dépôt de piste (points additifs)
    gl.useProgram(prog.depot.p);
    lier(0, agents[a].t);
    gl.uniform1i(prog.depot.u.uAg, 0); gl.uniform1i(prog.depot.u.uActif, S.actif);
    gl.uniform1f(prog.depot.u.uK, S.k); gl.uniform2f(prog.depot.u.uCellules, S.cw, S.ch);
    gl.uniform1f(prog.depot.u.uTaillePoint, 1);
    gl.uniform4f(prog.depot.u.uValeur, P.depot, 0, 0, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, pistes[p].f); gl.viewport(0, 0, S.cw, S.ch);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, S.actif);
    gl.disable(gl.BLEND);

    // 3. Diffusion et évaporation
    const v = prog.diffusion.u;
    gl.useProgram(prog.diffusion.p);
    lier(0, pistes[p].t); lier(1, env);
    gl.uniform1i(v.uTr, 0); gl.uniform1i(v.uEnv, 1);
    gl.uniform2f(v.uCellules, S.cw, S.ch); gl.uniform1f(v.uK, S.k);
    gl.uniform1f(v.uDecroit, 1 - P.evaporation); gl.uniform1f(v.uDiff, P.diffusion);
    gl.uniform1f(v.uEmet, P.emission * 0.25);
    gl.uniform3f(v.uCoupe, coupe ? coupe.x : 0, coupe ? coupe.y : 0, coupe ? coupe.r : 0);
    plein(pistes[1 - p].f, S.cw, S.ch);
    p = 1 - p;
  };

  // Affichage dans le canvas (taille = px CSS × dpr, gérée par l'appelant)
  // Surface vivante : moyenne du canal R par la dernière réduction de mipmap, lue une fois tous les 15 pas
  const fboMesure = gl.createFramebuffer(), lu = new Float32Array(4);
  function mesurerAire() {
    const t = terrains[tp].t, niveau = Math.floor(Math.log2(Math.max(S.cw, S.ch)));
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboMesure);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, niveau);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, lu);
    S.aire = Math.max(0, lu[0]) * S.cw * S.ch;
  }
  S.aire = 0;

  S.dessiner = function (P, o) {
    const w = canvas.width, h = canvas.height, c = S._col;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.BLEND);
    const u = prog.affichage.u;
    gl.useProgram(prog.affichage.p);
    lier(0, pistes[p].t); lier(1, odeur); lier(2, terrains[tp].t);
    gl.uniform1i(u.uTr, 0); gl.uniform1i(u.uOd, 1); gl.uniform1i(u.uTer, 2);
    gl.uniform2f(u.uEcran, w, h); gl.uniform2f(u.uTexel, 1.2 / S.cw, 1.2 / S.ch);
    gl.uniform3fv(u.uCol, c.teinte); gl.uniform3fv(u.uSombre, c.sombre); gl.uniform3fv(u.uClair, c.clair);
    const echelle = P.depot / Math.max(0.02, P.evaporation);
    gl.uniform1f(u.uGain, (o.eclat || 1) * 1.4 / echelle);
    gl.uniform1f(u.uOdeur, o.odeur ? 1 : 0);
    gl.uniform1f(u.uFond, 0.35);
    gl.uniform1i(u.uMode, o.mode === "veines" ? 1 : o.mode === "agents" ? 2 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (o.mode === "agents" && S.actif) {
      const q = prog.points.u;
      gl.useProgram(prog.points.p);
      lier(0, agents[a].t);
      gl.uniform1i(q.uAg, 0); gl.uniform1i(q.uActif, S.actif); gl.uniform2f(q.uTaille, S.L, S.H);
      gl.uniform1f(q.uTaillePoint, Math.max(1, Math.round(w / S.L)));
      const al = Math.min(0.9, Math.max(0.12, 60000 / S.actif));
      gl.uniform4f(q.uValeur, c.teinte[0] * al, c.teinte[1] * al, c.teinte[2] * al, al);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.POINTS, 0, S.actif);
      gl.disable(gl.BLEND);
    }
  };

  S.liberer = function () {
    for (const q of [...agents, ...(pistes || [])]) { gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); }
    gl.deleteTexture(env); gl.deleteTexture(odeur);
    for (const k in prog) gl.deleteProgram(prog[k].p);
  };
  S.capacite = CAP;
  return S;
}
