// Effet cathodique, propre à chaque télé : lignes de balayage, luminophores rouge vert bleu, franges de couleur,
// halo, barre qui défile, tremblement, parasites au changement de chaîne, et reflet du vide blanc sur le verre.
import * as THREE from "three";

export function materiauEcran(planche, ambiance, partages, graine) {
  return new THREE.ShaderMaterial({
    uniforms: { planche: { value: planche }, ambiance: { value: ambiance }, chaine: { value: new THREE.Vector2() }, graine: { value: graine * 100 }, saut: { value: 0 }, marche: { value: 1 },
      gain: { value: 0.92 + 0.22 * ((graine * 7.13) % 1) }, usure: { value: (graine * 3.77) % 1 }, t: partages.t, effet: partages.effet, vide: partages.vide, nuit: partages.nuit },
    toneMapped: false,
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      precision highp float; varying vec2 vUv; varying vec3 vN, vV;
      uniform sampler2D planche, ambiance; uniform vec2 chaine; uniform float graine, saut, marche, gain, usure, t, effet, vide, nuit;
      float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 lire(vec2 u){ vec2 b=step(0.,u)*step(u,vec2(1.)); return textureLod(planche,(chaine+clamp(u,.004,.996))/4.,0.).rgb*b.x*b.y; }
      void main(){
        vec2 c=vUv*2.-1.; float e=effet;
        // L'image déborde un peu de la dalle et se bombe vers les coins
        vec2 u=(c*(.965+.035*dot(c,c)*min(e,1.3)))*.5+.5;
        float ligne=floor(u.y*240.);
        u.x+=e*(.0011*sin(u.y*18.+t*2.+graine)+.0016*(h2(vec2(ligne,floor(t*30.)+graine))-.5)*(.4+usure));
        // Accroc de synchro : rare, plus fréquent sur les vieilles télés ; et décrochage au changement de chaîne
        float acc=step(.985-.02*usure,h2(vec2(floor(t*2.3),graine)))*step(.4,e);
        u.x+=acc*.05*sin(u.y*9.+t*40.)*smoothstep(.2,.0,abs(u.y-fract(t*.9+graine)));
        u.y=mix(u.y,fract(u.y+saut*1.7),step(.02,saut)); u.x+=saut*.18*(h2(vec2(ligne,floor(t*60.)))-.5);
        float fr=e*(.0016+.0022*dot(c,c));
        vec3 s=vec3(lire(u+vec2(fr,0.)).r,lire(u).g,lire(u-vec2(fr,0.)).b);
        // Halo : la lumière bave dans le verre
        vec3 h=vec3(0.); for(int i=0;i<8;i++){ float a=float(i)*.785+.3; h+=lire(u+vec2(cos(a),sin(a)*1.33)*(i%2==0?.012:.03)); } h/=8.;
        s=pow(s,vec3(2.2)); h=pow(h,vec3(2.2)); s+=h*.34*e;
        vec3 am=textureLod(ambiance,(chaine+clamp(u,.08,.92))/4.,0.).rgb; s+=am*am*.05*e;
        float n=h2(floor(u*vec2(260.,240.))+floor(t*30.)*vec2(3.1,7.7)+graine); s=mix(s,vec3(pow(n,2.)),clamp(saut*1.6,0.,.92)); s+=(n-.5)*e*(.3+usure)*(.006+.05*dot(s,vec3(.33)));
        // Lignes et grille s'effacent quand elles deviennent plus fines que les pixels de l'écran (sinon moiré)
        float fy=fwidth(vUv.y)*240., fx=fwidth(vUv.x)*330.;
        float lg=.5+.5*cos(6.28318*(u.y*240.)); float kl=smoothstep(.62,.28,fy); float lum=dot(s,vec3(.3,.59,.11));
        s*=mix(1.,mix(.36,1.32,lg),clamp(e,0.,1.4)*kl*(1.-.35*clamp(lum,0.,1.)));
        // De loin : lignes plus larges, pour que la trame reste lisible
        float gros=.5+.5*cos(6.28318*u.y*80.); s*=mix(1.,mix(.80,1.12,gros),clamp(e,0.,1.4)*(1.-kl)*smoothstep(1.35,.8,fy/2.));
        vec3 tri=clamp(abs(fract(vUv.x*330.+vec3(0.,.3333,.6667))*2.-1.)*1.9-.45,0.,1.); s*=mix(vec3(1.),tri*1.75,.62*min(e,1.3)*smoothstep(.42,.16,fx));
        float barre=fract(u.y*.8+t*(.09+.05*usure)+graine); s*=1.+e*.13*smoothstep(.0,.35,barre)*smoothstep(.6,.35,barre);
        s*=1.+e*.03*sin(t*47.+graine)+e*.05*usure*(h2(vec2(floor(t*18.),graine))-.5);
        float bord=smoothstep(1.02,.80,abs(c.x))*smoothstep(1.02,.78,abs(c.y)); s*=mix(1.,bord*(1.-.28*dot(c,c)*.6),min(1.,e+.25));
        s*=gain*marche*1.12;
        // Verre : gris-vert éteint, reflet flou de la pièce, plus fort en lumière rasante
        vec3 N=normalize(vN), V=normalize(vV), R=reflect(-V,N); float f=.026+.75*pow(1.-max(0.,dot(N,V)),5.);
        float dome=smoothstep(-.35,.9,R.y); float neon=smoothstep(.10,.03,abs(R.x-.12))*smoothstep(.55,.72,R.y)*smoothstep(1.,.9,R.y);
        vec3 v=vec3(.010,.0125,.012)*(1.-.75*nuit)+f*vide*(1.-.985*nuit)*(vec3(.35+.65*dome)+neon*3.);
        gl_FragColor=vec4(s+v,1.);
        #include <colorspace_fragment>
      }`,
  });
}
