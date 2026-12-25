// Les programmes diffusés : 16 chaînes dessinées en direct par des shaders dans une seule planche (4 × 4 images).
// Chaque télé lit ensuite sa case de la planche et y ajoute son propre effet cathodique (voir ecran.js).
import * as THREE from "three";

export const LC = 320, HC = 240, COLS = 4;

const COMMUN = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float t; uniform vec2 souris; uniform sampler2D textes, surveillance; uniform vec2 tuile; uniform float nuit;
float h1(float n){ return fract(sin(n)*43758.5453); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float bruit(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*bruit(p); p=p*2.03+17.1; a*=.5; } return s; }
vec4 texte(vec2 uv){ return textureLod(textes,(tuile+clamp(uv,.002,.998))/4.,0.); }
`;

// Chaque chaîne définit vec3 canal(vec2 uv), uv de 0 à 1, couleurs « signal » (gamma déjà appliqué)
const CHAINES = [
  { nom: "Neige", glsl: `
vec3 canal(vec2 uv){ float f=floor(t*30.); vec2 p=floor(uv*vec2(230.,200.)); float n=h2(p+f*vec2(17.3,9.7)); n=pow(n,1.6);
  float b=.75+.35*bruit(vec2(uv.y*5.-t*3.,f*.07)); return vec3(.93,.98,1.06)*n*b; }` },
  { nom: "Mire à barres", glsl: `
vec3 canal(vec2 uv){ float i=floor(uv.x*7.); vec3 c=vec3(mod(floor(i/2.),2.)<.5?1.:0.,i<3.5?1.:0.,mod(i,2.)<.5?1.:0.)*.78;
  if(uv.y<.34){ float k=6.-i; c=mod(i,2.)<.5?vec3(mod(floor(k/2.),2.)<.5?1.:0.,k<3.5?1.:0.,1.)*.6*step(.5,mod(i+1.,2.)):vec3(.06); }
  if(uv.y<.26){ c=uv.x<.18?vec3(0.,.13,.3):uv.x<.36?vec3(.96):uv.x<.54?vec3(.2,0.,.42):vec3(.07+.05*step(.8,uv.x)); }
  return c; }` },
  { nom: "Couloir jaune", glsl: `
vec3 canal(vec2 uv){ vec2 q=(uv-.5)*vec2(1.333,1.); float m=t*.55; vec3 o=vec3(.12*sin(t*.4),.86+.018*sin(t*3.4),m), d=normalize(vec3(q.x+.1*sin(t*.23),q.y-.02,.85));
  d.xy+=.012*vec2(sin(t*1.7),cos(t*3.4)); vec3 inv=1./d; float tx=(sign(d.x)-o.x)*inv.x, ty=((d.y>0.?1.62:0.)-o.y)*inv.y; float s=min(tx,ty); vec3 p=o+d*s; vec3 c;
  if(tx<ty){ float z=p.z; float seg=floor(z/3.); float ouvert=step(.45,h1(seg*3.1+step(0.,d.x)*7.))*step(.9,mod(z,3.))*step(mod(z,3.),2.1)*step(p.y,1.36);
    c=vec3(.80,.70,.33)*(.9+.1*step(.5,fract(z*7.)))*(.88+.2*fbm(vec2(z*2.,p.y*3.))); c*=p.y<.1?.72:1.; c=mix(c,vec3(.30,.25,.09)*(.7+.3*bruit(vec2(seg,t*.2))),ouvert); }
  else if(d.y>0.){ vec2 g=fract(vec2(p.x*1.5+.5,p.z*1.5)); float j=step(.03,g.x)*step(.03,g.y); c=vec3(.78,.73,.5)*(.8+.2*j);
    float k=floor(p.z/1.333); float l=step(abs(p.x),.34)*step(.3,fract(p.z/1.333))*step(fract(p.z/1.333),.8); float on=h1(k*5.)>.82?step(.5,bruit(vec2(t*9.,k))):1.; c=mix(c,vec3(1.25,1.2,.95)*mix(.3,1.,on),l); }
  else c=vec3(.52,.44,.2)*(.75+.4*fbm(p.xz*9.));
  float lum=.72+.28*cos((p.z)*4.712); c*=lum; return mix(vec3(.34,.29,.1),c,exp(-max(0.,s-1.)*.13)); }` },
  { nom: "Œil", glsl: `
vec3 canal(vec2 uv){ vec2 q=(uv-.5)*vec2(2.66,2.); vec2 r=clamp(souris,-1.,1.)*vec2(.34,.17)+.012*vec2(bruit(vec2(floor(t*3.),1.))-.5,bruit(vec2(floor(t*3.),5.))-.5);
  float c=mod(t,5.7), cl=smoothstep(0.,.09,c)*(1.-smoothstep(.13,.3,c)); float ouv=.62*(1.-cl);
  float haut=ouv*(1.-pow(abs(q.x)/1.12,2.2)), bas=-.46*(1.-pow(abs(q.x)/1.12,2.6));
  float peau=.42+.16*fbm(q*vec2(3.,9.))-.18*smoothstep(.5,.0,abs(q.y-haut-.16))*.6; peau*=.75+.3*smoothstep(1.4,.2,length(q)); vec3 col=vec3(peau);
  float pli=smoothstep(.035,.0,abs(q.y-haut*.98-.2)); col-=pli*.22;
  float d=length(q-r), a=atan(q.y-r.y,q.x-r.x); float bl=.86-.35*smoothstep(.5,1.15,length(q*vec2(.9,1.3))); bl-=.13*smoothstep(.55,.8,fbm(vec2(a*5.,d*6.)))*smoothstep(.4,1.,d);
  float fib=fbm(vec2(a*9.,d*4.)); float iris=.2+.5*fib*smoothstep(.12,.36,d); iris*=1.-smoothstep(.35,.42,d); float pup=.15+.025*sin(t*.7);
  float o=mix(iris,bl,smoothstep(.39,.43,d)); o*=smoothstep(pup,pup+.025,d); o+=.95*smoothstep(.055,.035,length(q-r*.8-vec2(-.13,.15)))+.3*smoothstep(.04,.02,length(q-r*.8-vec2(.12,-.12)));
  o*=1.-.55*smoothstep(.22,.0,haut-q.y); float dedans=smoothstep(0.,.02,haut-q.y)*smoothstep(0.,.02,q.y-bas)*step(abs(q.x),1.12);
  col=mix(col,vec3(o),dedans); float cils=smoothstep(.05,.0,abs(q.y-haut))*step(abs(q.x),1.05); col*=1.-.85*cils; return col*vec3(.88,1.,.94)*1.05; }` },
  { nom: "Surveillance", glsl: `
vec3 canal(vec2 uv){ vec2 p=(floor(uv*vec2(320.,240.))+.5)/vec2(320.,240.); vec3 s=textureLod(surveillance,p,0.).rgb; float l=pow(clamp(dot(s,vec3(.3,.59,.11)),0.,1.),1./2.2); l=.04+min(.95,l*(.8+1.6*nuit)); l+=(h2(p*400.+floor(t*12.))-.5)*.1;
  vec3 c=vec3(l)*vec3(.9,1.,.97); vec4 x=texte(uv); return mix(c,x.rgb,x.a); }` },
  { nom: "Aucun signal", glsl: `
vec3 canal(vec2 uv){ vec3 c=vec3(.045,.07,.86)*(.96+.04*bruit(vec2(uv.y*40.,t*8.))); vec4 x=texte(uv+vec2((h1(floor(uv.y*120.)+floor(t*24.))-.5)*.003,0.)); return mix(c,x.rgb,x.a); }` },
  { nom: "Mire", glsl: `
vec3 canal(vec2 uv){ vec2 q=(uv-.5)*vec2(4.,3.); vec2 g=abs(fract(q*4.)-.5); vec3 c=mix(vec3(.4),vec3(.92),step(.455,max(g.x,g.y))); float r=length(q);
  if(r<1.33){ float y=q.y; c=vec3(.93); if(y>.72) c=vec3(.93); else if(y>.36) c=vec3(step(.5,fract(q.x*2.))*.7+.1); else if(y>-.1){ float i=floor((q.x+1.33)/2.66*6.); c=i<1.?vec3(.75,.75,.1):i<2.?vec3(.1,.72,.75):i<3.?vec3(.1,.7,.1):i<4.?vec3(.72,.1,.7):i<5.?vec3(.75,.1,.1):vec3(.1,.1,.8); }
    else if(y>-.36) c=vec3(.5+.5*sign(sin(q.x*(18.+22.*(q.x+1.33))))); else if(y>-.7) c=vec3(floor((q.x+1.33)/2.66*6.)/5.); else c=vec3(.06);
    c=mix(c,vec3(.97),smoothstep(.02,.0,abs(r-1.33))); if(max(abs(q.x),0.)<.014&&y<.36&&y>-.36) c=vec3(1.); }
  vec4 x=texte(uv); return mix(c,x.rgb,x.a); }` },
  { nom: "Piscine", glsl: `
// Écrite sans branche ni paramètre de sortie : la première version faisait planter la carte graphique sous Windows (Direct3D 11)
vec3 mur(vec3 p,vec3 n){ vec3 m=step(.5,abs(n)); vec2 g=mix(mix(p.xy,p.xz,m.y),p.zy,m.x); vec2 f=fract(g*5.); float j=smoothstep(.0,.05,f.x)*smoothstep(.0,.05,f.y); vec3 c=mix(vec3(.62,.72,.7),vec3(.86,.95,.92),j);
  float o=step(abs(p.x-.35),.42)*step(p.y,1.15)*step(.5,-n.z); c=mix(c,vec3(.01,.03,.035),o); c=mix(c,vec3(1.15,1.2,1.1),m.x*step(1.25,p.y)*step(p.y,1.65)*step(.35,fract(p.z*.5)));
  return c*(.62+.3*smoothstep(-.2,1.9,p.y)); }
vec4 salle(vec3 o,vec3 d){ vec3 b=vec3(1.9,1.0,3.6), c=vec3(0.,1.,0.); vec3 u=step(0.,d)*2.-1.; vec3 a=(b-u*(o-c))/max(abs(d),vec3(1e-4)); float s=min(a.x,min(a.y,a.z)); vec3 n=-u*step(a,vec3(s)); return vec4(mur(o+d*s,n),s); }
vec3 canal(vec2 uv){ vec2 q=(uv-.5)*vec2(1.333,1.); vec3 o=vec3(.25*sin(t*.11),.95+.02*sin(t*.5),-3.1), d=normalize(vec3(q.x+.08*sin(t*.09),q.y-.08,.8)); vec4 fond=salle(o,d); float e=(.28-o.y)/min(d.y,-1e-4);
  vec3 p=o+d*min(e,20.); vec2 w=vec2(bruit(p.xz*5.+t*.5),bruit(p.zx*5.-t*.4+9.))-.5; vec3 n=normalize(vec3(w.x*.13,1.,w.y*.13)); vec3 r=salle(p,reflect(d,n)).rgb; float f=.12+.8*pow(clamp(1.+dot(d,n),0.,1.),3.);
  float ca=pow(clamp(1.-abs(sin(bruit(p.xz*3.5+t*.25)*9.)),0.,1.),4.); vec3 eau=mix(vec3(.05,.46,.5)+ca*.16,r,f); vec3 c=mix(fond.rgb,eau,step(d.y,0.)*step(e,fond.w));
  return c*(.95+.05*step(.3,bruit(vec2(t*6.,2.)))); }` },
  { nom: "Route de nuit", glsl: `
vec3 canal(vec2 uv){ vec2 q=(uv-.5)*vec2(1.333,1.); q.y+=.004*sin(t*11.); float hz=.09; vec3 c=vec3(.012,.016,.03)*(1.+fbm(q*5.)); if(q.y<hz){ float z=.34/(hz-q.y); float x=q.x*z+.14*sin(z*.12+t*.13)*z*.12; float v=z+t*7.;
    float ph=exp(-z*.1)*smoothstep(3.2,.4,abs(x)); vec3 r=abs(x)<1.25?vec3(.33,.32,.31)*(.7+.5*h2(floor(vec2(x*28.,v*9.)))):vec3(.16,.19,.09)*(.4+fbm(vec2(x*4.,v*2.)));
    r=mix(r,vec3(1.,.93,.7),step(abs(x),.045)*step(fract(v*.22),.45)); r=mix(r,vec3(.95),step(abs(abs(x)-1.13),.035)); c=r*ph*1.7; }
  float k=floor(t*.5); vec2 b=vec2(.0,hz+.01); c+=vec3(1.,.25,.15)*.0006/(dot(q-b,q-b)+.0006)*step(.6,h1(k)); return c; }` },
  { nom: "Horloge", glsl: `
float aig(vec2 q,float a,float l,float e){ vec2 d=vec2(sin(a),cos(a)); float s=dot(q,d); return step(-.12,s)*step(s,l)*smoothstep(e,e-.012,abs(q.x*d.y-q.y*d.x)); }
vec3 canal(vec2 uv){ vec2 q=(uv-.5)*vec2(2.66,2.); vec3 c=vec3(.52,.5,.4)*(.8+.25*fbm(q*2.)); float r=length(q+vec2(-.05,.07)); c*=1.-.4*smoothstep(.95,.7,r); r=length(q); if(r<.82){ c=vec3(.93,.92,.85); float a=atan(q.x,q.y)/6.28318*60.; float f=abs(fract(a+.5)-.5); float g=mod(floor(a+.5),5.)<.5?1.:0.;
    c*=1.-.9*step(f,mix(.07,.2,g))*step(mix(.7,.6,g),r)*step(r,.75); float s=floor(t)+smoothstep(0.,.16,fract(t))-1.; float x=-s*.10472+.03*exp(-fract(t)*18.)*sin(fract(t)*90.); c*=1.-.92*max(aig(q,2.05,.36,.034),aig(q,.32,.56,.024)); c=mix(c,vec3(.8,.08,.05),aig(q,x,.64,.013)); c=mix(c,vec3(.1),step(r,.04)); c*=.88+.12*smoothstep(.82,.6,r); }
  else if(r<.9) c=vec3(.12)+.25*smoothstep(.04,.0,abs(r-.86)); return c; }` },
  { nom: "Oscilloscope", glsl: `
vec3 canal(vec2 uv){ vec2 q=(uv-.5)*vec2(1.333,1.); vec2 g=abs(fract(q*8.)-.5); vec3 c=vec3(.0,.05,.035)+vec3(.0,.13,.08)*step(.475,max(g.x,g.y)); float b=mod(t,9.)<6.?1.:0.; float x=uv.x; float te=fract(t*.4); float ph=fract(x*2.); float ecg=(.05*exp(-pow((ph-.3)*22.,2.))+.36*exp(-pow((ph-.45)*60.,2.))-.12*exp(-pow((ph-.49)*60.,2.))+.08*exp(-pow((ph-.68)*16.,2.)))*b; float y=ecg-.04+.004*sin(x*90.+t*20.);
  float e=te-x; e=e<0.?e+1.:e; float d=abs(q.y-y); c+=vec3(.3,1.,.6)*(smoothstep(.012,.004,d)+.25*exp(-d*30.))*exp(-e*2.6)*1.25; return c; }` },
  { nom: "Ciel", glsl: `
vec3 canal(vec2 uv){ vec2 q=uv*vec2(1.333,1.); float n=fbm(q*2.6+vec2(t*.05,0.)+.5*fbm(q*4.-t*.02)); vec3 c=mix(vec3(.16,.42,.8),vec3(.45,.68,.92),1.-uv.y); c=mix(c,vec3(1.),smoothstep(.45,.75,n)); c-=.18*smoothstep(.62,.9,n); return c; }` },
  { nom: "Chaise vide", glsl: `
float bx(vec3 p,vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
float sc(vec3 p){ float a=t*.16; p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz; float d=bx(p-vec3(0,.46,0),vec3(.22,.02,.22)); vec3 q=vec3(abs(p.x),p.y,abs(p.z)); d=min(d,bx(q-vec3(.2,.23,.2),vec3(.018,.23,.018))); d=min(d,bx(vec3(abs(p.x),p.yz)-vec3(.2,.72,-.2),vec3(.018,.27,.018))); d=min(d,bx(p-vec3(0,.88,-.2),vec3(.2,.07,.012))); d=min(d,bx(p-vec3(0,.68,-.2),vec3(.2,.03,.01))); return min(d,p.y); }
vec3 canal(vec2 uv){ vec2 q=(uv-.5)*vec2(1.333,1.); vec3 o=vec3(0.,1.05,2.5), d=normalize(vec3(q.x,q.y-.24,1.45)*vec3(1,1,-1)); float s=0.; for(int i=0;i<48;i++){ float h=sc(o+d*s); if(h<.002||s>9.) break; s+=h; } if(s>9.) return vec3(.01,.008,.01); vec3 p=o+d*s; vec2 e=vec2(.003,0.); vec3 n=normalize(vec3(sc(p+e.xyy)-sc(p-e.xyy),sc(p+e.yxy)-sc(p-e.yxy),sc(p+e.yyx)-sc(p-e.yyx)));
  vec3 L=vec3(.35,3.,.3)-p; float D=length(L); L/=D; float om=1.,u=.03; for(int i=0;i<16;i++){ float h=sc(p+L*u); om=min(om,8.*h/u); u+=clamp(h,.02,.2); if(h<.001) break; } om=clamp(om,0.,1.); float cone=smoothstep(.75,.25,length(p.xz)); vec3 c=(p.y>.01?vec3(.62,.36,.2):vec3(.42,.4,.4))*max(0.,dot(n,L))*om*cone*1.5+.012; return sqrt(c)*vec3(1.,.94,.84); }` },
  { nom: "Porte", glsl: `
vec3 canal(vec2 uv){ vec2 q=(uv-.5)*vec2(1.333,1.); vec3 c=vec3(.10,.11,.135)*(.7+.5*fbm(q*3.)); float sol=-.3; float ou=.02+.16*(.5+.5*sin(t*.21))*smoothstep(.2,.8,bruit(vec2(t*.1,4.))); float g=.17-ou*2.; bool cadre=abs(q.x)<.185&&q.y<.3&&q.y>sol; if(cadre) c=vec3(.2,.2,.22); if(abs(q.x)<.17&&q.y<.285&&q.y>sol){ if(q.x>g) c=vec3(1.,.93,.72)*(.92+.08*bruit(vec2(t*12.,0.))); else { float k=(q.x+.17)/(g+.17); c=vec3(.15,.13,.14)*(.8+.4*step(.12,k)*step(k,.88)*step(.05,abs(q.y-.02))); c+=vec3(.5,.42,.25)*smoothstep(.012,.004,length(vec2((k-.88)*.25,q.y+.03))); } }
  if(q.y<sol){ c=vec3(.07,.07,.08)*(.8+.4*bruit(q*vec2(30.,80.))); float z=(sol-q.y); float x0=mix(g,g-.35,z*4.), x1=mix(.17,.42,z*4.); c+=vec3(.95,.82,.55)*smoothstep(x0-.02-z*.2,x0+.02,q.x)*smoothstep(x1+.02+z*.2,x1-.02,q.x)*exp(-z*5.)*(ou*5.+.05); }
  c+=vec3(.3,.25,.16)*exp(-length(q-vec2(.1,0.))*5.)*ou*2.5; return c; }` },
  { nom: "Cassette", glsl: `
vec3 canal(vec2 uv){ float s=smoothstep(.09,.0,abs(uv.y-fract(-t*.17)*1.3+.15)); float l=floor(uv.y*240.); vec2 p=uv+vec2((h1(l+floor(t*30.))-.5)*.16*s+.003*sin(uv.y*30.+t*4.),0.); vec2 q=(p-.5)*vec2(1.333,1.); vec3 c=mix(vec3(.62,.3,.3),vec3(.98,.72,.42),smoothstep(.45,-.1,q.y)); float so=length(q-vec2(.12,.02)); c=mix(c,vec3(1.,.92,.68),smoothstep(.13,.12,so)); if(q.y<-.08){ c=mix(vec3(.3,.17,.27),vec3(.13,.09,.18),smoothstep(-.08,-.5,q.y)); float e=bruit(vec2(q.x*7./(.12-q.y),q.y*150.+t*1.4)); c+=vec3(.95,.62,.35)*smoothstep(.62,.8,e)*smoothstep(.22,.0,abs(q.x-.12)); }
  c+=s*step(.72,h2(vec2(floor(uv.x*60.),l+floor(t*30.))))*.8; if(uv.y<.035) c=vec3(h2(vec2(floor(uv.x*90.),l+floor(t*30.)))*.7); vec4 x=texte(p); return mix(c,x.rgb,x.a); }` },
  { nom: "Quelqu'un", glsl: `
vec3 canal(vec2 uv){ vec2 q=(uv-.5)*vec2(1.333,1.); q+=.002*vec2(sin(t*1.3),cos(t*.9)); float n=bruit(vec2(t*.13,8.)); vec3 c=vec3(.86,.87,.84)-.12*length(q)+.03*fbm(q*3.+t*.05); vec2 p=q-vec2(.09,-.07); float la=step(.25,n); float b=.0025*sin(t*2.); float d=length((p-vec2(b,.095))*vec2(1.,.85))-.0145; d=min(d,max(abs(p.x-b*.6)-.019-.05*max(0.,.05-abs(p.y-.05))*1.6,abs(p.y-.04)-.045)); d=min(d,max(abs(abs(p.x)-.0095)-.0075,abs(p.y+.045)-.05)); float f=smoothstep(.004,-.002,d)*la; vec2 o=(q-vec2(.16,-.172)); float om=smoothstep(1.,.0,length(o*vec2(9.,55.)))*la; c-=.28*om; c=mix(c,vec3(.10,.10,.12),f*.93); return c*(.97+.03*h2(floor(uv*vec2(300.,220.))+floor(t*24.))); }` },
];
export const NOMS_CHAINES = CHAINES.map((c) => c.nom);
export const NEIGE = 0, OEIL = 3, SURVEILLANCE = 4, SIGNAL = 5, MIRE = 6, CASSETTE = 14;

// Incrustations (une case par chaîne, fond transparent), retracées une fois par seconde
function creerTextes() {
  const c = document.createElement("canvas"); c.width = LC * COLS; c.height = HC * COLS;
  const x = c.getContext("2d"), tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const p = (n) => String(n).padStart(2, "0");
  const ecrire = (k, s, X, Y, t, coul, al = "left") => {
    x.font = `${t}px VT323, "Courier New", monospace`; x.textAlign = al; x.fillStyle = "rgba(0,0,0,.55)";
    const ox = (k % COLS) * LC, oy = (COLS - 1 - Math.floor(k / COLS)) * HC;
    x.fillText(s, ox + X + 2, oy + Y + 2); x.fillStyle = coul; x.fillText(s, ox + X, oy + Y);
  };
  return { tex, maj(t) {
    x.clearRect(0, 0, c.width, c.height);
    const d = new Date(), s = Math.floor(t);
    ecrire(SURVEILLANCE, "CAM 13", 18, 34, 26, "#f2fff8"); ecrire(SURVEILLANCE, `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`, 302, 34, 26, "#f2fff8", "right");
    ecrire(SURVEILLANCE, "PERSONNE", 18, 224, 24, "#f2fff8");
    ecrire(SIGNAL, "AUCUN SIGNAL", 160, 118, 42, "#f4f6ff", "center"); if (s % 2) ecrire(SIGNAL, "VEUILLEZ RESTER", 160, 150, 26, "#f4f6ff", "center");
    ecrire(MIRE, "CANAL 13", 160, 52, 22, "#101010", "center"); ecrire(MIRE, "FIN DES PROGRAMMES", 160, 200, 17, "#f0f0f0", "center");
    ecrire(CASSETTE, "LECTURE", 20, 36, 28, "#ffffff"); ecrire(CASSETTE, `0:00:${p(13 + (s % 4))}`, 300, 220, 26, "#ffffff", "right");
    tex.needsUpdate = true;
  } };
}

export function creerChaines(renderer) {
  const cible = new THREE.WebGLRenderTarget(LC * COLS, HC * COLS, { depthBuffer: false });
  cible.texture.colorSpace = THREE.NoColorSpace;
  // Version minuscule et floue de la planche : lumière que l'écran renvoie sur son encadrement
  const ambiance = new THREE.WebGLRenderTarget(64, 64, { depthBuffer: false });
  const surveillance = new THREE.WebGLRenderTarget(LC, HC, { samples: 0 });
  const textes = creerTextes(), souris = new THREE.Vector2();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false; scene.add(quad);
  const temps = { value: 0 }, nuit = { value: 0 };
  const mats = CHAINES.map((c, k) => new THREE.ShaderMaterial({
    uniforms: { t: temps, souris: { value: souris }, textes: { value: textes.tex }, surveillance: { value: surveillance.texture }, nuit, tuile: { value: new THREE.Vector2(k % COLS, Math.floor(k / COLS)) } },
    vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader: `${COMMUN}${c.glsl}\nvoid main(){ gl_FragColor=vec4(clamp(canal(vUv),0.,1.),1.); }`, depthTest: false, depthWrite: false, toneMapped: false,
  }));
  const reduire = new THREE.ShaderMaterial({ uniforms: { img: { value: cible.texture } }, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader: "varying vec2 vUv; uniform sampler2D img; void main(){ vec2 k=floor(vUv*4.), f=fract(vUv*4.); vec3 s=vec3(0.); for(int i=0;i<6;i++) for(int j=0;j<6;j++) s+=textureLod(img,(k+clamp(f+(vec2(float(i),float(j))-2.5)*.06,.01,.99))/4.,0.).rgb; gl_FragColor=vec4(s/36.,1.); }" });
  // Tant que le programme d'une chaîne n'est pas compilé, elle montre de la neige
  const pretes = CHAINES.map(() => false);
  let seconde = -1, tour = 0;
  return {
    texture: cible.texture, ambiance: ambiance.texture, surveillance, souris, nuit,
    // Lance la compilation d'une chaîne (k) ou de la réduction (k absent), sans bloquer
    compiler(k) { quad.material = k === undefined ? reduire : mats[k]; const r = renderer.getRenderTarget(); renderer.setRenderTarget(cible); renderer.compile(scene, cam); renderer.setRenderTarget(r); },
    pretes,
    // utiles : numéros des chaînes regardées. Une image sur deux pour chacune (30 i/s, comme une vraie télé).
    dessiner(t, utiles, tout = false) {
      temps.value = t; if (Math.floor(t) !== seconde) { seconde = Math.floor(t); textes.maj(t); }
      tour ^= 1; const auto = renderer.autoClear; renderer.autoClear = false; cible.scissorTest = true;
      for (const k of utiles) {
        if (!tout && (k & 1) !== tour) continue;
        cible.viewport.set((k % COLS) * LC, Math.floor(k / COLS) * HC, LC, HC); cible.scissor.copy(cible.viewport);
        quad.material = mats[pretes[k] ? k : 0]; renderer.setRenderTarget(cible); renderer.render(scene, cam);
      }
      quad.material = reduire; renderer.setRenderTarget(ambiance); renderer.render(scene, cam);
      renderer.setRenderTarget(null); renderer.autoClear = auto;
    },
  };
}
