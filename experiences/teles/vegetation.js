// Végétation au sol, seulement sous les télés : herbes, fougères, trèfles et quelques fleurs.
// La densité et la hauteur baissent avec la distance, jusqu'à des brins isolés puis le blanc nu.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { alea } from "./disposition.js";

// Ruban : liste de [x, y, z, demi-largeur], repris en bande ; une demi-largeur nulle au bout finit en pointe. L'attribut aH (0 à 1) dit où l'on est sur la hauteur.
function ruban(P, teinte, h0 = 0, h1 = 1) {
  const pos = [], aH = [], idx = [], col = [], c = new THREE.Color(teinte), n = P.length;
  P.forEach(([x, y, z, l], i) => { for (const s of l || i < n - 1 ? [-1, 1] : [0]) { pos.push(x + s * l, y, z); aH.push(h0 + (h1 - h0) * i / (n - 1)); col.push(c.r, c.g, c.b); } if (i < n - 1) { const a = i * 2; if (i === n - 2 && !P[n - 1][3]) idx.push(a, a + 1, a + 2); else idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } });
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aH", new THREE.Float32BufferAttribute(aH, 1)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
// Brin d'herbe : 5 triangles pour les grands, 3 pour les petits
const herbe = (n) => ruban(Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [0, t * (1 - 0.12 * t), 0.34 * t * t, i < n ? 0.018 * (1 - t ** 1.7) : 0]; }), "#ffffff");
function fougere() { // une fronde arquée : nervure et folioles deux par deux
  const l = [], ax = (t) => [0, 0.86 * Math.sin(t * 1.75) * 0.95, 0.78 * t ** 1.35 + 0.0], N = 15;
  l.push(ruban(Array.from({ length: 6 }, (_, i) => { const p = ax(i / 5); return [...p, 0.0075 * (1 - i / 5)]; }), "#b8c48c"));
  for (let i = 2; i <= N; i++) { const t = i / N, p = ax(t), L = 0.24 * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.07)) ** 0.8 + 0.012; for (const s of [-1, 1]) { const g = ruban([[0, 0, 0, 0.012], [0, L * 0.45, -0.003, 0.021], [0, L, -0.03, 0]], "#ffffff", t, t); g.rotateZ(-s * 1.22).rotateX(0.55 * t).translate(...p); l.push(g); } }
  return mergeGeometries(l);
}
function trefle() {
  const l = [ruban([[0, 0, 0, 0.012], [0, 1, 0, 0.01]], "#c8d8a0", 0, 0.9)];
  for (let k = 0; k < 3; k++) { const f = ruban([[0, 0, 0, 0.02], [0, 0.25, 0.045, 0.155], [0, 0.42, 0.04, 0.07]], "#ffffff", 0.9, 1); f.rotateX(1.25).rotateY(k * 2.094).translate(0, 1, 0); l.push(f); }
  return mergeGeometries(l);
}
function fleur(petale, coeur) {
  const l = [ruban([[0, 0, 0, 0.007], [0.02, 0.5, 0, 0.006], [0, 1, 0, 0.005]], "#7f9a55", 0, 1)];
  for (let k = 0; k < 11; k++) { const f = ruban([[0, 0.02, 0, 0.006], [0, 0.085, 0.006, 0.016], [0, 0.122, 0.004, 0]], petale, 1, 1); f.rotateX(1.15).rotateY(k / 11 * 6.283).translate(0, 1, 0); l.push(f); }
  const c = new THREE.SphereGeometry(0.03, 7, 3).scale(1, 0.55, 1).translate(0, 1.004, 0), n = c.attributes.position.count, k = new THREE.Color(coeur), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3);
  c.deleteAttribute("uv"); c.setAttribute("color", new THREE.BufferAttribute(a, 3)); c.setAttribute("aH", new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1)); l.push(c); return mergeGeometries(l);
}

export function creerVegetation({ vide, ombre, vp, t, lueur, lueurs }) {
  const quantite = { value: 0 }, vent = { value: 1 }, groupe = new THREE.Group();
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexColors: true, uniforms: { vide, ombre, vp, t, quantite, vent, lueur, ...lueurs.uniforms, contre: lueurs.contre },
    vertexShader: /* glsl */ `
      attribute float aH; attribute vec4 aLieu, aForme; attribute vec3 aCoul; // lieu : x, z, cap, rang ; forme : hauteur, largeur, penché, vert (1) ou couleur propre (0)
      uniform float t, quantite, vent; varying vec3 vC, vN, vW, vL; varying float vH, vF;
      ${lueurs.glsl}
      void main(){
        // Chaque pousse sort quand la quantité dépasse son rang : le curseur fait pousser le sol
        float p=smoothstep(aLieu.w-.03,aLieu.w+.12,quantite*1.12); float h=aForme.x*p*(.62+.5*quantite);
        vec3 q=vec3(position.x*aForme.y,position.y*h,position.z*h); float c=cos(aLieu.z), s=sin(aLieu.z), k=aForme.z*aH*aH; q.z+=k*h; q.y-=k*k*h*.35;
        q=vec3(q.x*c+q.z*s,q.y,q.z*c-q.x*s); vec3 n=vec3(normal.x*c+normal.z*s,normal.y,normal.z*c-normal.x*s);
        float v=sin(t*1.1+aLieu.x*2.3+aLieu.y*1.7)+.5*sin(t*2.7+aLieu.x*5.+aLieu.z); q.xz+=vec2(.8,.45)*v*.028*vent*aH*aH*h/.3;
        vec3 w=vec3(aLieu.x,0.,aLieu.y)+q; vW=w; vN=n; vH=aH; vF=aForme.w; vC=color*mix(vec3(1.),aCoul,aForme.w); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); vL=vec3(0.); if(nuit>0.&&p>0.) vL=lueurs(w,normalize(vec3(n.x,1.1,n.z)),-1,.45); if(p<=0.) gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC, vN, vW, vL; varying float vH, vF; uniform float nuit, contre; uniform sampler2D ombre; uniform mat4 vp; uniform float vide; uniform vec3 lueur;
      void main(){
        vec3 V=normalize(cameraPosition-vW), N=normalize(vN); if(dot(N,V)<0.) N=-N; N=normalize(N+vec3(0.,.55,0.));
        vec4 p=vp*vec4(vW.x,0.,vW.z,1.); float o=texture2D(ombre,p.xy/p.w*.5+.5).r;
        vec3 L=normalize(vec3(.15,.9,.42)); float d=max(0.,dot(N,L)), tr=pow(max(0.,dot(-V,L)*.5+.5),2.)*.35;
        vec3 c=vC*(.50+.62*d+tr*vF)*mix(1.,mix(.30,1.08,smoothstep(0.,.75,vH)),vF); c*=1.-.42*o; c+=vC*lueur*o*vH*.35;
        // Loin des télés, les derniers brins pâlissent un peu dans la brume blanche
        float r=length(vW.xz); c=mix(c,vec3(.80),smoothstep(1.5,3.4,r)*.42);
        if(nuit>0.){ vec3 s=vC*(vL*(20.+45.*vH)+contre*vec3(.10,.14,.20)*(.2+.8*vH)*(1.-.6*o)+.004)*smoothstep(4.2,1.4,r); c=mix(c,s,nuit); } gl_FragColor=vec4(c*vide,1.);
        #include <colorspace_fragment>
      }` });

  const rnd = alea(4242), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd() * 0.9999)) * Math.cos(rnd() * 6.283);
  const bosse = (x, z) => 0.5 + 0.5 * Math.sin(x * 2.9 + 1.3 * Math.sin(z * 2.1)) * Math.sin(z * 3.3 + 1.1 * Math.sin(x * 1.7));
  // Pose n pousses ; s : étalement ; le rang (ordre d'apparition) augmente avec la distance
  // petite : forme plus simple pour les pousses de moins de 15 cm
  function semer(geo, n, s, forme, touffe = 0, petite = null) {
    const l = []; let cx = 0, cz = 0, reste = 0;
    for (let e = 0; l.length < n && e < n * 6; e++) {
      let x, z; if (touffe) { if (!reste--) { const k = rnd() < 0.1 ? 1.75 : 1; cx = gauss() * s * k; cz = gauss() * s * k * 0.86; reste = 1 + Math.floor(rnd() * touffe); } x = cx + gauss() * 0.045; z = cz + gauss() * 0.045; } else { const k = rnd() < 0.05 ? 1.8 : 1; x = gauss() * s * k; z = gauss() * s * k * 0.86; }
      const r = Math.hypot(x, z / 0.86); if (r > 3.6 || (!touffe && rnd() > 0.35 + 0.65 * bosse(x, z))) continue;
      const pres = Math.exp(-(r * r) / 2.5), rang = Math.min(0.97, rnd() * (0.45 + 0.5 * Math.min(1, r / 2)) + 0.04); l.push({ x, z, r, pres, rang, ...forme(pres, bosse(x, z)) });
    }
    l.sort((a, b) => a.rang - b.rang); for (const p of l) p.cap ??= rnd() * 6.283;
    return petite ? [poser(geo, l.filter((p) => p.h >= 0.15)), poser(petite, l.filter((p) => p.h < 0.15))] : [poser(geo, l)];
  }
  function poser(geo, l) {
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    const lieu = [], fo = [], co = [], c = new THREE.Color();
    for (const p of l) { lieu.push(p.x, p.z, p.cap, p.rang); fo.push(p.h, p.l, p.p, p.vert ?? 1); c.set(p.c); co.push(c.r, c.g, c.b); }
    g.setAttribute("aLieu", new THREE.InstancedBufferAttribute(new Float32Array(lieu), 4)); g.setAttribute("aForme", new THREE.InstancedBufferAttribute(new Float32Array(fo), 4)); g.setAttribute("aCoul", new THREE.InstancedBufferAttribute(new Float32Array(co), 3));
    g.instanceCount = l.length; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; groupe.add(m); return { g, rangs: l.map((p) => p.rang) };
  }
  const parmi = (l) => l[Math.floor(rnd() * l.length)], V = ["#5d7a34", "#4b6b2e", "#6f8a3c", "#3f5f30", "#7f9447", "#8a8f4c"];
  const lots = [
    semer(herbe(3), 16000, 1.0, (p, b) => ({ h: (0.05 + 0.30 * p * (0.35 + 0.65 * b)) * (0.55 + 0.75 * rnd()), l: (0.35 + 0.35 * rnd()) * (0.32 + 0.68 * p), p: (rnd() - 0.2) * 0.75, c: parmi(V) }), 7, herbe(2)),
    semer(herbe(3), 700, 0.62, (p) => ({ h: (0.22 + 0.42 * p) * (0.7 + 0.5 * rnd()), l: 0.4 + 0.3 * rnd(), p: 0.3 + rnd() * 0.7, c: parmi(["#8f9450", "#a39a5e", "#6b8138"]) }), 5),
    semer(trefle(), 900, 0.98, (p) => ({ h: 0.035 + 0.07 * p * rnd() + 0.02 * rnd(), l: 0.11, p: 0, c: parmi(["#4f7a3a", "#5f8a44", "#416b34"]) })),
    semer(fougere(), 105, 0.58, (p) => ({ h: (0.22 + 0.34 * p) * (0.75 + 0.45 * rnd()), l: 0.42, p: 0.1 + rnd() * 0.3, c: parmi(["#4d6b36", "#5f7a40", "#435f36"]) }), 8),
    semer(fleur("#f4f2ea", "#d9a92f"), 95, 0.95, (p) => ({ h: 0.12 + 0.22 * p * rnd() + 0.05 * rnd(), l: 0.2, p: (rnd() - 0.5) * 0.4, c: "#ffffff", vert: 0 })),
  ].flat();
  let but = 0;
  return {
    groupe, quantite, vent, regler(q) { but = q; },
    pas() { quantite.value += (but - quantite.value) * 0.035; if (Math.abs(but - quantite.value) < 0.001) quantite.value = but; groupe.visible = quantite.value > 0.004; if (!groupe.visible) return; for (const { g, rangs } of lots) { let a = 0, b = rangs.length, s = quantite.value * 1.12 + 0.03; while (a < b) { const m = (a + b) >> 1; if (rangs[m] < s) a = m + 1; else b = m; } g.instanceCount = a; } },
  };
}
