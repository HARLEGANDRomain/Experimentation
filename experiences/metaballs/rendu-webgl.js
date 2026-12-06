// Rendu WebGL2 en deux passes.
// 1. Tampon : chaque forme est dessinée comme un carré (instancié) qui ajoute exp(-d / k) au champ,
//    en mélange additif dans une texture flottante (R = somme, G = somme pondérée par la nuance).
// 2. Composition : D = -k ln(somme) donne la distance au contour fusionné ; on en tire l'aplat,
//    les contours ou les lignes de niveau, avec un anticrénelage calculé sur D.

import { GLSL_SDF, ETENDUE, porteeNoyau } from "./formes.js";

const VS_TAMPON = /* glsl */ `#version 300 es
layout(location = 0) in vec2 coin;
layout(location = 1) in vec4 a0; // x, y, rayon, rotation
layout(location = 2) in vec4 a1; // type A, type B, mélange, nuance
uniform vec2 taille;
uniform float k;
uniform float portee;
out vec2 vP;
out float vR;
flat out vec4 vA0;
flat out vec4 vA1;
void main() {
  float R = a0.z * ${ETENDUE.toFixed(2)} + portee;
  vP = coin * R; vR = R;
  vA0 = a0; vA1 = a1;
  vec2 p = (a0.xy + vP) / taille * 2.0 - 1.0;
  gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
}`;

const FS_TAMPON = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
in float vR;
flat in vec4 vA0;
flat in vec4 vA1;
uniform float k;
uniform float n;       // 0 : exponentielle ; sinon (1 - d / L)^n
uniform float portee;  // L
out vec4 sortie;
${GLSL_SDF}
void main() {
  float c = cos(vA0.w), s = sin(vA0.w);
  vec2 p = vec2(c * vP.x + s * vP.y, -s * vP.x + c * vP.y);
  float r = vA0.z;
  float d = sdfForme(int(vA1.x + 0.5), p, r);
  if (vA1.z > 0.001) d = mix(d, sdfForme(int(vA1.y + 0.5), p, r), vA1.z);
  float w;
  if (n > 0.0) w = pow(max(1.0 - max(d, -6.0 * k) / portee, 0.0), n);
  else {
    w = exp(-max(d, -6.0 * k) / k);
    w *= smoothstep(vR, vR * 0.8, length(vP)); // s'éteint avant le bord du carré
  }
  sortie = vec4(w, w * vA1.w, 0.0, 0.0);
}`;

const VS_ECRAN = /* glsl */ `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() { gl_Position = vec4(P[gl_VertexID], 0.0, 1.0); }`;

const FS_ECRAN = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D champ;
uniform vec2 resolution;   // pixels de l'écran
uniform vec2 texel;        // taille d'un texel du champ (en uv)
uniform float pxTexel;     // pixels CSS par texel
uniform float k;
uniform float n;
uniform float portee;
uniform int style;         // 0 plein, 1 contour, 2 niveaux
uniform vec3 sombre, teinte, clair;
uniform float temps;
out vec4 sortie;

float distChamp(float S) {
  if (n > 0.0) return S > 0.0 ? portee * (1.0 - pow(S, 1.0 / n)) : portee * 1.5;
  return S > 1e-6 ? -k * log(S) : 14.0 * k;
}

void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  vec4 f = texture(champ, uv);
  float S = f.r;
  float D = distChamp(S);
  float nu = S > 1e-6 ? clamp(f.g / S, 0.0, 1.0) : 0.5;
  float aa = max(fwidth(D), 0.35);
  vec3 corps = mix(sombre, teinte, nu);
  vec3 col = vec3(0.0); float a = 0.0;

  if (style == 0) {
    // Plein : aplat net, la nuance de chaque forme se mélange avec ses voisines
    float dedans = clamp(0.5 - D / aa, 0.0, 1.0);
    col = corps * dedans;
    a = dedans;
  } else if (style == 1) {
    float trait = 1.0 - smoothstep(1.1, 1.1 + aa, abs(D));
    float dedans = clamp(0.5 - D / aa, 0.0, 1.0);
    float voile = dedans * 0.10;
    float halo = exp(-abs(D) / 9.0) * 0.35;
    col = clair * trait + teinte * (halo * (1.0 - trait)) + corps * voile;
    a = max(trait, max(halo * 0.9, voile));
  } else {
    // Lignes de niveau espacées de 12 px, comme une carte topographique
    float esp = 12.0;
    float q = D / esp;
    float fd = abs(fract(q + 0.5) - 0.5) * esp;
    float ligne = 1.0 - smoothstep(0.55, 0.55 + aa * 1.2, fd);
    float principal = 1.0 - smoothstep(1.2, 1.2 + aa, abs(D));
    float portee = D < 0.0 ? 1.0 - smoothstep(0.0, 140.0, -D) * 0.55 : 1.0 - smoothstep(0.0, 5.5 * esp, D);
    float dedans = clamp(0.5 - D / aa, 0.0, 1.0);
    vec3 c = mix(teinte * 0.8, corps, dedans);
    col = c * ligne * portee * 0.85 + clair * principal + corps * dedans * 0.08;
    a = max(max(ligne * portee * 0.85, principal), dedans * 0.08);
  }
  sortie = vec4(col, clamp(a, 0.0, 1.0));
}`;

function compiler(gl, vs, fs) {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  return prog;
}

export const rgb01 = (hex) => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

export function creerRenduGL(canvas, couleurs) {
  const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
  let pTampon, pEcran;
  try { pTampon = compiler(gl, VS_TAMPON, FS_TAMPON); pEcran = compiler(gl, VS_ECRAN, FS_ECRAN); }
  catch (e) { console.warn("Metaballs : WebGL indisponible", e); return null; }

  const U = (p, n) => gl.getUniformLocation(p, n);
  const uT = { taille: U(pTampon, "taille"), k: U(pTampon, "k"), n: U(pTampon, "n"), portee: U(pTampon, "portee") };
  const uE = Object.fromEntries(["champ", "resolution", "texel", "pxTexel", "k", "n", "portee", "style", "sombre", "teinte", "clair", "temps"].map((n) => [n, U(pEcran, n)]));

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const bCoin = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bCoin);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const bInst = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bInst);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(2, 1);
  gl.bindVertexArray(null);
  let donnees = new Float32Array(8 * 256);

  const tex = gl.createTexture(), fbo = gl.createFramebuffer();
  let tw = 0, th = 0;
  function taillerChamp(w, h) {
    if (w === tw && h === th) return;
    tw = w; th = h;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  const C = { sombre: rgb01(couleurs.sombre), teinte: rgb01(couleurs.teinte), clair: rgb01(couleurs.clair) };
  const STYLES = { plein: 0, contour: 1, niveaux: 2 };

  return {
    gl: true,
    couleurs(c) { C.sombre = rgb01(c.sombre); C.teinte = rgb01(c.teinte); C.clair = rgb01(c.clair); },
    dessiner(formes, L, H, dpr, opts) {
      const k = opts.fusion, noyau = opts.noyau || 0, portee = porteeNoyau(noyau, k);
      // Champ à la résolution CSS (le champ est lisse, le contour est anticrénelé ensuite à pleine résolution)
      const q = Math.min(1, 1600 / Math.max(L, H));
      const w = Math.max(1, Math.round(L * q)), h = Math.max(1, Math.round(H * q));
      taillerChamp(w, h);

      let n = 0;
      if (donnees.length < formes.length * 8) donnees = new Float32Array(formes.length * 8 + 256);
      for (const f of formes) {
        const r = f.r * f.e;
        if (r < 0.5) continue;
        const o = n * 8;
        donnees[o] = f.x; donnees[o + 1] = f.y; donnees[o + 2] = r; donnees[o + 3] = f.rot;
        donnees[o + 4] = f.a; donnees[o + 5] = f.b; donnees[o + 6] = f.m; donnees[o + 7] = f.nuance;
        n++;
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (n) {
        gl.useProgram(pTampon);
        gl.uniform2f(uT.taille, L, H); gl.uniform1f(uT.k, k); gl.uniform1f(uT.n, noyau); gl.uniform1f(uT.portee, portee);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.blendEquation(gl.FUNC_ADD);
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, bInst);
        gl.bufferData(gl.ARRAY_BUFFER, donnees.subarray(0, n * 8), gl.DYNAMIC_DRAW);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
        gl.bindVertexArray(null);
        gl.disable(gl.BLEND);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(pEcran);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(uE.champ, 0);
      gl.uniform2f(uE.resolution, canvas.width, canvas.height);
      gl.uniform2f(uE.texel, 1 / w, 1 / h);
      gl.uniform1f(uE.pxTexel, 1 / q);
      gl.uniform1f(uE.k, k); gl.uniform1f(uE.n, noyau); gl.uniform1f(uE.portee, portee);
      gl.uniform1i(uE.style, STYLES[opts.style] ?? 0);
      gl.uniform3fv(uE.sombre, C.sombre); gl.uniform3fv(uE.teinte, C.teinte); gl.uniform3fv(uE.clair, C.clair);
      gl.uniform1f(uE.temps, opts.temps || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
