// Variante sombre : chaque écran devient une source de lumière pour ses voisines, les câbles, l'herbe et le sol.
// La couleur moyenne de chaque écran est rangée dans une petite texture (un point par télé), relue par les autres matières.
import * as THREE from "three";

// lueurs(point, normale, télé à ignorer, enveloppement 0 à 1) : lumière reçue, en couleur linéaire
export const LUEURS = (MAX) => /* glsl */ `
  uniform vec4 dalles[${MAX}]; uniform vec3 axes[${MAX}]; uniform sampler2D lumieres; uniform float nuit;
  vec3 lueurs(vec3 p,vec3 n,int moi,float doux){
    vec3 s=vec3(0.);
    for(int i=0;i<${MAX};i++){
      vec3 d=dalles[i].xyz-p; float A=dalles[i].w, l2=dot(d,d)+1e-4; vec3 u=d/sqrt(l2);
      float part=max(0.,-dot(u,axes[i])), recu=max(0.,(dot(n,u)+doux)/(1.+doux));
      s+=texelFetch(lumieres,ivec2(i,0),0).rgb*(i==moi?0.:A*part*recu/(l2*3.1416+A));
    }
    return s;
  }`;

export function creerLueurs(renderer, MAX, chaines) {
  const cible = new THREE.WebGLRenderTarget(MAX, 1, { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const V4 = () => Array.from({ length: MAX }, () => new THREE.Vector4()), nuit = { value: 0 }, contre = { value: 0 };
  const dalles = V4(), axes = Array.from({ length: MAX }, () => new THREE.Vector3(0, 0, 1)), infos = V4();
  const uniforms = { dalles: { value: dalles }, axes: { value: axes }, lumieres: { value: cible.texture }, nuit };
  // Moyenne de la case de chaque chaîne ; infos : colonne, ligne, intensité
  const moyenne = new THREE.ShaderMaterial({ uniforms: { planche: { value: chaines.ambiance }, infos: { value: infos } }, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: "void main(){ gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader: `uniform sampler2D planche; uniform vec4 infos[${MAX}];
      void main(){ vec4 f=infos[int(gl_FragCoord.x)]; vec3 s=vec3(0.); for(int k=0;k<16;k++){ vec2 u=(vec2(float(k%4),float(k/4))+.5)/4.; vec3 c=textureLod(planche,(f.xy+u)/4.,0.).rgb; s+=c*c; } gl_FragColor=vec4(s/16.*f.z,1.); }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), moyenne), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; scene.add(quad);

  // Halo : l'air devant chaque écran s'éclaire un peu
  const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(2, 2); g.index = p.index; g.setAttribute("position", p.attributes.position);
  g.setAttribute("aRang", new THREE.InstancedBufferAttribute(new Float32Array(MAX).map((_, i) => i), 1)); g.instanceCount = MAX;
  const halo = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `attribute float aRang; varying vec2 q; varying vec3 vC; uniform vec4 dalles[${MAX}]; uniform vec3 axes[${MAX}]; uniform sampler2D lumieres; uniform float nuit;
      void main(){ int i=int(aRang+.5); vec4 D=dalles[i]; q=position.xy; vec4 v=viewMatrix*vec4(D.xyz+axes[i]*.05,1.); v.xy+=q*sqrt(D.w)*vec2(2.1,1.8); vC=texelFetch(lumieres,ivec2(i,0),0).rgb*nuit; gl_Position=projectionMatrix*v; }`,
    fragmentShader: "varying vec2 q; varying vec3 vC; void main(){ float r=max(0.,1.-length(q)); gl_FragColor=vec4(vC*r*r*.17,0.); }" }));
  halo.frustumCulled = false; halo.renderOrder = 20; halo.visible = false;

  const m = new THREE.Vector3();
  return {
    uniforms, nuit, contre, halo, glsl: LUEURS(MAX),
    // Place les sources et calcule leur couleur ; rien à faire en clair
    maj(teles, nombre) {
      halo.visible = nuit.value > 0.01; if (!halo.visible) return;
      teles.forEach((e, i) => {
        if (i >= nombre) { dalles[i].set(0, -99, 0, 0); infos[i].set(0, 0, 0, 0); return; }
        const u = e.ecran.material.uniforms, E = e.T.ecran, M = e.ecran.matrixWorld;
        m.set(E.x, E.y, e.T.d / 2).applyMatrix4(M); dalles[i].set(m.x, m.y, m.z, E.w * E.h);
        axes[i].setFromMatrixColumn(M, 2).normalize(); infos[i].set(u.chaine.value.x, u.chaine.value.y, u.marche.value, 0);
      });
      renderer.setRenderTarget(cible); renderer.render(scene, cam); renderer.setRenderTarget(null);
    },
    compiler() { renderer.setRenderTarget(cible); renderer.compile(scene, cam); renderer.setRenderTarget(null); },
  };
}
