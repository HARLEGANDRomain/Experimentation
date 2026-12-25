// Rendu des câbles. La physique (fils.js) donne une ligne de points par câble ; ils sont rangés dans une texture,
// et la carte graphique construit les tubes autour : brins torsadés, spirales, tresses.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { creerFils, TYPES, NOEUD } from "./fils.js";
import { alea } from "./disposition.js";

const LT = 72; // points par ligne de la texture

const SOMMET = /* glsl */ `
  attribute vec4 aFil;   // ligne dans la texture, position le long du câble (0 à 1), nombre de points, longueur en m
  attribute vec4 aBrin;  // angle autour du tube, rayon, écart à l'axe, torsion (rad/m)
  attribute vec2 aPhase; // phase du brin, motif (0 lisse, 1 tresse)
  uniform sampler2D points; uniform float lignes;
  varying vec3 vMotif; varying float vHaut;
  vec3 pt(float i,float r){ return texelFetch(points,ivec2(int(clamp(i,0.,aFil.z-1.)),int(r)),0).xyz; }
  void tube(out vec3 P,out vec3 N){
    float s=aFil.y*(aFil.z-1.), i=min(floor(s),aFil.z-2.), f=s-i, r=aFil.x*2.;
    vec3 a=pt(i-1.,r), b=pt(i,r), c=pt(i+1.,r), d=pt(i+2.,r);
    if(i<.5) a=2.*b-c; if(i>aFil.z-2.5) d=2.*c-b;
    vec3 p=.5*(2.*b+(c-a)*f+(2.*a-5.*b+4.*c-d)*f*f+(3.*b-a-3.*c+d)*f*f*f);
    vec3 T=normalize((c-a)+2.*(2.*a-5.*b+4.*c-d)*f+3.*(3.*b-a-3.*c+d)*f*f+vec3(1e-6));
    vec3 n=mix(pt(i,r+1.),pt(i+1.,r+1.),f); n=normalize(n-T*dot(n,T)); vec3 m=cross(T,n);
    float L=aFil.y*aFil.w, h=aPhase.x+L*aBrin.w; vec3 e=cos(h)*n+sin(h)*m, q=-sin(h)*n+cos(h)*m;
    // Repère du brin : suit son hélice
    float k=aBrin.z*aBrin.w; vec3 t2=normalize(T+q*k); vec3 u=e, w=cross(t2,u);
    p+=e*aBrin.z*smoothstep(0.,.03,min(aFil.y,1.-aFil.y)+step(aBrin.z,.015));
    N=normalize(cos(aBrin.x)*u+sin(aBrin.x)*w); P=p+N*aBrin.y; vMotif=vec3(L/aBrin.y,aBrin.x,aPhase.y);
  }`;

function brancherSommet(s, uniforms) {
  Object.assign(s.uniforms, uniforms);
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + SOMMET)
    .replace("#include <beginnormal_vertex>", "vec3 cP,cN; tube(cP,cN); vec3 objectNormal=cN;")
    .replace("#include <begin_vertex>", "vec3 transformed=cP; vHaut=(modelMatrix*vec4(cP,1.)).y;");
}

// Matière commune : caoutchouc sombre, tresse tissée, fondu dans le blanc vers le haut
export function matieresCables(vide, occ, MAX, lueurs) {
  const u = { points: { value: null }, lignes: { value: 1 }, vide, ...lueurs.uniforms, spheres: occ, fondu: { value: new THREE.Vector2(4.4, 6.3) } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  m.onBeforeCompile = (s) => {
    brancherSommet(s, u);
    s.vertexShader = s.vertexShader.replace("#include <fog_vertex>", "vPos=(modelMatrix*vec4(transformed,1.)).xyz; vNor=normalize(mat3(modelMatrix)*objectNormal);").replace("#include <common>", "#include <common>\nvarying vec3 vPos, vNor;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vMotif, vPos, vNor; varying float vHaut; uniform float vide; uniform vec2 fondu; uniform vec4 spheres[${MAX}];\n${lueurs.glsl}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float fx=fwidth(vMotif.x)*.5; if(vMotif.z>.5){ float a=vMotif.x*1.1, b=vMotif.y*4.; float ch=step(0.,sin(a+b)*sin(a-b)); diffuseColor.rgb*=mix(mix(.55,1.75,ch),1.1,smoothstep(.4,1.4,fx)); }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=vMotif.z>.5?.85:.46;")
      .replace("#include <aomap_fragment>", `float ao=1.; vec3 nw=normalize(vNor); for(int k=0;k<${MAX};k++){ float r=spheres[k].w; vec3 d=spheres[k].xyz-vPos; float l2=dot(d,d); if(r<=0.||l2>r*r*9.) continue; float l=sqrt(l2); ao*=1.-clamp(.55+.45*dot(nw,d/l),0.,1.)*min(.7,r*r/l2*.5); }
        reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=ao*ao; reflectedLight.directDiffuse*=mix(ao,1.,.4);
        if(nuit>0.){ vec3 V=normalize(cameraPosition-vPos); reflectedLight.directDiffuse+=nuit*lueurs(vPos,nw,-1,.25)*diffuseColor.rgb*mix(ao,1.,.5)*34.+nuit*diffuseColor.rgb*.02; reflectedLight.directSpecular+=nuit*lueurs(vPos,reflect(-V,nw),-1,0.)*.45; }`)
      .replace("#include <opaque_fragment>", "outgoingLight*=vide; outgoingLight=mix(outgoingLight,mix(vec3(.93)*vide,vec3(.003),nuit),smoothstep(fondu.x,fondu.y,vHaut));\n#include <opaque_fragment>");
  };
  const ombre = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  ombre.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + SOMMET).replace("#include <begin_vertex>", "vec3 cP,cN; tube(cP,cN); vec3 transformed=cP; vHaut=0.;"); };
  // Pièces rigides (prises, colliers) : même fondu, sans déformation
  const piece = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  piece.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { vide, fondu: u.fondu, nuit: lueurs.nuit });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying float vHaut;").replace("#include <project_vertex>", "#include <project_vertex>\nvec4 wH=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwH=instanceMatrix*wH;\n#endif\nvHaut=(modelMatrix*wH).y;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vHaut; uniform float vide, nuit; uniform vec2 fondu;").replace("#include <opaque_fragment>", "outgoingLight*=vide; outgoingLight=mix(outgoingLight,mix(vec3(.93)*vide,vec3(.003),nuit),smoothstep(fondu.x,fondu.y,vHaut));\n#include <opaque_fragment>");
  };
  return { m, ombre, piece, u };
}

function teinter(g, c) { const n = g.attributes.position.count, k = new THREE.Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); g.deleteAttribute("uv"); return g; }
const cyl = (r0, r1, h, y, c, s = 16) => teinter(new THREE.CylinderGeometry(r0, r1, h, s).translate(0, y, 0), c);
// Bouts de câble, le long de -y : prise française, fiche ronde
const PRISE = () => mergeGeometries([cyl(0.0115, 0.016, 0.034, -0.012, "#161618"), cyl(0.0195, 0.0195, 0.036, -0.045, "#161618", 20), ...[-1, 1].map((s) => cyl(0.0024, 0.0024, 0.02, -0.072, "#c9cbcc", 8).translate(s * 0.0095, 0, 0))]);
const FICHE = () => mergeGeometries([cyl(0.0085, 0.0085, 0.034, -0.015, "#1a1a1c", 12), cyl(0.0062, 0.0062, 0.012, -0.037, "#b9a15a", 12), cyl(0.0016, 0.0016, 0.012, -0.048, "#c9cbcc", 6)]);
const EMBASE = () => mergeGeometries([teinter(new THREE.BoxGeometry(0.046, 0.014, 0.036).translate(0, 0.006, 0), "#0c0c0d"), cyl(0.0125, 0.0165, 0.04, 0.03, "#19191b", 14)]);

// Où placer les anneaux le long d'un câble (0 à 1). Les hélices en ont un nombre fixe par tour ;
// les autres câbles en ont peu dans les parties droites et davantage dans les virages.
function anneauxDe(c, T, L) {
  const tours = c.type === "spirale" ? 7 : T.brins === 2 ? 5 : 0;
  if (tours) { const n = Math.max(2, Math.ceil(L * T.tors / 6.283 * tours)); return Array.from({ length: n }, (_, a) => a / (n - 1)); }
  const P = c.pos, dir = (k) => { const a = Math.max(0, Math.min(c.n - 2, k)) * 3; return new THREE.Vector3(P[a + 3] - P[a], P[a + 4] - P[a + 1], P[a + 5] - P[a + 2]).normalize(); };
  const l = [0]; for (let k = 0; k < c.n - 1; k++) { const d = dir(k), v = Math.max(d.angleTo(dir(k - 1)), d.angleTo(dir(k + 1))), n = v > 0.3 ? 3 : v > 0.09 ? 2 : 1; for (let j = 1; j <= n; j++) l.push((k + j / n) / (c.n - 1)); }
  return l;
}

export function creerCables(posees, mode, matieres, graine) {
  const F = creerFils(posees, mode, graine), n = F.cables.length, groupe = new THREE.Group(), u = matieres.u, rnd = alea(graine + 3);
  const texels = new Float32Array(LT * n * 2 * 4), tex = new THREE.DataTexture(texels, LT, n * 2, THREE.RGBAFormat, THREE.FloatType);

  // ---------- Géométrie : anneaux le long de chaque brin ----------
  const fil = [], brin = [], phase = [], col = [], pos = [], idx = []; let base = 0; const C = new THREE.Color();
  F.cables.forEach((c, i) => {
    const T = TYPES[c.type], L = c.l * (c.n - 1), cotes = T.brins > 1 || c.type === "spirale" ? 4 : T.r > 0.012 ? 7 : T.r > 0.009 ? 6 : 5;
    const places = anneauxDe(c, T, L), anneaux = places.length;
    for (let b = 0; b < T.brins; b++) {
      C.set(T.brins === 2 && b ? "#1a1a1c" : c.coul); if (T.brins === 3) C.multiplyScalar([1, 0.6, 1.5][b]);
      for (let a = 0; a < anneaux; a++) for (let k = 0; k < cotes; k++) {
        fil.push(i, places[a], c.n, L); brin.push(k / cotes * 6.28318, T.r, T.e, T.tors); phase.push(b / T.brins * 6.28318, c.type === "tresse" ? 1 : 0); col.push(C.r, C.g, C.b); pos.push(0, 0, 0);
        if (a < anneaux - 1) { const o = base + a * cotes, p = o + k, q = o + (k + 1) % cotes; idx.push(p, q, q + cotes, p, q + cotes, p + cotes); }
      }
      base += anneaux * cotes;
    }
  });
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  for (const [nom, l, t] of [["position", pos, 3], ["normal", pos, 3], ["aFil", fil, 4], ["aBrin", brin, 4], ["aPhase", phase, 2], ["color", col, 3]]) g.setAttribute(nom, new THREE.Float32BufferAttribute(l, t));
  const maille = new THREE.Mesh(g, matieres.m); maille.customDepthMaterial = matieres.ombre; maille.frustumCulled = false; maille.castShadow = maille.receiveShadow = true;
  u.points.value = tex; groupe.add(maille);

  // ---------- Pièces ----------
  const pieces = [], instances = (geo, nb) => { const m = new THREE.InstancedMesh(geo, matieres.piece, Math.max(1, nb)); m.count = nb; m.frustumCulled = false; m.castShadow = true; groupe.add(m); pieces.push(m); return m; };
  const bouts = F.cables.flatMap((c) => (c.vers === "voisine" ? [[c, 0], [c, 1]] : [[c, 0]])), pend = F.cables.filter((c) => c.vers === "pend");
  const embases = instances(EMBASE(), bouts.length), prises = instances(PRISE(), pend.filter((c) => c.type === "secteur").length), fiches = instances(FICHE(), pend.filter((c) => c.type !== "secteur").length);
  const colliers = instances(mergeGeometries([cyl(1, 1, 1, 0, "#101012", 20), teinter(new THREE.BoxGeometry(0.3, 1.1, 0.4).translate(1.03, 0, 0), "#101012")]), F.colliers.length);

  let faisceau = null;
  if (mode === "noeud") { // le tronc commun, au-dessus du nœud : brins de grosseurs et de couleurs différentes
    const l = [], coul = ["#1b1b1e", "#151517", "#18305a", "#1c4632", "#651f28", "#54341f", "#26262a"];
    for (let b = 0; b < 24; b++) {
      const r0 = 0.012 + 0.062 * Math.sqrt(b / 24), a0 = b * 2.4, r = 0.009 + rnd() * 0.009, tw = 1.1 + rnd() * 0.5, p = Array.from({ length: 22 }, (_, i) => { const y = -0.05 + i * 0.16, a = a0 + y * tw, e = r0 * (1 + 0.12 * Math.sin(y * 3 + b)); return new THREE.Vector3(NOEUD[0] + Math.cos(a) * e, NOEUD[1] + y, NOEUD[2] + Math.sin(a) * e); });
      l.push(teinter(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 60, r, 7), coul[b % coul.length]));
    }
    for (const [y, r] of [[-0.02, 0.094], [0.06, 0.09], [0.5, 0.086], [1.15, 0.086]]) l.push(cyl(r, r, 0.016, 0, "#0f0f11", 28).translate(NOEUD[0], NOEUD[1] + y, NOEUD[2]));
    faisceau = new THREE.Mesh(mergeGeometries(l), matieres.piece); faisceau.castShadow = true; faisceau.frustumCulled = false; groupe.add(faisceau);
  }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), B = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), BAS = new THREE.Vector3(0, -1, 0);
  const caler = (m, i, P, a, b, axe) => { A.fromArray(P, a * 3); B.fromArray(P, b * 3).sub(A).normalize(); m.setMatrixAt(i, M.compose(A, Q.setFromUnitVectors(axe, B), S.setScalar(1))); };
  return {
    groupe, fils: F,
    maj() {
      F.cables.forEach((c, i) => {
        const P = c.pos, o = i * 2 * LT * 4, o2 = o + LT * 4; let nx = 0.3, ny = 0.1, nz = 1;
        for (let k = 0; k < c.n; k++) {
          const a = Math.max(0, k - 1) * 3, b = Math.min(c.n - 1, k + 1) * 3; let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2], l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
          const d = nx * tx + ny * ty + nz * tz; nx -= d * tx; ny -= d * ty; nz -= d * tz; l = Math.hypot(nx, ny, nz); if (l < 1e-3) { nx = ty; ny = -tx; nz = 0.01; l = Math.hypot(nx, ny, nz); } nx /= l; ny /= l; nz /= l;
          texels[o + k * 4] = P[k * 3]; texels[o + k * 4 + 1] = P[k * 3 + 1]; texels[o + k * 4 + 2] = P[k * 3 + 2]; texels[o2 + k * 4] = nx; texels[o2 + k * 4 + 1] = ny; texels[o2 + k * 4 + 2] = nz;
        }
      });
      tex.needsUpdate = true;
      bouts.forEach(([c, f], i) => (f ? caler(embases, i, c.pos, c.n - 1, c.n - 2, Y) : caler(embases, i, c.pos, 0, 1, Y)));
      let a = 0, b = 0; for (const c of pend) c.type === "secteur" ? caler(prises, a++, c.pos, c.n - 1, c.n - 2, Y) : caler(fiches, b++, c.pos, c.n - 1, c.n - 2, Y);
      F.colliers.forEach((k, i) => { A.fromArray(k.c); B.fromArray(k.dir); colliers.setMatrixAt(i, M.compose(A, Q.setFromUnitVectors(Y, B), S.set(k.r * 1.45, 0.012, k.r * 1.45))); });
      for (const m of pieces) m.instanceMatrix.needsUpdate = true;
    },
    liberer() { g.dispose(); tex.dispose(); for (const m of pieces) { m.geometry.dispose(); m.dispose(); } faisceau?.geometry.dispose(); },
  };
}
