// Conversion en ASCII sur le GPU, en une passe plein écran.
// Pour chaque pixel : on retrouve sa case, on mesure la luminosité moyenne de la source
// dans cette case (4 échantillons), on choisit le caractère de densité correspondante
// dans la planche, puis on lit le pixel du caractère.
// Mode contours : un filtre de Sobel sur les cases voisines donne l'orientation des arêtes,
// remplacées par | / _ \ quand elles sont assez marquées.
import * as THREE from "three";

const vertex = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const fragment = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 sortie;

uniform sampler2D uSource;
uniform sampler2D uPlanche;
uniform float uASource;      // 0 : rien à convertir
uniform vec2 uRes;           // taille du dessin en pixels
uniform vec2 uCase;          // taille d'une case en pixels
uniform vec4 uCadre;         // uv écran vers uv source : échelle.xy, décalage.zw
uniform vec2 uGrille;        // colonnes, lignes de la planche
uniform float uNb;           // nombre de caractères de remplissage
uniform float uContraste, uLumiere, uInverser, uLineaire;
uniform float uCouleurs;     // 0 : teinte unie, 1 : couleurs d'origine
uniform vec3 uTeinte;
uniform float uContours, uSeuil;
uniform float uBrut;         // 1 : affiche la source telle quelle (comparaison)

vec4 lire(vec2 uvEcran) {
  vec2 uv = uvEcran * uCadre.xy + uCadre.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  vec4 c = texture(uSource, uv);
  if (uLineaire > 0.5) c.rgb = pow(max(c.rgb, 0.0), vec3(1.0 / 2.2));
  return c;
}

float lum(vec4 c) {
  float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  l = clamp((l - 0.5) * uContraste + 0.5 + uLumiere, 0.0, 1.0);
  l = mix(l, 1.0 - l, uInverser);
  return l * c.a;
}

// Couleur moyenne d'une case (4 échantillons)
vec4 caseMoyenne(vec2 cel) {
  vec4 s = vec4(0.0);
  s += lire((cel + vec2(0.25, 0.25)) * uCase / uRes);
  s += lire((cel + vec2(0.75, 0.25)) * uCase / uRes);
  s += lire((cel + vec2(0.25, 0.75)) * uCase / uRes);
  s += lire((cel + vec2(0.75, 0.75)) * uCase / uRes);
  return s * 0.25;
}
float lumCase(vec2 cel) { return lum(lire((cel + 0.5) * uCase / uRes)); }

void main() {
  vec2 px = gl_FragCoord.xy;
  if (uBrut > 0.5) { vec4 c = lire(px / uRes); sortie = vec4(c.rgb * c.a, c.a); return; }
  if (uASource < 0.5) { sortie = vec4(0.0); return; }

  vec2 continu = px / uCase;
  vec2 cel = floor(continu);
  vec2 dedans = continu - cel;

  vec4 src = caseMoyenne(cel);
  float l = lum(src);
  float indice = floor(l * (uNb - 1.0) + 0.5);

  if (uContours > 0.5) {
    float a = lumCase(cel + vec2(-1.0, 1.0)), b = lumCase(cel + vec2(0.0, 1.0)), c = lumCase(cel + vec2(1.0, 1.0));
    float d = lumCase(cel + vec2(-1.0, 0.0)), f = lumCase(cel + vec2(1.0, 0.0));
    float g = lumCase(cel + vec2(-1.0, -1.0)), h = lumCase(cel + vec2(0.0, -1.0)), i = lumCase(cel + vec2(1.0, -1.0));
    float gx = (c + 2.0 * f + i) - (a + 2.0 * d + g);
    float gy = (a + 2.0 * b + c) - (g + 2.0 * h + i);
    float m = length(vec2(gx, gy));
    if (m > uSeuil) {
      // Orientation du gradient sur [0, pi), découpée en 4 secteurs
      float ang = atan(gy, gx);
      if (ang < 0.0) ang += 3.14159265;
      float s = floor(ang / 0.78539816 + 0.5);
      // gradient horizontal : arête verticale |, à 45° : \, vertical : _, à 135° : /
      float k = s == 0.0 || s == 4.0 ? 0.0 : s == 1.0 ? 3.0 : s == 2.0 ? 2.0 : 1.0;
      indice = uNb + k;
      l = max(l, 0.75);
    }
  }

  vec2 tuile = vec2(mod(indice, uGrille.x), floor(indice / uGrille.x));
  vec2 uvP = vec2((tuile.x + dedans.x) / uGrille.x, 1.0 - (tuile.y + 1.0 - dedans.y) / uGrille.y);
  vec2 grad = 1.0 / uGrille;
  float encre = textureGrad(uPlanche, uvP, dFdx(continu) * grad, dFdy(continu) * grad).a;

  vec3 coul;
  if (uCouleurs > 0.5) {
    float mx = max(max(src.r, src.g), max(src.b, 0.04));
    coul = src.rgb / mx * mix(0.45, 1.0, l);
  } else {
    coul = uTeinte * mix(0.4, 1.0, l);
  }
  sortie = vec4(coul * encre, encre);
}
`;

export function creerMateriau() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: vertex,
    fragmentShader: fragment,
    depthTest: false, depthWrite: false,
    blending: THREE.NoBlending,
    uniforms: {
      uSource: { value: null },
      uPlanche: { value: null },
      uASource: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uCase: { value: new THREE.Vector2(10, 16) },
      uCadre: { value: new THREE.Vector4(1, 1, 0, 0) },
      uGrille: { value: new THREE.Vector2(16, 2) },
      uNb: { value: 10 },
      uContraste: { value: 1.2 },
      uLumiere: { value: 0 },
      uInverser: { value: 0 },
      uLineaire: { value: 0 },
      uCouleurs: { value: 0 },
      uTeinte: { value: new THREE.Vector3(1, 1, 1) },
      uContours: { value: 0 },
      uSeuil: { value: 0.6 },
      uBrut: { value: 0 },
    },
  });
}
