// 10 Planche infinie : des projets éparpillés sur une planche qui se répète dans toutes les directions.
// Chaque carte est une image d'un projet (4 par projet). Au survol, les cartes du même projet viennent se regrouper
// autour de la carte survolée (qui passe devant et grandit un peu) ; les autres s'écartent. Tout se défait dès qu'on la quitte.
import { PROJETS, visuel } from "../../commun/navigation/projets.js";
import { demarrer, Ressort, suivrePointeur, deltaMolette, creerPanneau, ICONES, echapper, mod, reglages } from "../../commun/navigation/navigation.js";
import { ouvrirFiche, ficheOuverte } from "../../commun/navigation/fiche.js";

const TEINTE = "#8fd14f";
const VARIANTES = 4, COLS = 8, RANGS = 6;
const $ = (id) => document.getElementById(id);
const opts = { ecartement: 1, frottement: 4, delai: 0.12, regroupement: 1 };

// Graine fixe : la planche est toujours la même
let graine = 11;
const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647;

// ---------- Cartes : une case de la grille par image, cases mélangées pour éparpiller les projets ----------
const cases = Array.from({ length: COLS * RANGS }, (_, k) => k);
for (let k = cases.length - 1; k > 0; k--) { const j = Math.floor(hasard() * (k + 1)); [cases[k], cases[j]] = [cases[j], cases[k]]; }
const cartes = [];
PROJETS.forEach((p, pi) => {
  for (let v = 0; v < VARIANTES; v++) {
    const k = cases[pi * VARIANTES + v];
    const el = document.createElement("div");
    el.className = "carte"; el.dataset.k = cartes.length; el.style.background = p.couleur;
    el.setAttribute("aria-label", `${p.nom}, image ${v + 1}`);
    el.innerHTML = visuel(p, v);
    $("cartes").appendChild(el);
    cartes.push({
      el, p, v, col: k % COLS, rang: Math.floor(k / COLS), jx: hasard(), jy: hasard(),
      ox: new Ressort(0, 120, 0.82), oy: new Ressort(0, 120, 0.82), s: new Ressort(1, 160, 0.75), o: new Ressort(1, 90, 1),
      hx: 0, hy: 0, sx: 0, sy: 0,
    });
  }
});
$("aide").innerHTML = `<span>${ICONES.main}Glisser dans tous les sens</span><span>${ICONES.souris}Molette ou pavé tactile</span><span>Survoler une carte</span>`;

creerPanneau([
  { type: "curseur", nom: "Délai avant regroupement", min: 0, max: 0.6, pas: 0.02, valeur: opts.delai, format: (v) => Math.round(v * 1000) + " ms", change: (v) => (opts.delai = v) },
  { type: "curseur", nom: "Serrage de l'amas", min: 0.6, max: 1.6, pas: 0.05, valeur: 1, format: (v) => "× " + v.toFixed(2), change: (v) => (opts.regroupement = v) },
  { type: "curseur", nom: "Écartement des autres", min: 0, max: 2, pas: 0.05, valeur: 1, format: (v) => "× " + v.toFixed(2), change: (v) => (opts.ecartement = v) },
  { type: "curseur", nom: "Glisse de la planche", min: 1, max: 10, pas: 0.5, valeur: opts.frottement, format: (v) => (v <= 2 ? "longue" : v >= 7 ? "courte" : "moyenne"), change: (v) => (opts.frottement = v) },
]);

// ---------- Mise en page ----------
let L = 0, H = 0, cw = 300, ch = 180, TW = 2600, TH = 1700;
function taille() {
  L = innerWidth; H = innerHeight;
  cw = Math.max(200, Math.min(380, L * 0.2)); ch = Math.round(cw * 0.58);
  // La planche (une tuile) est toujours plus grande que l'écran : chaque carte n'apparaît qu'une fois à la fois.
  TW = Math.max(COLS * cw * 1.3, L + cw * 2 + 100); TH = Math.max(RANGS * ch * 1.85, H + ch * 2 + 100);
  const cx = TW / COLS, cy = TH / RANGS;
  for (const c of cartes) {
    c.el.style.width = cw + "px"; c.el.style.height = ch + "px";
    c.hx = c.col * cx + (cx - cw) * c.jx + (c.rang % 2) * cx * 0.5;
    c.hy = c.rang * cy + (cy - ch) * c.jy;
  }
}

// ---------- Caméra : glisser avec inertie ----------
const cam = { x: 0, y: 0, vx: 0, vy: 0, tenue: false };
suivrePointeur($("scene"), {
  debut: () => { cam.tenue = true; lacher(); },
  mouvement: (dx, dy, vx, vy) => { cam.x -= dx; cam.y -= dy; cam.vx = -vx; cam.vy = -vy; },
  fin: (vx, vy) => { cam.tenue = false; cam.vx = -vx; cam.vy = -vy; },
  clic: (cible) => {
    const el = cible.closest(".carte"); if (!el) return;
    const c = cartes[Number(el.dataset.k)];
    if (centre === c) ouvrirFiche(c.el, c.p, { variante: c.v, rayon: 14, apresFermeture: () => (survolDepuis = 0) });
    else { survolee = c; survolDepuis = opts.delai; }
  },
});
addEventListener("wheel", (e) => {
  if (ficheOuverte() || e.target.closest(".panneau")) return;
  e.preventDefault();
  const d = deltaMolette(e);
  // Molette seule : vertical ; Maj + molette : horizontal ; pavé tactile : les deux
  cam.x += e.shiftKey ? d.y : d.x; cam.y += e.shiftKey ? 0 : d.y;
  cam.vx = 0; cam.vy = 0; dernierDefilement = performance.now();
  lacher();
}, { passive: false });
addEventListener("keydown", (e) => {
  if (ficheOuverte() || e.target.closest?.(".panneau")) return;
  const pas = 600;
  if (e.key === "ArrowLeft") cam.vx = -pas * 2; else if (e.key === "ArrowRight") cam.vx = pas * 2;
  else if (e.key === "ArrowUp") cam.vy = -pas * 2; else if (e.key === "ArrowDown") cam.vy = pas * 2;
  else if (e.key === "Enter" && centre) ouvrirFiche(centre.el, centre.p, { variante: centre.v });
});

// ---------- Survol et regroupement ----------
const pointeur = { x: -1, y: -1, dedans: false };
// Au doigt, il n'y a pas de survol : un appui sur une carte la vise, et elle le reste une fois le doigt levé.
for (const type of ["pointermove", "pointerdown"]) addEventListener(type, (e) => { pointeur.x = e.clientX; pointeur.y = e.clientY; pointeur.dedans = true; });
document.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") pointeur.dedans = false; });
let survolee = null, survolDepuis = 0, centre = null, dernierDefilement = 0;
let amas = []; // [{ carte, dx, dy }] : places autour de la carte centrale

function lacher() { centre = null; survolee = null; survolDepuis = 0; amas = []; }

// Places de l'amas, autour de la carte centrale (inspirées de la maquette : en éventail qui se chevauche)
const PLACES = [[-0.62, -0.5], [0.64, -0.36], [-0.48, 0.56], [0.7, 0.6], [0, -0.8], [0, 0.85]];
function former(c) {
  centre = c;
  const freres = cartes.filter((k) => k.p === c.p && k !== c);
  // Chaque sœur prend la place la plus proche de sa direction d'arrivée (affectation gloutonne)
  const libres = PLACES.slice(0, Math.max(freres.length, 4)).map(([x, y]) => ({ x: x * cw, y: y * ch }));
  const pos = (k) => ({ x: k.sx + k.ox.x - c.sx, y: k.sy + k.oy.x - c.sy });
  const couples = [];
  for (const f of freres) for (const [j, l] of libres.entries()) {
    const p = pos(f), a = Math.atan2(p.y, p.x), b = Math.atan2(l.y, l.x);
    couples.push({ f, j, cout: Math.abs(mod(a - b + Math.PI, Math.PI * 2) - Math.PI) });
  }
  couples.sort((a, b) => a.cout - b.cout);
  const prisF = new Set(), prisJ = new Set();
  amas = [];
  for (const k of couples) {
    if (prisF.has(k.f) || prisJ.has(k.j)) continue;
    prisF.add(k.f); prisJ.add(k.j); amas.push({ carte: k.f, dx: libres[k.j].x, dy: libres[k.j].y });
  }
  const leg = $("legende");
  leg.innerHTML = `${echapper(c.p.nom)}<small>${echapper(c.p.cat)} / ${VARIANTES} images</small>`;
  leg.animate([{ opacity: 0, transform: leg.style.transform + " translateY(10px)" }, { opacity: 1 }], { duration: 320 / reglages.ralenti, easing: "cubic-bezier(.2,.8,.2,1)" });
}

// ---------- Plan miniature ----------
const plan = $("plan"), pctx = plan.getContext("2d");
function dessinerPlan() {
  const W = plan.width, Hh = plan.height, k = Math.min(W / TW, Hh / TH);
  pctx.clearRect(0, 0, W, Hh);
  for (const c of cartes) {
    pctx.fillStyle = c.p.couleur; pctx.globalAlpha = centre && c.p !== centre.p ? 0.35 : 0.9;
    pctx.fillRect(c.hx * k, c.hy * k, cw * k, ch * k);
  }
  pctx.globalAlpha = 1; pctx.strokeStyle = TEINTE; pctx.lineWidth = 1.5;
  const x = mod(cam.x, TW) * k, y = mod(cam.y, TH) * k, w = L * k, h = H * k;
  for (const ox of [0, -TW * k]) for (const oy of [0, -TH * k]) pctx.strokeRect(x + ox, y + oy, w, h);
}

// ---------- Boucle ----------
demarrer({
  teinte: TEINTE,
  redimensionner: taille,
  pas(dt) {
    if (!cam.tenue) {
      cam.x += cam.vx * dt; cam.y += cam.vy * dt;
      const f = Math.exp(-opts.frottement * dt); cam.vx *= f; cam.vy *= f;
      if (Math.hypot(cam.vx, cam.vy) < 4) cam.vx = cam.vy = 0;
    }
    const enMouvement = cam.tenue || Math.hypot(cam.vx, cam.vy) > 30 || performance.now() - dernierDefilement < 160;
    if (enMouvement && centre) lacher();

    // Positions à l'écran des maisons (repliées dans la fenêtre [-cw, TW - cw)).
    // L'amas se défait dès que la planche bouge : une carte regroupée ne se replie donc jamais en cours de route.
    for (const c of cartes) {
      const sx = mod(c.hx - cam.x + cw, TW) - cw, sy = mod(c.hy - cam.y + ch, TH) - ch;
      c.sx = sx; c.sy = sy;
    }

    // Survol : la carte sous le pointeur, une fois la planche immobile
    if (!enMouvement && pointeur.dedans && !ficheOuverte()) {
      const el = document.elementFromPoint(pointeur.x, pointeur.y)?.closest?.(".carte");
      const c = el ? cartes[Number(el.dataset.k)] : null;
      if (centre && c !== centre) lacher();
      if (!centre) {
        if (c !== survolee) { survolee = c; survolDepuis = 0; }
        else if (c && (survolDepuis += dt) >= opts.delai) former(c);
      }
    } else if (!ficheOuverte() && !pointeur.dedans && centre) lacher();

    // Cibles des ressorts
    const g = opts.regroupement;
    const ccx = centre ? centre.sx + cw / 2 : 0, ccy = centre ? centre.sy + ch / 2 : 0;
    const dans = new Map(amas.map((a) => [a.carte, a]));
    for (const c of cartes) {
      if (!centre) { c.ox.cible = 0; c.oy.cible = 0; c.s.cible = 1; c.o.cible = 1; continue; }
      if (c === centre) { c.ox.cible = 0; c.oy.cible = 0; c.s.cible = 1.16; c.o.cible = 1; continue; }
      const a = dans.get(c);
      if (a) {
        c.ox.cible = centre.sx + a.dx * g - c.sx; c.oy.cible = centre.sy + a.dy * g - c.sy;
        c.s.cible = 0.94; c.o.cible = 1;
      } else {
        // Écartement radial, plus fort près de l'amas
        const dx = c.sx + cw / 2 - ccx, dy = (c.sy + ch / 2 - ccy) * (cw / ch) * 0.8, d = Math.hypot(dx, dy) || 1;
        const R = cw * 2.6, pousse = Math.max(0, R - d) / R;
        const f = pousse * pousse * cw * 1.3 * opts.ecartement;
        c.ox.cible = (dx / d) * f; c.oy.cible = (dy / d) * f * 0.8;
        c.s.cible = 0.9; c.o.cible = 0.38;
      }
    }
    for (const c of cartes) { c.ox.pas(dt); c.oy.pas(dt); c.s.pas(dt); c.o.pas(dt); }
  },
  dessiner() {
    for (const c of cartes) {
      const x = c.sx + c.ox.x, y = c.sy + c.oy.x;
      const visible = x > -cw * 1.3 && x < L + cw * 0.3 && y > -ch * 1.3 && y < H + ch * 0.3;
      c.el.style.display = visible ? "" : "none";
      if (!visible) continue;
      c.el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${c.s.x})`;
      c.el.style.opacity = c.o.x;
      c.el.style.zIndex = c === centre ? 100 : amas.some((a) => a.carte === c) ? 60 : Math.round(c.s.x * 10);
      c.el.classList.toggle("centre", c === centre);
    }
    const leg = $("legende");
    leg.style.opacity = centre ? "" : 0;
    if (centre) {
      const r = ch * 1.16 / 2 + ch * 0.5 + 34;
      leg.style.transform = `translate3d(${centre.sx + centre.ox.x + cw / 2 - leg.offsetWidth / 2}px, ${centre.sy + ch / 2 + r}px, 0)`;
    }
    dessinerPlan();
  },
});
