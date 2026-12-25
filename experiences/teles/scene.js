// La scène : un vide blanc, une grappe de télés pendue à un seul point, son ombre au sol.
import * as THREE from "three";
import { tirerTele, construireTele } from "./modeles.js";
import { alea, remonter, touche } from "./disposition.js";
import { AMAS } from "./amas.js";
import { creerCables, matieresCables } from "./cables.js";
import { creerVegetation } from "./vegetation.js";
import { creerChaines, NEIGE, OEIL, SURVEILLANCE, SIGNAL, NOMS_CHAINES } from "./chaines.js";
import { materiauEcran } from "./ecran.js";
import { creerLueurs } from "./lueurs.js";

export const MAX = 30;
export const CENTRE = new THREE.Vector3(0, 2.72, 0);
const LAMPE = 8.6;              // hauteur de la lumière qui projette (et élargit) l'ombre

export function creerScene(renderer) {
  const scene = new THREE.Scene(), pivot = new THREE.Group();
  pivot.position.copy(CENTRE); scene.add(pivot);
  const P = { nombre: 26, balancement: 1, zapping: true, etrange: true, accroche: "libre" };
  const partages = { t: { value: 0 }, effet: { value: 1 }, vide: { value: 1 } };
  const chaines = creerChaines(renderer);
  // nuit : 0 fond clair, 1 fond sombre ; contre : lumière derrière la grappe (fond sombre seulement)
  const lueurs = creerLueurs(renderer, MAX, chaines), { nuit, contre } = lueurs, but = { nuit: 0, contre: 0 };
  partages.nuit = nuit;  scene.add(lueurs.halo);

  // ---------- Lumière ----------
  // Un dôme blanc tout autour (le vide éclaire de partout), un peu moins par le bas
  const dome = new THREE.Scene();
  dome.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: "varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec3 d; void main(){ float h=normalize(d).y; vec3 c=mix(vec3(.34,.335,.325),vec3(.95,.95,.94),smoothstep(-.6,.6,h)); c+=5.*smoothstep(.10,.05,abs(d.x-.15))*smoothstep(.6,.7,h)*step(abs(d.z),.55); gl_FragColor=vec4(c,1.); }" })));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(dome, 0.02).texture; scene.environmentIntensity = 0.62; pm.dispose();
  const soleil = new THREE.DirectionalLight("#fffaf0", 2.1);
  soleil.position.set(1.6, 9.5, 4.2); soleil.target.position.copy(CENTRE); soleil.castShadow = true;
  soleil.shadow.mapSize.set(2048, 2048); soleil.shadow.radius = 5; soleil.shadow.bias = -0.0006; soleil.shadow.normalBias = 0.012;
  Object.assign(soleil.shadow.camera, { left: -2.6, right: 2.6, top: 2.9, bottom: -2.6, near: 3, far: 13 });
  scene.add(soleil, soleil.target);
  // Contre-jour de la variante sombre : dessine le contour des coques et des câbles
  const arriere = new THREE.DirectionalLight("#a9c4e6", 0); arriere.position.set(-2.6, 8.5, -5.5); arriere.target.position.copy(CENTRE); scene.add(arriere, arriere.target);

  // ---------- Matière des coques ----------
  const spheres = Array.from({ length: MAX }, () => new THREE.Vector4(0, -99, 0, 0));
  const occ = { spheres: { value: spheres }, vide: partages.vide };
  function matiereCorps(ecran, i, graine) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, occ, lueurs.uniforms, { planche: { value: chaines.ambiance }, chaine: ecran.uniforms.chaine, marche: ecran.uniforms.marche, moi: { value: i }, graine: { value: graine } });
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aInfo; varying vec2 vInfo; varying vec3 vL, vW, vNW;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvInfo=aInfo; vL=position; vW=(modelMatrix*vec4(position,1.)).xyz; vNW=normalize(mat3(modelMatrix)*objectNormal);");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        varying vec2 vInfo; varying vec3 vL, vW, vNW; uniform vec4 spheres[${MAX}]; uniform int moi; uniform float graine, marche, vide; uniform sampler2D planche; uniform vec2 chaine;
        ${lueurs.glsl}
        float hh(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float b3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
        float use=b3(vL*9.+graine*40.)*.6+b3(vL*31.+graine*9.)*.4;
        if(vInfo.x>.5&&vInfo.x<1.5){ vec3 q=vec3(vL.x*2.2+graine*9.,vL.y*26.,vL.z*2.2); float v=b3(q+2.*b3(vL*3.+graine)); float g=b3(vec3(vL.x*14.,vL.y*170.,vL.z*14.)); diffuseColor.rgb*=.55+.75*v-.22*g; }
        else if(vInfo.x<.5) diffuseColor.rgb*=.86+.24*use;`)
        .replace("#include <roughnessmap_fragment>", `float roughnessFactor=vInfo.x>1.5?.28:vInfo.x>.5?.42+.2*use:.40+.28*use;`)
        .replace("#include <metalnessmap_fragment>", `float metalnessFactor=vInfo.x>1.5?.9:0.;`)
        .replace("#include <aomap_fragment>", `
        // Occlusion douce : chaque voisine assombrit ce qui lui fait face, le coeur de la grappe devient profond
        float ao=1.; vec3 nw=normalize(vNW);
        for(int k=0;k<${MAX};k++){ if(k==moi) continue; vec3 d=spheres[k].xyz-vW; float l2=dot(d,d), r=spheres[k].w; if(r<=0.||l2>r*r*16.) continue; float l=sqrt(l2); ao*=1.-clamp(.5+.5*dot(nw,d/l),0.,1.)*min(.82,r*r/l2*.62); }
        ao=mix(.10,1.,ao);
        reflectedLight.indirectDiffuse*=ao*vide; reflectedLight.indirectSpecular*=ao*vide; reflectedLight.directDiffuse*=mix(ao,1.,.45)*vide; reflectedLight.directSpecular*=ao*vide;
        if(nuit>0.){ vec3 V=normalize(cameraPosition-vW); reflectedLight.directDiffuse+=nuit*lueurs(vW,nw,moi,.12)*diffuseColor.rgb*mix(ao,1.,.55)*13.; reflectedLight.directSpecular+=nuit*lueurs(vW,reflect(-V,nw),moi,0.)*(1.-roughnessFactor)*mix(ao,1.,.4)*1.; }`)
        .replace("#include <emissivemap_fragment>", `
        if(vInfo.y>.5){ vec2 e=clamp(vL.xy*2.2+.5,.08,.92); vec3 a=vec3(0.); a=textureLod(planche,(chaine+e)/4.,0.).rgb; totalEmissiveRadiance+=a*a*(.6+.5*nuit)*marche; }`);
    };
    m.customProgramCacheKey = () => "tele-crt";
    return m;
  }
  const matCables = matieresCables(partages.vide, occ.spheres, MAX, lueurs);

  // ---------- Fond et sol ----------
  const fondMat = new THREE.ShaderMaterial({ uniforms: { vide: partages.vide, nuit, contre }, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: "varying vec2 q; void main(){ q=position.xy; gl_Position=vec4(position.xy,1.,1.); }",
    fragmentShader: `varying vec2 q; uniform float vide, nuit, contre; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ float r=length(q*vec2(.85,1.)-vec2(0.,.1)); vec3 c=mix(vec3(.985,.985,.98),vec3(.80,.80,.785),smoothstep(.25,1.55,r));
        vec3 s=mix(vec3(.0042,.0046,.0056),vec3(.0012,.0013,.0018),smoothstep(.1,1.4,r))+contre*vec3(.038,.056,.082)*exp(-r*r*2.6); c=mix(c,s,nuit); c+=(h(gl_FragCoord.xy)-.5)*mix(.006,.0009,nuit); gl_FragColor=vec4(c*vide,1.);
      #include <colorspace_fragment>
      }` });
  const fond = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fondMat); fond.frustumCulled = false; fond.renderOrder = -10; scene.add(fond);

  // Ombre : la grappe vue depuis la lampe, floutée en deux largeurs, puis projetée au sol.
  // La lampe est proche, donc l'ombre s'élargit naturellement.
  const T = 512, optO = { depthBuffer: true, type: THREE.HalfFloatType };
  const [rA, rB, rC, rD] = [T, T / 2, T / 2, T / 2].map((n) => new THREE.WebGLRenderTarget(n, n, optO)), rE = new THREE.WebGLRenderTarget(T / 2, T / 2, optO);
  const oeilLampe = new THREE.PerspectiveCamera(78, 1, 0.3, LAMPE + 1); oeilLampe.position.set(0, LAMPE, 0.0); oeilLampe.up.set(0, 0, -1); oeilLampe.lookAt(0, 0, 0); oeilLampe.updateMatrixWorld(); oeilLampe.layers.set(1);
  const noir = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const flouCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), flouScene = new THREE.Scene();
  const flouMat = new THREE.ShaderMaterial({ uniforms: { img: { value: null }, dir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader: "varying vec2 u; uniform sampler2D img; uniform vec2 dir; void main(){ float s=0.,w=0.; for(int i=-12;i<=12;i++){ float x=float(i)/12.; float g=exp(-x*x*3.2); s+=textureLod(img,u+dir*x,0.).r*g; w+=g; } gl_FragColor=vec4(vec3(s/w),1.); }" });
  const fq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flouMat); fq.frustumCulled = false; flouScene.add(fq);
  const flou = (src, dst, x, y) => { flouMat.uniforms.img.value = src.texture; flouMat.uniforms.dir.value.set(x, y); renderer.setRenderTarget(dst); renderer.render(flouScene, flouCam); };
  const solMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { ...lueurs.uniforms, contre, herbe: { value: 0 }, net: { value: rC.texture }, large: { value: rE.texture }, vp: { value: new THREE.Matrix4().multiplyMatrices(oeilLampe.projectionMatrix, oeilLampe.matrixWorldInverse) }, vide: partages.vide },
    vertexShader: "varying vec3 w; void main(){ w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }",
    fragmentShader: `varying vec3 w; uniform sampler2D net, large; uniform mat4 vp; uniform float vide, herbe, contre;
        ${lueurs.glsl}
        float hs(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float br(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec4 p=vp*vec4(w,1.); vec2 u=p.xy/p.w*.5+.5; float a=texture2D(net,u).r, b=texture2D(large,u).r; float r=length(w.xz);
        float o=1.-(1.-.40*a)*(1.-.60*b); o+=.10*exp(-r*r*.12); o*=smoothstep(6.4,3.,r); vec3 c=vec3(.05,.052,.06);
        // Mousse au pied des herbes : dense au centre, en îlots puis en miettes vers le bord
        float m=br(w.xz*3.1)*.5+br(w.xz*8.7)*.3+br(w.xz*31.)*.2; float d=exp(-r*r/(.5+1.5*herbe)); float q=smoothstep(.55,.95,d*1.35*min(1.,herbe*2.2)+m*.62-.12)*.9;
        vec3 mo=mix(vec3(.10,.135,.045),vec3(.20,.25,.085),br(w.xz*22.))*(1.-.5*b)*vide; float T=q+o*(1.-q); c=mix(c,mo,T>0.?q/T:0.);
        // Sombre : un sol mat éclairé par les écrans, avec leur reflet étalé, qui se perd dans le noir
        if(nuit>0.){ vec3 V=normalize(cameraPosition-w), R=reflect(-V,vec3(0.,1.,0.)), l=lueurs(w,vec3(0.,1.,0.),-1,.1)*mix(vec3(.26,.26,.27),mo*3.,q)*20., f=vec3(0.);
          for(int i=0;i<${MAX};i++){ vec3 d=dalles[i].xyz-w; float k=max(0.,dot(d,R)); vec3 e=d-R*k; e.y*=.45; float A=dalles[i].w+.05*k*k+.001; f+=texelFetch(lumieres,ivec2(i,0),0).rgb*exp(-dot(e,e)*2.2/A)*dalles[i].w/A; }
          float rase=.08+.75*pow(1.-max(0.,V.y),4.); l+=f*rase*(1.-.8*q)*(.8+.4*br(w.xz*5.)); l+=contre*vec3(.05,.07,.10)*exp(-r*r*.10)*(1.-.75*b); l*=1.-.45*a;
          vec4 noir=vec4(pow(l+.0035,vec3(1./2.2)),smoothstep(6.6,1.,r)); c=mix(c,noir.rgb,nuit); T=mix(T,noir.a,nuit); }
        gl_FragColor=vec4(c,T); }` });
  const sol = new THREE.Mesh(new THREE.CircleGeometry(7, 64).rotateX(-Math.PI / 2), solMat); sol.renderOrder = -5; scene.add(sol);

  const lueur = { value: new THREE.Vector3(0.5, 0.55, 0.6) };
  const vegetation = creerVegetation({ vide: partages.vide, ombre: solMat.uniforms.large, vp: solMat.uniforms.vp, t: partages.t, lueur, lueurs }); scene.add(vegetation.groupe);

  function ombre() {
    const e = scene.environment, auto = renderer.shadowMap.autoUpdate; scene.overrideMaterial = noir; renderer.shadowMap.autoUpdate = false; scene.environment = null;
    renderer.setRenderTarget(rA); renderer.clear(); renderer.render(scene, oeilLampe);
    scene.overrideMaterial = null; renderer.shadowMap.autoUpdate = auto; scene.environment = e;
    flou(rA, rB, 0.06, 0); flou(rB, rC, 0, 0.06); flou(rC, rD, 0.2, 0); flou(rD, rE, 0, 0.2);
    renderer.setRenderTarget(null);
  }

  // Caméra de surveillance, en hauteur dans un coin
  const espion = new THREE.PerspectiveCamera(46, 4 / 3, 0.1, 40); espion.position.set(-5.6, 6.6, 6.4); espion.lookAt(0, 1.5, 0);

  // ---------- Télés ----------
  let teles = [], cables = null, voisins = [], graine = 0;
  const verreGroupe = [];
  function nouvelAmas(g) {
    graine = g; const rnd = alea(g * 7919 + 13);
    if (cables) { pivot.remove(cables.groupe); cables.liberer(); cables = null; }
    for (const e of teles) { pivot.remove(e.noeud); e.corps.geometry.dispose(); e.corps.material.dispose(); e.ecran.geometry.dispose(); e.ecran.material.dispose(); }
    const types = Array.from({ length: MAX }, (_, i) => tirerTele(rnd, i));
    const posees = remonter(types, AMAS.get(g));
    // Chaînes : toutes différentes tant que possible, la neige revient plus souvent
    const ordre = NOMS_CHAINES.map((_, k) => k).map((k) => [k === SURVEILLANCE ? -1 : k === OEIL ? 0.2 : rnd(), k]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    teles = posees.map((e, i) => {
      const T = e.T, boxes = posees.flatMap((x) => (x === e ? [] : x.b));
      const antenne = T.antenne && e.p[1] > 0.45 && antenneLibre(e, boxes);
      const { corps, ecran } = construireTele(T, antenne);
      const mE = materiauEcran(chaines.texture, chaines.ambiance, partages, T.graine);
      const c = new THREE.Mesh(corps, matiereCorps(mE, i, T.graine)), v = new THREE.Mesh(ecran, mE), n = new THREE.Group();
      c.castShadow = c.receiveShadow = true; c.layers.enable(1); n.add(c, v);
      const base = new THREE.Matrix4().makeBasis(...e.A.map((a) => new THREE.Vector3(...a)));
      n.position.set(...e.p); n.quaternion.setFromRotationMatrix(base); pivot.add(n);
      const tele = { ...e, noeud: n, corps: c, ecran: v, repos: n.position.clone(), q0: n.quaternion.clone(), d: new THREE.Vector3(), v: new THREE.Vector3(), a: new THREE.Vector3(), w: new THREE.Vector3(),
        chaine: 0, saut: 0, allumage: 0.3 + rnd() * 1.6, prochain: 6 + rnd() * 40, phase: rnd() * 6.28, masse: T.w * T.w * 2.2 };
      c.userData.tele = v.userData.tele = tele;
      regler(tele, i < 16 ? ordre[i % ordre.length] : rnd() < 0.6 ? NEIGE : ordre[Math.floor(rnd() * ordre.length)]);
      return tele;
    });
    voisins = [];
    for (let i = 0; i < teles.length; i++) for (let j = i + 1; j < teles.length; j++) {
      const n = teles[j].repos.clone().sub(teles[i].repos), l = n.length();
      if (l < (teles[i].rayon + teles[j].rayon) * 0.92) voisins.push([teles[i], teles[j], n.divideScalar(l)]);
    }
    nombre(P.nombre); cabler();
  }
  // Le tracé des câbles dépend des télés présentes : à refaire quand leur nombre ou l'accroche change
  function cabler() {
    if (cables) { pivot.remove(cables.groupe); cables.liberer(); }
    cables = creerCables(actives().map((e) => ({ T: e.T, p: e.repos.toArray(), A: e.A })), P.accroche, matCables, graine);
    pivot.add(cables.groupe); poserCoques();
  }
  const mq = new THREE.Matrix4();
  function poserCoques() { cables.fils.coques.forEach((c, i) => { const n = teles[i].noeud, m = mq.makeRotationFromQuaternion(n.quaternion).elements; n.position.toArray(c.p); for (let a = 0; a < 3; a++) for (let k = 0; k < 3; k++) c.A[a][k] = m[a * 4 + k]; }); }
  function antenneLibre(e, boxes) {
    const { w, h, d } = e.T, z = d / 2 - d * 0.32, l = (x, y) => [0, 1, 2].map((k) => e.p[k] + e.A[0][k] * x + e.A[1][k] * y + e.A[2][k] * z);
    const o = l(0, h / 2 + 0.02);
    return [-0.8, -0.4, 0, 0.4, 0.8].every((a) => { const b = l(Math.sin(a) * w * 0.9, h / 2 + Math.cos(a) * w * 0.9), v = b.map((x, k) => x - o[k]); return !boxes.some((x) => touche(x, o, v)); });
  }
  const regler = (e, k) => { e.chaine = k; e.ecran.material.uniforms.chaine.value.set(k % 4, Math.floor(k / 4)); };
  function zapper(e, k) {
    if (k === undefined) { const pris = new Set(actives().map((x) => x.chaine)); const libres = NOMS_CHAINES.map((_, i) => i).filter((i) => !pris.has(i)); k = libres.length && Math.random() < 0.8 ? libres[Math.floor(Math.random() * libres.length)] : (e.chaine + 1 + Math.floor(Math.random() * 14)) % 16; }
    e.cible = k; e.saut = 1;
  }
  const actives = () => teles.slice(0, P.nombre);
  function nombre(n) { P.nombre = n; teles.forEach((e, i) => { const v = i < n; if (v && !e.noeud.visible) { e.allumage = 0.25; e.v.set((Math.random() - 0.5) * 0.5, 0, 0.4); } e.noeud.visible = v; }); }

  // ---------- Mouvement (pas fixe de 1/60 s) ----------
  let lacetAvant = 0, t = 0, lacet = 0, evenement = 48, phase = 0, creux = 30;
  const f = new THREE.Vector3(), q = new THREE.Quaternion(), eul = new THREE.Euler(), M = new THREE.Vector3(), S = new THREE.Vector3();
  function pas(dt, calme) {
    t += dt; partages.t.value = t;
    const B = calme ? 0 : P.balancement;
    lacet = Math.sin(t * 0.19) * 0.035 * B; // la grappe vrille à peine sur ses câbles ; c'est la caméra qui tourne, donc tout tourne ensemble
    pivot.rotation.set(Math.sin(t * 0.41) * 0.010 * B, lacet, Math.sin(t * 0.33 + 1) * 0.012 * B);
    const L = actives();
    for (const e of L) {
      // Pendule amorti, brise très lente
      f.set(Math.sin(t * 0.7 + e.phase) + Math.sin(t * 0.31 + e.phase * 2), Math.sin(t * 0.9 + e.phase * 3) * 0.3, Math.cos(t * 0.6 + e.phase * 1.7)).multiplyScalar(0.035 * B);
      f.addScaledVector(e.d, -7).addScaledVector(e.v, -0.75); f.y -= e.d.y * 45 + e.v.y * 4;
      e.v.addScaledVector(f, dt);
      f.set(e.d.z * 1.2, Math.sin(t * 0.5 + e.phase) * 0.05 * B, -e.d.x * 1.5).addScaledVector(e.a, -11).addScaledVector(e.w, -1.1); e.w.addScaledVector(f, dt);
    }
    // Contacts : une télé poussée entraîne celles qu'elle touche
    for (const [a, b, n] of voisins) {
      if (!a.noeud.visible || !b.noeud.visible) continue;
      const e = f.copy(b.d).sub(a.d).dot(n); if (e > -0.006) continue;
      const ve = S.copy(b.v).sub(a.v).dot(n), J = (-(e + 0.006) * 210 - Math.min(0, ve) * 9) * dt, s = a.masse + b.masse;
      a.v.addScaledVector(n, -J * b.masse / s * 1.6); b.v.addScaledVector(n, J * a.masse / s * 1.6);
    }
    for (const e of L) {
      e.d.addScaledVector(e.v, dt); if (e.d.length() > 0.2) e.d.setLength(0.2);
      e.a.addScaledVector(e.w, dt); e.a.clampLength(0, 0.3);
      e.noeud.position.copy(e.repos).add(e.d);
      e.noeud.quaternion.copy(e.q0).premultiply(q.setFromEuler(eul.set(e.a.x, e.a.y, e.a.z)));
      const u = e.ecran.material.uniforms;
      if (e.saut > 0) { if (e.saut > 0.5 && e.saut - dt * 2.4 <= 0.5 && e.cible !== undefined) { regler(e, e.cible); e.cible = undefined; } e.saut = Math.max(0, e.saut - dt * 2.4); }
      if (e.allumage > 0) { e.allumage -= dt; if (e.allumage <= 0) e.saut = 0.49; }
      u.saut.value = e.saut > 0.5 ? (1 - e.saut) * 2 : e.saut * 2;
      const but = e.allumage > 0 ? 0 : 1; u.marche.value += (but - u.marche.value) * 0.16;
      if (P.zapping && phase === 0 && (e.prochain -= dt) < 0) { e.prochain = 14 + Math.random() * 40; zapper(e); }
    }
    if (cables) { poserCoques(); cables.fils.pas(dt, B, Math.max(-0.05, Math.min(0.05, lacet - lacetAvant))); } lacetAvant = lacet;
    vegetation.vent.value = calme ? 0 : 0.35 + 0.65 * P.balancement; vegetation.pas(); solMat.uniforms.herbe.value = vegetation.quantite.value;
    // Moment étrange : tous les écrans décrochent, te regardent quelques secondes, puis reprennent
    if (P.etrange) {
      evenement -= dt;
      if (phase === 0 && evenement < 0) regardez(4.6);
    }
    if (phase === 1 && (evenement -= P.etrange ? 0 : dt) < 0) { phase = 0; evenement = 55 + Math.random() * 45; for (const e of L) zapper(e, e.avant ?? e.chaine); }
    // Passage du clair au sombre : l'éclairage de la pièce s'éteint, il reste celui des écrans
    nuit.value += (but.nuit - nuit.value) * 0.05; if (Math.abs(but.nuit - nuit.value) < 0.002) nuit.value = but.nuit;
    contre.value += (but.contre * but.nuit - contre.value) * 0.05; if (contre.value < 0.002) contre.value = 0;
    const jour = 1 - nuit.value; chaines.nuit.value = nuit.value; soleil.intensity = 2.1 * jour; scene.environmentIntensity = 0.62 * jour + 0.012 * nuit.value; arriere.intensity = 16 * contre.value;
    // Le néon du vide faiblit, rarement et doucement
    creux -= dt; if (creux < -1.2) creux = 26 + Math.random() * 40;
    const c = creux < 0 && P.etrange && !calme ? 0.10 * Math.sin(Math.min(1, -creux / 1.2) * Math.PI) : 0, regard = phase === 1 ? 0.22 : 0;
    partages.vide.value += (1 - c - regard - partages.vide.value) * 0.06;
  }
  function regardez(duree) { if (phase === 1) return; phase = 1; evenement = duree; for (const e of actives()) { e.avant = e.cible ?? e.chaine; setTimeout(() => phase === 1 && zapper(e, OEIL), Math.random() * 450); } }

  // ---------- Compilation des shaders ----------
  // Une quarantaine de shaders : compilés d'un bloc, ils figent la page sur un écran blanc.
  // Tout part donc en arrière-plan : la scène d'abord (écrans en neige), puis les chaînes une à une.
  const prets = async () => { while (!renderer.info.programs.every((p) => p.isReady())) await new Promise((r) => setTimeout(r, 30)); };
  let surveiller = false;
  async function preparer(camera, etape) {
    chaines.compiler(NEIGE); chaines.compiler(); lueurs.compiler(); lueurs.halo.visible = true; renderer.compile(scene, camera);
    const total = renderer.info.programs.length, suivi = setInterval(() => etape(renderer.info.programs.filter((p) => p.isReady()).length, total), 100);
    await prets(); clearInterval(suivi); chaines.pretes[NEIGE] = true;
  }
  async function preparerSuite() {
    const suite = [...new Set([...actives().map((e) => e.chaine), ...NOMS_CHAINES.map((_, k) => k)])].filter((k) => k !== NEIGE);
    for (const k of suite) { chaines.compiler(k); await prets(); chaines.pretes[k] = k !== SURVEILLANCE; }
    renderer.setRenderTarget(chaines.surveillance); renderer.compile(scene, espion); renderer.setRenderTarget(null); await prets(); surveiller = true; chaines.pretes[SURVEILLANCE] = true;
  }

  let img = 0;
  function dessiner(camera, tout = false) {
    pivot.updateMatrixWorld();
    const L = actives();
    teles.forEach((e, i) => { if (i < P.nombre) { M.setFromMatrixPosition(e.corps.matrixWorld); spheres[i].set(M.x, M.y, M.z, Math.cbrt(e.T.w * e.T.h * e.T.d) * 0.56); } else spheres[i].w = 0; });
    cables?.maj(); lueurs.maj(teles, P.nombre);
    const utiles = new Set(L.map((e) => e.chaine));
    ombre();
    // Image de surveillance : 7 images par seconde environ
    if (surveiller && utiles.has(SURVEILLANCE) && (img++ % 8 === 0 || tout)) { const s = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = tout; renderer.setRenderTarget(chaines.surveillance); renderer.clear(); renderer.render(scene, espion); renderer.shadowMap.autoUpdate = s; }
    chaines.dessiner(t, utiles, tout);
    renderer.setRenderTarget(null); renderer.render(scene, camera);
  }

  const rayon = new THREE.Raycaster();
  return {
    P, partages, scene, lueurs, but, pivot, dessiner, pas, nombre, nouvelAmas, cabler, preparer, preparerSuite, vegetation, fondu: matCables.u.fondu, get cables() { return cables; }, regardez, chaines,
    get teles() { return teles; }, get graine() { return graine; },
    viser(x, y, camera) { rayon.setFromCamera({ x, y }, camera); const h = rayon.intersectObjects(actives().map((e) => e.corps).concat(actives().map((e) => e.ecran)), false)[0]; return h ? { tele: h.object.userData.tele, point: h.point, dir: rayon.ray.direction } : null; },
    pousser({ tele, point, dir }, force) {
      const inv = pivot.quaternion.clone().invert(), d = dir.clone().applyQuaternion(inv); d.y *= 0.2;
      const r = pivot.worldToLocal(point.clone()).sub(tele.noeud.position);
      tele.v.addScaledVector(d, force); tele.w.add(r.cross(d).multiplyScalar(force * 5));
    },
    zapper, toutChanger() { for (const e of actives()) setTimeout(() => zapper(e), Math.random() * 500); },
  };
}
