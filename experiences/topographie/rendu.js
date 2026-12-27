// Rendu WebGL2. Le terrain est une grille de triangles soulevée par une texture d'altitudes ; toutes les lignes
// sont calculées dans le shader de fragment, à épaisseur constante en pixels, que la carte soit à plat ou inclinée.
// Les parties vides restent transparentes (le fond commun se voit dessous) mais cachent les lignes situées derrière.
import { DIST } from "./camera.js";

const M = 320; // mailles par côté
export const MAX_COTES = 24;

const COMMUN = `#version 300 es
precision highp float;
uniform sampler2D uAlt; uniform float uN;
// Interpolation bicubique en 4 lectures : des courbes lisses à partir d'une grille grossière
float alt(vec2 uv) {
  vec2 p = uv * (uN - 1.0), i = floor(p), f = p - i;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3;
  vec2 a = (i - 1.0 + w1 / g0 + 0.5) / uN, b = (i + 1.0 + w3 / g1 + 0.5) / uN;
  return g0.y * (g0.x * texture(uAlt, a).r + g1.x * texture(uAlt, vec2(b.x, a.y)).r) + g1.y * (g0.x * texture(uAlt, vec2(a.x, b.y)).r + g1.x * texture(uAlt, b).r);
}`;
const PROJ = `
uniform vec4 uRot; uniform vec3 uCible; uniform vec2 uCentre, uEcran; uniform float uRelief, uMer;
vec4 projeter(vec2 p, float h, float avance) {
  vec2 q = p - uCible.xy; float z = max(h, uMer) * uRelief;
  float x1 = q.x * uRot.x - q.y * uRot.y, y1 = q.x * uRot.y + q.y * uRot.x;
  float w = ${DIST.toFixed(2)} + y1 * uRot.w - z * uRot.z;
  vec2 s = uCentre + vec2(x1, -(y1 * uRot.z + z * uRot.w)) * uCible.z / w;
  vec2 c = s / uEcran * 2.0 - 1.0;
  return vec4(c.x * w, -c.y * w, ((w - avance) - ${DIST.toFixed(2)}) * 0.4 * w, w);
}`;

const VS = `${COMMUN}${PROJ}
in vec2 aUv; out vec2 vUv;
void main() { vUv = aUv; gl_Position = projeter(aUv * 2.0 - 1.0, alt(aUv), 0.0); }`;

const FS = `${COMMUN}
in vec2 vUv; out vec4 sortie;
uniform float uMer, uRelief, uPas, uDpr, uTrait, uT, uOnde, uIso, uIsoA, uLumiere, uHaut, uBas;
uniform int uEffet, uCouleur, uNbCotes;
uniform vec4 uVoir;   // courbes, maîtresses, eau, forêts
uniform vec2 uVoir2;  // falaises, cotes
uniform vec3 uTeinte;
uniform vec4 uCotes[${MAX_COTES}]; uniform vec2 uCotes2[${MAX_COTES}]; // x, y (px), cos, sin / demi-largeur, opacité
uniform float uHautEcran;

const vec3 BLANC = vec3(0.95, 0.945, 0.92), EAU = vec3(0.36, 0.72, 1.0), BOIS = vec3(0.47, 0.83, 0.52), ROCHE = vec3(0.80, 0.70, 0.95);
float hasard(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float bruit(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f);
  return mix(mix(hasard(i), hasard(i + vec2(1, 0)), f.x), mix(hasard(i + vec2(0, 1)), hasard(i + 1.0), f.x), f.y); }

// Une ligne à chaque valeur entière de v, large de l px. dv : variation de v d'un pixel à l'autre.
float lignes(float v, float dv, float l) {
  l *= uDpr;
  float d = abs(fract(v - 0.5) - 0.5) / max(dv, 1e-6);
  float t = 1.0 - smoothstep(l * 0.5 - 0.5, l * 0.5 + 0.7, d);
  return mix(t, min(1.0, l * dv), smoothstep(0.3, 0.75, dv)); // trop serrées pour l'écran : un gris moyen
}
float ligne(float v, float dv, float l) { l *= uDpr; return 1.0 - smoothstep(l * 0.5 - 0.5, l * 0.5 + 0.7, abs(v) / max(dv, 1e-6)); }

vec4 acc = vec4(0.0);
void poser(vec3 c, float a) { a = clamp(a, 0.0, 1.0); acc = vec4(c * a, a) + acc * (1.0 - a); }
vec3 rampe(float t) { t = clamp(t, 0.0, 1.0);
  vec3 a = vec3(0.36, 0.30, 0.95), b = vec3(0.10, 0.76, 0.78), c = uTeinte, d = vec3(1.0, 0.93, 0.80);
  return t < 0.33 ? mix(a, b, t / 0.33) : t < 0.7 ? mix(b, c, (t - 0.33) / 0.37) : mix(c, d, (t - 0.7) / 0.3); }
vec3 couleur(vec3 carte, float t) { return uCouleur == 0 ? carte : uCouleur == 1 ? uTeinte : uCouleur == 2 ? BLANC : rampe(t); }

void main() {
  vec2 dx = dFdx(vUv), dy = dFdy(vUv);
  float h = alt(vUv), dh = length(vec2(dFdx(h), dFdy(h)));
  float e = 1.5 / uN;
  vec2 g = vec2(alt(vUv + vec2(e, 0)) - alt(vUv - vec2(e, 0)), alt(vUv + vec2(0, e)) - alt(vUv - vec2(0, e))) / (4.0 * e); // pente du terrain
  float pente = length(g), rel = (h - uBas) / max(uHaut - uBas, 0.05);
  mat2 J = mat2(dx, dy); float det = abs(determinant(J));
  mat2 versPx = det > 1e-14 ? inverse(J) : mat2(0.0);
  float parPx = sqrt(max(det, 1e-14)); // taille d'un pixel sur le terrain
  bool eau = h < uMer;
  vec2 lum = vec2(cos(uLumiere), sin(uLumiere));

  // Les cotes d'altitude coupent les courbes, comme sur une carte imprimée
  float coupe = 1.0;
  if (uVoir2.y > 0.5) { vec2 px = vec2(gl_FragCoord.x, uHautEcran - gl_FragCoord.y) / uDpr;
    for (int i = 0; i < uNbCotes; i++) { vec2 d = px - uCotes[i].xy; vec2 q = abs(vec2(d.x * uCotes[i].z + d.y * uCotes[i].w, -d.x * uCotes[i].w + d.y * uCotes[i].z));
      coupe = min(coupe, 1.0 - uCotes2[i].y * step(q.x, uCotes2[i].x) * step(q.y, 8.0)); } }

  float v = h / uPas, dv = dh / uPas, k = floor(v);
  vec3 cL = couleur(BLANC, rel), cM = couleur(BLANC, rel);

  if (eau && uVoir.z > 0.5) {
    // Eau : tirets horizontaux qui dérivent, et courbes de profondeur fines
    vec3 c = couleur(EAU, 0.05);
    float prof = clamp((uMer - h) / 0.3, 0.0, 1.0);
    poser(c, 0.10 + 0.05 * prof);
    vec2 p = vUv * vec2(1.0, 92.0); float rang = floor(p.y + 0.5);
    float tiret = smoothstep(0.42, 0.52, bruit(vec2(vUv.x * 26.0 + rang * 7.7 + uT * (0.25 + 0.2 * hasard(vec2(rang, 3.0))), rang * 3.1)));
    poser(c, lignes(p.y, length(vec2(dFdx(p.y), dFdy(p.y))), 1.0) * tiret * (0.62 - 0.38 * prof));
    float f = (uMer - h) / (uPas * 1.0);
    poser(c, lignes(f, dv, 0.8) * step(0.5, f) * 0.38);
  } else if (uEffet == 2) {
    // Strates : des feuilles découpées, empilées, avec leur ombre portée
    float kb = floor(uBas / uPas), t = (k - kb) / max(1.0, floor(uHaut / uPas) - kb);
    vec3 c = uCouleur == 3 ? rampe(t) * mix(0.35, 0.95, t) : mix(vec3(0.075, 0.078, 0.095), uCouleur == 2 ? BLANC : uTeinte, 0.04 + 0.86 * t * t);
    float o = 0.0;
    for (int i = 1; i <= 5; i++) o = max(o, step(k + 0.5, floor(alt(vUv + lum * float(i) * 0.0032) / uPas)) * (1.0 - float(i - 1) / 5.5));
    c *= 1.0 - 0.62 * o;
    poser(c, 1.0);
    if (uVoir.x > 0.5) poser(mix(c, BLANC, 0.5), lignes(v, dv, uTrait) * coupe * 0.5);
  } else if (uEffet == 3) {
    // Hachures : un trait par case, dans le sens de la pente, plus long et plus épais quand ça descend fort
    vec2 cases = vec2(150.0), q = vUv * cases, q0 = floor(q - 0.5);
    float s = 0.0;
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
      vec2 id = q0 + vec2(i, j), c = (id + 0.5 + (vec2(hasard(id), hasard(id + 7.7)) - 0.5) * 0.35) / cases;
      vec2 gc = vec2(alt(c + vec2(e, 0)) - alt(c - vec2(e, 0)), alt(c + vec2(0, e)) - alt(c - vec2(0, e))) / (4.0 * e);
      float pc = length(gc); if (pc < 0.02) continue;
      vec2 dir = gc / pc; float clair = 0.5 + 0.5 * dot(dir, -lum);
      float fort = smoothstep(0.05, 1.5, pc), demi = (0.06 + 0.56 * fort) / cases.x;
      vec2 d = vUv - c; float le = clamp(dot(d, dir), -demi, demi);
      float dist = length(versPx * (d - dir * le)), l = (0.6 + 3.4 * fort * clair * clair) * uTrait * uDpr;
      s = max(s, (1.0 - smoothstep(l * 0.5 - 0.5, l * 0.5 + 0.7, dist)) * (0.12 + 0.88 * smoothstep(0.0, 0.7, fort)) * (0.3 + 0.7 * clair));
    }
    poser(cL, s);
  } else if (uEffet == 4) {
    // Profils : des coupes parallèles, le relief ne se lit que par leur ondulation
    float y = vUv.y * 84.0, d = length(vec2(dFdx(y), dFdy(y)));
    poser(cL, lignes(y, d, 1.35 * uTrait) * (0.35 + 0.65 * clamp(rel * 1.3, 0.0, 1.0)));
  } else if (uEffet == 5) {
    // Trame : un point par case, plus gros en altitude
    vec2 cases = vec2(130.0), c = (floor(vUv * cases) + 0.5) / cases;
    float hc = clamp((alt(c) - uBas) / max(uHaut - uBas, 0.05), 0.0, 1.0);
    float r = (0.06 + 0.40 * hc) / cases.x / parPx, d = length(versPx * (vUv - c));
    poser(couleur(BLANC, hc), (1.0 - smoothstep(r - 0.6, r + 0.6, d)) * (0.45 + 0.55 * hc));
  } else {
    // Courbes de niveau, simples ou éclairées (plus épaisses et plus claires du côté de la lumière)
    float l = uTrait, a = 0.62, aM = 1.0;
    if (uEffet == 1) { float c = pente > 1e-4 ? dot(g / pente, -lum) : 0.0; // 1 : versant face à la lumière
      l *= 0.55 + 2.3 * abs(c); a = c > 0.0 ? 0.35 + 0.65 * c : 0.34 + 0.1 * c; aM = a;
      if (uCouleur != 2) { cL = mix(couleur(BLANC, rel) * (uCouleur == 0 ? uTeinte : vec3(1.0)), couleur(BLANC, rel), smoothstep(-0.1, 0.6, c)); cM = cL; } }
    if (uVoir.x > 0.5) poser(cL, lignes(v, dv, l) * a * coupe);
    if (uVoir.y > 0.5) poser(cM, lignes(v / 5.0, dv / 5.0, l * (uEffet == 1 ? 1.35 : 2.5)) * aM * coupe);
  }

  bool carte = uEffet < 3;
  // Forêts : semis de points sur les pentes douces
  if (carte && !eau && uVoir.w > 0.5) {
    vec2 cases = vec2(150.0), id = floor(vUv * cases), c = (id + 0.5 + (vec2(hasard(id + 1.3), hasard(id + 5.1)) - 0.5) * 0.5) / cases;
    float hc = alt(c), m = bruit(c * 9.0 + 3.0) * 0.7 + bruit(c * 24.0) * 0.3;
    float dedans = smoothstep(0.47, 0.53, m) * step(uMer + 0.03, hc) * smoothstep(0.66, 0.56, (hc - max(uBas, uMer)) / max(uHaut - max(uBas, uMer), 0.05)) * smoothstep(1.5, 1.1, pente);
    float r = min(0.17 / cases.x / parPx, 2.1 * uDpr);
    poser(couleur(BOIS, rel), (1.0 - smoothstep(r - 0.6, r + 0.6, length(versPx * (vUv - c)))) * dedans * 0.9);
  }
  // Falaises : hachures serrées là où la pente dépasse le seuil
  if (carte && !eau && uVoir2.x > 0.5) {
    float s = (vUv.x + vUv.y) * 170.0;
    poser(couleur(ROCHE, rel), lignes(s, length(vec2(dFdx(s), dFdy(s))), 1.0) * smoothstep(2.1, 2.4, pente) * 0.8);
  }
  // Rivage
  if (uVoir.z > 0.5) poser(couleur(EAU, 0.05), ligne(h - uMer, dh, 2.2));
  // Onde : une lueur qui monte en altitude
  if (uOnde >= 0.0) { float d = (h - mix(uBas - 0.1, uHaut + 0.25, uOnde)); float q = d < 0.0 ? exp(d * 16.0) : exp(-d * 90.0);
    acc.rgb += (acc.rgb * 1.6 + uTeinte * acc.a * 0.6 + uTeinte * 0.05) * q; acc.a = clamp(max(acc.a, max(acc.r, max(acc.g, acc.b))), 0.0, 1.0); }
  // Courbe sous le pointeur
  if (uIsoA > 0.0 && !(eau && uVoir.z > 0.5)) { poser(uTeinte, uIsoA * 0.22 * exp(-abs(h - uIso) / max(dh, 1e-6) / (5.0 * uDpr))); poser(uTeinte, uIsoA * ligne(h - uIso, dh, 2.2)); }

  // Bords du terrain
  vec2 b = abs(vUv * 2.0 - 1.0); float bord = length(max(b - 0.7, 0.0)) / 0.3;
  sortie = acc * (1.0 - smoothstep(0.62, 1.0, bord));
  if (bord > 1.0) discard;
}`;

// Rubans posés sur le terrain : cours d'eau et trait de coupe
const VS_R = `${COMMUN}${PROJ}
in vec2 aA, aB; in vec4 aInfo; uniform float uDpr; // début, fin du segment / bout, côté, largeur, distance
out float vC, vD, vL, vA; in float aAlpha;
void main() {
  vec2 p = mix(aA, aB, aInfo.x);
  vec4 a = projeter(aA, alt(aA * 0.5 + 0.5), 0.012), b = projeter(aB, alt(aB * 0.5 + 0.5), 0.012);
  vec2 d = (b.xy / b.w - a.xy / a.w) * uEcran; float n = length(d); d = n > 1e-5 ? d / n : vec2(1, 0);
  vL = aInfo.z * 0.5 * uDpr; float m = vL + 1.0; vC = aInfo.y * m; vD = aInfo.w; vA = aAlpha;
  vec4 c = aInfo.x < 0.5 ? a : b;
  c.xy += (vec2(-d.y, d.x) * vC + d * (aInfo.x * 2.0 - 1.0) * 0.4) / uDpr / uEcran * 2.0 * c.w;
  gl_Position = c;
}`;
const FS_R = `#version 300 es
precision highp float;
in float vC, vD, vL, vA; out vec4 sortie; uniform vec3 uC; uniform float uT, uTirets;
void main() {
  float a = (1.0 - smoothstep(vL - 0.5, vL + 0.7, abs(vC))) * vA;
  float c = fract(vD * uTirets - uT);
  a *= uTirets > 20.0 ? step(c, 0.6) : 0.62 + 0.38 * smoothstep(0.55, 0.95, c);
  sortie = vec4(uC * a, a);
}`;

export function creerRendu(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  if (!gl) return null;
  function programme(vs, fs, attributs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); p["s" + type] = s; }
    attributs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(p["s" + gl.VERTEX_SHADER]) || gl.getShaderInfoLog(p["s" + gl.FRAGMENT_SHADER]) || gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const nom = gl.getActiveUniform(p, i).name; u[nom.replace("[0]", "")] = gl.getUniformLocation(p, nom); }
    return { p, u };
  }
  const terrain = programme(VS, FS, ["aUv"]), ruban = programme(VS_R, FS_R, ["aA", "aB", "aInfo", "aAlpha"]);

  // Grille de triangles
  const uv = new Float32Array((M + 1) * (M + 1) * 2), idx = new Uint32Array(M * M * 6);
  for (let j = 0, k = 0; j <= M; j++) for (let i = 0; i <= M; i++) { uv[k++] = i / M; uv[k++] = j / M; }
  for (let j = 0, k = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i; idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + M + 1; idx[k++] = a + 1; idx[k++] = a + M + 2; idx[k++] = a + M + 1; }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

  // Segments de ruban : 6 sommets de 9 nombres par segment
  const vaoR = gl.createVertexArray(), bufR = gl.createBuffer(); gl.bindVertexArray(vaoR); gl.bindBuffer(gl.ARRAY_BUFFER, bufR);
  [[0, 2, 0], [1, 2, 2], [2, 4, 4], [3, 1, 8]].forEach(([a, n, o]) => { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, n, gl.FLOAT, false, 36, o * 4); });
  gl.bindVertexArray(null);
  let tampon = new Float32Array(9 * 6 * 4000);

  const tex = gl.createTexture(); let texN = 0;
  const cotesA = new Float32Array(MAX_COTES * 4), cotesB = new Float32Array(MAX_COTES * 2);

  function camera(u, C, dpr) {
    gl.uniform4f(u.uRot, C.ca, C.sa, C.ci, C.si); gl.uniform3f(u.uCible, C.x, C.y, C.f); gl.uniform2f(u.uCentre, C.cx, C.cy); gl.uniform2f(u.uEcran, C.L, C.H);
    gl.uniform1f(u.uRelief, C.relief); gl.uniform1f(u.uMer, C.mer); gl.uniform1f(u.uDpr, dpr);
  }
  // traits : liste de { pts: [x, y, ...], n, largeur(i), alpha(i) }
  function dessinerRubans(traits, C, dpr, N, couleur, t, tirets) {
    let k = 0;
    for (const r of traits) {
      let dist = 0;
      for (let i = 0; i + 1 < r.n; i++) {
        if (k + 54 > tampon.length) break;
        const ax = r.pts[i * 2], ay = r.pts[i * 2 + 1], bx = r.pts[i * 2 + 2], by = r.pts[i * 2 + 3], d = Math.hypot(bx - ax, by - ay);
        for (const [b, c] of [[0, -1], [1, -1], [0, 1], [0, 1], [1, -1], [1, 1]]) {
          tampon[k++] = ax; tampon[k++] = ay; tampon[k++] = bx; tampon[k++] = by; tampon[k++] = b; tampon[k++] = c;
          tampon[k++] = r.largeur(i + b); tampon[k++] = dist + b * d; tampon[k++] = r.alpha(i + b);
        }
        dist += d;
      }
    }
    if (!k) return;
    gl.useProgram(ruban.p); gl.bindVertexArray(vaoR); gl.bindBuffer(gl.ARRAY_BUFFER, bufR); gl.bufferData(gl.ARRAY_BUFFER, tampon.subarray(0, k), gl.DYNAMIC_DRAW);
    const u = ruban.u; camera(u, C, dpr); gl.uniform1i(u.uAlt, 0); gl.uniform1f(u.uN, N); gl.uniform3fv(u.uC, couleur); gl.uniform1f(u.uT, t); gl.uniform1f(u.uTirets, tirets);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, k / 9);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  return {
    gl,
    dessiner(relief, C, o) {
      const N = relief.N, dpr = o.dpr;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      if (texN !== N) {
        texN = N; gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, N, N, 0, gl.RED, gl.FLOAT, relief.H);
        for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
      } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RED, gl.FLOAT, relief.H);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      gl.useProgram(terrain.p); gl.bindVertexArray(vao);
      const u = terrain.u; camera(u, C, dpr);
      gl.uniform1i(u.uAlt, 0); gl.uniform1f(u.uN, N); gl.uniform1f(u.uPas, o.pas); gl.uniform1f(u.uTrait, o.trait); gl.uniform1f(u.uT, o.t);
      gl.uniform1f(u.uOnde, o.onde); gl.uniform1f(u.uIso, o.iso); gl.uniform1f(u.uIsoA, o.isoA); gl.uniform1f(u.uLumiere, o.lumiere);
      gl.uniform1f(u.uHaut, o.haut); gl.uniform1f(u.uBas, o.bas); gl.uniform1i(u.uEffet, o.effet); gl.uniform1i(u.uCouleur, o.couleur);
      gl.uniform4f(u.uVoir, o.voir.courbes, o.voir.maitresses, o.voir.eau, o.voir.forets); gl.uniform2f(u.uVoir2, o.voir.falaises, o.voir.cotes);
      gl.uniform3fv(u.uTeinte, o.teinte); gl.uniform1f(u.uHautEcran, canvas.height);
      const n = Math.min(MAX_COTES, o.cotes.length);
      for (let i = 0; i < n; i++) { const c = o.cotes[i]; cotesA.set([c.sx, c.sy, Math.cos(c.angle), Math.sin(c.angle)], i * 4); cotesB.set([c.demi, c.a], i * 2); }
      gl.uniform1i(u.uNbCotes, n); gl.uniform4fv(u.uCotes, cotesA); gl.uniform2fv(u.uCotes2, cotesB);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
      if (o.cours.length) dessinerRubans(o.cours, C, dpr, N, o.couleurCours, o.t * 0.5, 9);
      if (o.coupe) dessinerRubans([o.coupe], C, dpr, N, o.teinte, 0, 34);
      gl.bindVertexArray(null);
    },
  };
}
