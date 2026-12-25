// Fluidité : pendant un geste, rien n'est redessiné. La coupe, l'ouverture et la molette ne sont que des
// déplacements et des opacités, que la carte graphique fait seule, et l'aperçu attend que le doigt ait fini.
//
// Accueil sur téléphone : une expérience = tout l'écran, et une molette sous le pouce.
//
// La scène montre un monde à la fois. Glisser dessus tire une coupe penchée : le monde voisin arrive
// en aplat de sa couleur, et son aperçu en direct ne s'ouvre qu'une fois arrêté dessus (un seul aperçu
// tourne à la fois). Tourner la molette fait défiler toute la collection ; la scène rattrape alors
// l'onglet du centre, au plus trois mondes par seconde pour ne jamais faire clignoter l'écran.

import { creerApercu } from "./apercus.js";
import { creerMolette } from "../commun/molette.js";

const TAN = Math.tan((16 * Math.PI) / 180);
const DUREE = 0.36;      // passage d'un monde à l'autre quand la molette mène, en secondes
const ATTENTE = 0.2;     // arrêt nécessaire avant de lancer l'aperçu
const adoucir = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

// Le logo fait partie de chaque monde : la coupe le traverse et il reste lisible sur toutes les teintes.
const MARQUE = `<span class="marque"><svg width="27" height="27" viewBox="0 0 30 30" fill="currentColor"><path d="M3 24L13 4h6L9 24z"/><path d="M15 24L25 4h3L18 24z"/></svg>Expérimentations</span>`;

export function creerMobile({ racine, liste, num, motsBandeau, filtres, idsPour, remplirDetails, svgIcone, ouvrir }) {
  racine.innerHTML = `
    <h1 class="sr">Expérimentations</h1>
    <div class="mondes" aria-hidden="true">
      ${`<div class="monde"><div class="dedans">
        <div class="aplat"><span class="geant"></span></div>
        <div class="porte gauche"><div><span class="geant"></span></div></div><div class="porte droite"><div><span class="geant"></span></div></div>
        <div class="ombre"></div>${MARQUE}<div class="mots"><span class="mieux-pc"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="16" height="11" rx="1"/><path d="M7 17.5h6M10 14v3.5"/></svg>Meilleur sur ordinateur</span><strong></strong><p></p></div>
      </div></div>`.repeat(2)}
    </div>
    <p class="sr" aria-live="polite" id="m-annonce"></p>
    <div class="console">
      <div class="volet" id="m-volet" hidden></div>
      <div class="actions">
        <button type="button" class="lancer" id="m-lancer"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 2l12 7-12 7z" fill="currentColor"/></svg>Lancer</button>
        <button type="button" class="outil" id="m-details" aria-expanded="false" aria-controls="m-volet" aria-label="Détails de l'expérience">${svgIcone(`<path d="M10 9v6"/><circle cx="10" cy="5.4" r=".9" fill="currentColor"/>`, 24)}</button>
        <button type="button" class="outil" id="m-filtre" aria-expanded="false" aria-controls="m-volet"></button>
      </div>
      <div id="m-molette" aria-label="Choisir une expérience"></div>
    </div>`;
  const $ = (id) => racine.querySelector("#" + id);
  const mondes = racine.querySelector(".mondes");
  const couches = [...racine.querySelectorAll(".monde")].map((el) => ({ el, dedans: el.firstElementChild, id: null, pose: "" }));

  let ids = [], filtre = "tout";
  let A = null;                 // expérience affichée
  let B = null, sens = 1, q = 0; // celle qui arrive, de quel côté, et où en est la coupe
  let base = 0;                 // position de A sur la molette, pendant un geste sur la scène
  let mode = "suite";           // "suite" : la scène rattrape la molette ; "direct" : la coupe suit le doigt
  let intro = false, calme = 0, W = 1, H = 1, sale = true;

  // ---------- Aperçu en direct ----------
  const vif = document.createElement("div");
  vif.className = "vif";
  // Fond, bandeau de mots, puis les éléments de l'aperçu : le texte passe derrière eux, comme sur ordinateur.
  const fond = document.createElement("canvas"), canvas = document.createElement("canvas"), bandeau = document.createElement("div");
  bandeau.className = "bandeau"; bandeau.innerHTML = "<div><span></span></div>".repeat(4);
  vif.append(fond, bandeau, canvas);
  let apercu = null, vivant = null;
  function eteindre() {
    apercu = null; vivant = null; vif.remove();
    for (const c of couches) c.el.classList.remove("ouvert");
  }
  // Finesse de l'aperçu : 1,5 point par pixel suffit sous le titre et l'ombre. Si le téléphone ne suit pas
  // (moins de 45 images par seconde pendant une seconde), elle passe à 1 pour le reste de la visite.
  let finesse = 1.5;
  try { if (sessionStorage.getItem("accueil-finesse") === "1") finesse = 1; } catch {}
  function taille() { if (apercu && W > 1) apercu.redimensionner(W, H, Math.min(devicePixelRatio || 1, finesse)); }
  let images = 0, temps = 0, avant = 0;
  function surveiller() {
    const t = performance.now(), d = t - avant; avant = t;
    if (finesse === 1 || d > 250 || (devicePixelRatio || 1) <= 1) return;
    if (++images < 40) return; // l'ouverture et le démarrage ne comptent pas
    temps += d;
    if (images < 100) return;
    if (temps / 61 > 22) { finesse = 1; try { sessionStorage.setItem("accueil-finesse", "1"); } catch {} taille(); }
    images = 40; temps = 0;
  }
  function allumer(id) {
    eteindre();
    vivant = id;
    try { apercu = creerApercu(liste[id].slug, canvas, fond); motsBandeau(id, bandeau); taille(); apercu?.dessiner(); } catch (err) { apercu = null; console.warn("Aperçu indisponible", err); }
    if (!apercu) return;
    const c = couches.find((x) => x.id === id);
    c.dedans.prepend(vif);
    images = 0; temps = 0;
    c.el.classList.add("ouvert");
    // L'aplat s'ouvre en deux le long de la pente et laisse voir l'expérience.
    if (!molette.reduit) {
      const loin = W / 2 + (H * TAN) / 2 + 4;
      for (const [cote, s] of [["gauche", -1], ["droite", 1]]) {
        const porte = c.el.querySelector(`.porte.${cote}`);
        porte.style.display = "block";
        porte.animate([{ transform: "translateX(0px) skewX(-16deg)" }, { transform: `translateX(${s * loin}px) skewX(-16deg)` }], { duration: 480, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards" })
          .finished.then((a) => { porte.style.display = ""; a.cancel(); }, () => {});
      }
    }
  }

  // ---------- Couches ----------
  function couche(id, garder) {
    let c = couches.find((x) => x.id === id);
    if (c) return c;
    c = couches.find((x) => x.id !== garder) || couches[0];
    if (c.id === vivant && vivant != null) eteindre();
    c.id = id;
    const e = liste[id];
    c.el.style.setProperty("--c", e.couleur);
    for (const g of c.el.querySelectorAll(".geant")) g.textContent = num(id);
    c.el.querySelector(".mieux-pc").hidden = !e.mieuxSurPC;
    c.el.querySelector("strong").textContent = e.titre;
    c.el.querySelector("p").textContent = e.resume;
    return c;
  }
  function dessinerCoupe() {
    if (A == null) return;
    const a = couche(A, B), b = B == null ? null : couche(B, A);
    for (const c of couches) poser(c, c === a ? "dessous" : c === b ? "dessus" : "cachee", 0);
    if (b) {
      const t = (H * TAN) / 2 + 1;
      poser(b, "dessus", sens * (1 - q) * (W + 2 * t));
    }
  }
  // Le cadre penché glisse et son contenu glisse en sens inverse : le monde reste immobile, seule la coupe avance.
  function poser(c, pose, x) {
    const cle = pose + (pose === "dessus" ? x.toFixed(1) : "");
    if (c.pose === cle) return;
    c.pose = cle;
    const s = c.el.style;
    s.visibility = pose === "cachee" ? "hidden" : ""; s.zIndex = pose === "dessus" ? 2 : 1;
    s.transform = pose === "dessus" ? `translate3d(${x.toFixed(1)}px, 0, 0) skewX(-16deg)` : "";
    c.dedans.style.transform = pose === "dessus" ? `skewX(16deg) translate3d(${(-x).toFixed(1)}px, 0, 0)` : "";
  }
  function arriver(id) {
    A = id; B = null; q = 0; sale = true;
  }
  function mesurer() {
    W = mondes.clientWidth; H = mondes.clientHeight;
    mondes.style.setProperty("--p", ((H * TAN) / 2 + 1).toFixed(1) + "px"); // débord du cadre penché
    for (const c of couches) c.pose = "";
  }
  function teinter(id) {
    racine.style.setProperty("--m", liste[id].couleur);
    document.body.style.setProperty("--sel", liste[id].couleur);
  }

  // ---------- Molette ----------
  const molette = creerMolette($("m-molette"), {
    surPrise() { fermerVolet(); if (mode === "direct") finirDirect(); intro = false; },
    surCran(i) { if (!intro) teinter(ids[i]); calme = 0; },
  });
  // La main passe de la scène à la molette au milieu d'une coupe : la coupe finit sa course toute seule.
  function finirDirect() { mode = "suite"; if (B != null) { t0 = inverser(q); } }
  let t0 = 0;
  const inverser = (y) => (y < 0.5 ? Math.cbrt(y / 4) : 1 - Math.cbrt(2 * (1 - y)) / 2);

  function pas(dt) {
    molette.pas(dt);
    if (intro && molette.repos) intro = false;
    if (mode === "direct") {
      let d = molette.p - base;
      while (Math.abs(d) >= 1) { base += Math.sign(d); d = molette.p - base; arriver(ids[molette.index(base)]); }
      const n = base + Math.sign(d);
      if (Math.abs(d) < 0.0005 || !molette.existe(n) || ids.length < 2) { B = null; q = 0; }
      else { B = ids[molette.index(n)]; sens = Math.sign(d); q = Math.abs(d); }
      sale = true;
      if (!tir && molette.repos) { mode = "suite"; arriver(ids[molette.index()]); }
    } else if (!intro) {
      if (B == null) {
        const vise = ids[molette.index()];
        if (vise !== A) {
          B = vise; t0 = 0;
          const n = liste.length, ecart = ids.indexOf(vise) - ids.indexOf(A);
          // Le monde arrive du côté où tourne la molette, par le plus court chemin.
          sens = Math.abs(ecart) > ids.length / 2 && n > 6 ? -Math.sign(ecart) || 1 : Math.sign(ecart) || 1;
        }
      }
      if (B != null) {
        t0 = Math.min(1, t0 + dt / DUREE);
        q = adoucir(t0); sale = true;
        if (t0 >= 1) arriver(B);
      }
    }
    // Arrêt : on lance l'aperçu.
    if (B == null && !tir && molette.repos && A != null) {
      calme += dt;
      if (calme > ATTENTE && vivant !== A) { allumer(A); $("m-annonce").textContent = `${num(A)}, ${liste[A].titre}. ${liste[A].resume}${liste[A].mieuxSurPC ? " Meilleur sur ordinateur." : ""}`; }
    } else calme = 0;
    // Un aperçu garde sa vitesse même à 30 images par seconde, sauf si son calcul est trop lourd pour être doublé :
    // mieux vaut alors un aperçu un peu lent qu'un accueil qui rame.
    enPause = B != null || !!tir?.prise || !molette.repos || !$("m-volet").hidden;
    if (enPause !== etaitEnPause) { etaitEnPause = enPause; vif.classList.toggle("pause", enPause); images = 0; temps = 0; }
    if (apercu && !enPause && !document.hidden && (!avance || cout < 4)) { const t = performance.now(); avance = true; apercu.pas(dt); cout = performance.now() - t; }
  }
  let enPause = false, etaitEnPause = false, avance = false, cout = 0;
  function dessiner() {
    if (sale) { sale = false; dessinerCoupe(); }
    if (apercu && avance) { apercu.dessiner(); surveiller(); }
    avance = false;
    molette.dessiner();
  }

  // ---------- Geste sur la scène : la coupe suit le doigt ----------
  let tir = null;
  mondes.addEventListener("pointerdown", (ev) => {
    if (tir || (ev.pointerType === "mouse" && ev.button)) return;
    if (!$("m-volet").hidden) { fermerVolet(); return; }
    tir = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, prise: false, hist: [] };
  });
  mondes.addEventListener("pointermove", (ev) => {
    if (!tir || ev.pointerId !== tir.id) return;
    if (!tir.prise) {
      const dx = Math.abs(ev.clientX - tir.x0), dy = Math.abs(ev.clientY - tir.y0);
      if (dx < 8 || dx < dy) return;
      intro = false;
      // Reprise en plein mouvement : on repart de là où en est la coupe.
      if (mode !== "direct") {
        base = Math.round(molette.p);
        arriver(ids[molette.index(base)]);
        mode = "direct";
      }
      tir.prise = true; tir.x0 = ev.clientX; tir.p0 = molette.p; tir.b0 = molette.but;
      try { mondes.setPointerCapture(ev.pointerId); } catch {}
    }
    const r = tir.p0 - (ev.clientX - tir.x0) / (W * 0.82), t = performance.now();
    molette.poser(Math.max(tir.b0 - 1, Math.min(tir.b0 + 1, r)));
    tir.hist.push([t, r]);
    while (tir.hist.length > 2 && t - tir.hist[0][0] > 90) tir.hist.shift();
  });
  function lacher(ev, annule) {
    if (!tir || ev.pointerId !== tir.id) return;
    const g = tir; tir = null;
    if (!g.prise) return;
    const h = g.hist, fin = h[h.length - 1];
    let elan = 0;
    if (!annule && h.length > 1 && performance.now() - fin[0] < 60 && fin[0] > h[0][0]) elan = (fin[1] - h[0][1]) / ((fin[0] - h[0][0]) / 1000);
    elan = Math.max(-6, Math.min(6, elan));
    molette.viser(Math.max(g.b0 - 1, Math.min(g.b0 + 1, Math.round(molette.p + elan * 0.22))), elan);
  }
  mondes.addEventListener("pointerup", (ev) => lacher(ev, false));
  mondes.addEventListener("pointercancel", (ev) => lacher(ev, true));
  mondes.addEventListener("wheel", (ev) => { if (mode !== "direct") molette.roue(ev); }, { passive: false });

  // ---------- Volet : détails ou filtres ----------
  const volet = $("m-volet"), bDetails = $("m-details"), bFiltre = $("m-filtre");
  let contenuVolet = null;
  function fermerVolet() {
    volet.hidden = true; contenuVolet = null;
    bDetails.setAttribute("aria-expanded", "false"); bFiltre.setAttribute("aria-expanded", "false");
  }
  function ouvrirVolet(quoi, bouton, remplir) {
    if (contenuVolet === quoi) { fermerVolet(); return; }
    fermerVolet();
    contenuVolet = quoi; volet.innerHTML = ""; volet.className = "volet " + quoi;
    remplir(volet); volet.hidden = false;
    bouton.setAttribute("aria-expanded", "true");
  }
  const vise = () => ids[molette.index()];
  bDetails.addEventListener("click", () => ouvrirVolet("details", bDetails, (v) => remplirDetails(v, vise())));
  bFiltre.addEventListener("click", () => ouvrirVolet("filtres", bFiltre, (v) => {
    for (const f of filtres) {
      const b = document.createElement("button");
      b.type = "button"; b.setAttribute("aria-pressed", String(f.cle === filtre)); b.disabled = !f.nb;
      b.innerHTML = `${svgIcone(f.icone, 24)}<span></span><small>${String(f.nb).padStart(2, "0")}</small>`;
      b.querySelector("span").textContent = f.nom;
      b.addEventListener("click", () => { filtrer(f.cle); fermerVolet(); bFiltre.focus({ preventScroll: true }); });
      v.append(b);
    }
  }));
  racine.addEventListener("keydown", (ev) => { if (ev.key === "Escape") fermerVolet(); });
  $("m-lancer").addEventListener("click", () => ouvrir(vise()));

  // ---------- Listes ----------
  function charger(cle, id, depuis) {
    filtre = cle; ids = idsPour(cle);
    if (!ids.length) { filtre = "tout"; ids = idsPour("tout"); }
    const f = filtres.find((x) => x.cle === filtre);
    bFiltre.innerHTML = svgIcone(f.icone, 24);
    bFiltre.setAttribute("aria-label", `Filtrer par type : ${f.nom}`);
    const i = Math.max(0, ids.indexOf(id));
    molette.remplir(ids.map((k) => ({ num: num(k), titre: liste[k].titre, couleur: liste[k].couleur })), i, depuis);
    teinter(ids[i]);
    return ids[i];
  }
  function filtrer(cle) {
    if (cle === filtre) return;
    if (B != null) arriver(B);
    mode = "suite"; tir = null;
    charger(cle, A, 0);
    try { localStorage.setItem("accueil-filtre", filtre); } catch {}
  }

  new ResizeObserver(() => {
    if (W === mondes.clientWidth && H === mondes.clientHeight) return;
    mesurer(); if (W) { taille(); sale = true; }
  }).observe(mondes);

  return {
    pas, dessiner,
    get filtre() { return filtre; },
    get courant() { return vise(); },
    // Montre une expérience ; la molette arrive en roulant, pour dire qu'elle se tourne.
    montrer(id, cle) {
      mesurer();
      tir = null; mode = "suite";
      const k = charger(cle, id, 2.6);
      intro = !molette.repos;
      arriver(k); dessinerCoupe();
    },
    cacher() { eteindre(); fermerVolet(); },
  };
}
