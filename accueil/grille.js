// Grille de cartes inclinée à trois colonnes, qui défile en boucle sur un seul axe oblique.
//
// Modèle : chaque emplacement de la grille porte un indice entier n (de moins l'infini à plus
// l'infini). L'emplacement n affiche l'entrée n mod N, se trouve dans la colonne n mod 3 et
// avance d'un tiers de pas le long de l'axe à chaque indice. Une seule valeur, s (en pixels le
// long de l'axe), déplace tout le motif : X et Y bougent ensemble. Comme le motif est défini
// pour tous les n, la boucle n'a ni début ni fin et rien n'a besoin d'être « remis à zéro ».
//
// Accessibilité : une seule tuile focalisable par entrée (les autres occurrences sont des copies
// décoratives cachées aux lecteurs d'écran), focus itinérant (un seul arrêt de tabulation pour
// toute la grille), flèches haut et bas pour passer d'une entrée à la suivante.
//
// Entrées : { id, dispo, label, html }. Les rappels (ouvrir, choisir, survol, repos) reçoivent l'id.
// remplacer() change la liste (filtres) : les cartes qui restent glissent de leur ancienne place
// à la nouvelle, les sortantes s'effacent, les entrantes arrivent en cascade. Ces animations
// avancent dans pas(dt), donc au pas fixe de la boucle de l'accueil.

const mod = (a, n) => ((a % n) + n) % n;

export function creerGrille({ zone, piste, entrees: depart, jonction, ouvrir: surOuvrir, choisir: surChoisir, survol: surSurvol, repos: surRepos }) {
  let entrees = [], N = 0, P = 0, tuiles = [];
  // Les rappels extérieurs parlent en id d'entrée, la grille en indice dans la liste courante.
  const id = (k) => (k == null ? null : entrees[k]?.id ?? null);
  const ouvrir = (k) => surOuvrir(id(k));
  const choisir = (k) => surChoisir(id(k));
  const survol = (k, el) => surSurvol(id(k), el);
  const repos = (k) => surRepos(id(k));
  const contenu = (k) => (k == null ? jonction : entrees[k].html);
  // Un tour de grille occupe des rangées complètes : la carte 01 commence toujours dans la colonne
  // de gauche. S'il manque des cartes pour finir la dernière rangée, l'emplacement restant est
  // une case décorative (ni focalisable, ni annoncée), qui marque la jonction du tour.
  const entree = (n) => { const j = mod(n, P); return j < N ? j : null; };
  const reduit = window.matchMedia("(prefers-reduced-motion: reduce)");
  const g = { l: 1, h: 1, ex: 0, ey: 0, X: 0, len: 1, ux: 0, uy: 1, zw: 0, zh: 0, cx: 0, cy: 0 };
  let s = 0;            // position le long de l'axe, en pixels
  let v = 0;            // vitesse d'inertie, en pixels par seconde
  let cible = null;     // position visée (molette lissée, clavier)
  let focusN = null;    // occurrence qui porte le focus clavier
  let focusK = null;
  let choisi = null;     // id de l'entrée choisie
  let sale = true;
  const animes = new Map(); // élément -> animation de filtrage en cours

  // ---------- Tuiles focalisables : une par entrée ----------
  function monter(liste) {
  entrees = liste; N = liste.length; P = Math.ceil(N / 3) * 3;
  tuiles = entrees.map((e, k) => {
    const t = document.createElement("div");
    t.className = "tuile" + (e.dispo ? "" : " verrou");
    t.dataset.k = k;
    t.dataset.cle = String(e.id);
    t.setAttribute("role", "option");
    t.setAttribute("aria-label", e.label);
    t.setAttribute("aria-selected", "false");
    if (!e.dispo) t.setAttribute("aria-disabled", "true");
    t.tabIndex = -1;
    t.innerHTML = contenu(k);
    piste.append(t);
    return t;
  });
  if (tuiles.length) tuiles[0].tabIndex = 0;
  }
  monter(depart);

  // ---------- Copies décoratives des autres occurrences ----------
  const copies = new Map();  // n -> élément
  const reserve = [];
  function copie(n) {
    let c = copies.get(n);
    const k = entree(n);
    if (!c) {
      c = reserve.pop() || Object.assign(document.createElement("div"), { className: "tuile copie" });
      c.setAttribute("aria-hidden", "true");
      piste.append(c);
      copies.set(n, c);
    }
    const cle = k == null ? "vide" : String(entrees[k].id);
    if (c.dataset.cle !== cle) {
      c.dataset.cle = cle;
      if (k == null) delete c.dataset.k; else c.dataset.k = k;
      c.classList.toggle("verrou", k != null && !entrees[k].dispo);
      c.classList.toggle("jonction", k == null);
      c.innerHTML = contenu(k);
    }
    return c;
  }

  // ---------- Géométrie lue sur la grille affichée ----------
  function mesurer() {
    const ancienLen = g.len;
    const cs = getComputedStyle(zone);
    const sonde = tuiles[0];
    if (!sonde) return;
    g.l = sonde.offsetWidth; g.h = sonde.offsetHeight;
    g.ex = parseFloat(cs.getPropertyValue("--ecart-x")) || 16;
    g.ey = parseFloat(cs.getPropertyValue("--ecart-y")) || 14;
    const pente = (parseFloat(cs.getPropertyValue("--pente")) || 16) * Math.PI / 180;
    // Pas d'une rangée : une hauteur de tuile plus l'écart, décalé vers la droite selon la pente des tuiles.
    const ry = g.h + g.ey, rx = ry * Math.tan(pente);
    g.len = Math.hypot(rx, ry); g.ux = rx / g.len; g.uy = ry / g.len;
    // Pas horizontal entre colonnes : la largeur d'une tuile plus l'écart.
    g.X = g.l + g.ex;
    g.zw = zone.clientWidth; g.zh = zone.clientHeight;
    g.cy = g.zh * 0.5;
    g.biais = g.zh * Math.tan(pente);
    zone.style.setProperty("--biais", g.biais.toFixed(1) + "px");
    // La colonne de gauche doit rester entière : on la cale contre le bord gauche penché de la zone
    // (parallèle aux tuiles, donc la marge est la même de haut en bas).
    const penche = getComputedStyle(piste).clipPath !== "none";
    const marge = parseFloat(cs.getPropertyValue("--marge-g")) || 20;
    const bordG = penche ? g.biais * (g.cy - g.h / 2) / g.zh : 0;
    g.cx = bordG + marge + (g.h / 2) * Math.tan(pente) + g.l / 2 + g.X;
    s = s * g.len / ancienLen; // garde la même tuile au centre quand la taille change
    if (cible != null) cible = cible * g.len / ancienLen;
    sale = true;
  }

  const indiceCentre = () => 3 * s / g.len;
  const axe = (n) => (n / 3) * g.len - s;
  function position(n) {
    const a = axe(n);
    return { x: g.cx + a * g.ux + (mod(n, 3) - 1) * g.X - g.l / 2, y: g.cy + a * g.uy - g.h / 2 };
  }
  // Occurrence de l'entrée k la plus proche du centre.
  const procheCentre = (k) => k + P * Math.round((indiceCentre() - k) / P);

  // ---------- Rendu ----------
  function dessiner() {
    if (!sale || !N) return;
    sale = false;
    if (N === 1) { place(tuiles[0], 0); return; }
    const A = (g.zh / 2 + g.h + 40) / g.uy;
    const n0 = Math.floor(3 * (s - A) / g.len), n1 = Math.ceil(3 * (s + A) / g.len);
    // Chaque entrée a son unique tuile focalisable, posée sur l'occurrence qui porte le focus
    // ou, à défaut, sur celle qui est la plus proche du centre.
    const proprio = new Map();
    for (let k = 0; k < N; k++) {
      const n = k === focusK && focusN != null ? focusN : procheCentre(k);
      proprio.set(n, k);
      place(tuiles[k], n);
    }
    const vues = new Set();
    for (let n = n0; n <= n1; n++) {
      if (proprio.has(n)) continue;
      place(copie(n), n);
      vues.add(n);
    }
    for (const [n, c] of copies) {
      if (!vues.has(n)) { copies.delete(n); finirAnim(c); c.remove(); reserve.push(c); }
    }
  }
  function place(el, n) {
    const p = N === 1 ? { x: g.cx - g.l / 2, y: g.cy - g.h / 2 } : position(n);
    el.style.transform = `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0)`;
    el._x = p.x; el._y = p.y;
    const k = entree(n);
    el.classList.toggle("choisie", k != null && entrees[k].id === choisi);
  }

  // ---------- Mouvement ----------
  function arreter() { v = 0; cible = null; }
  function deplacer(ds) { s += ds; sale = true; survol(null); }
  let attenteRepos = 0;
  function signalerRepos(delai) {
    clearTimeout(attenteRepos);
    attenteRepos = setTimeout(() => {
      if (v || cible != null || tir) return;
      // Entrée disponible la plus proche du centre de la zone.
      let meilleur = null, d = Infinity;
      const nc = indiceCentre();
      for (let n = Math.floor(nc) - 3; n <= Math.ceil(nc) + 3; n++) {
        const k = entree(n);
        if (k == null || !entrees[k].dispo) continue;
        const p = position(n), dd = Math.hypot(p.x + g.l / 2 - g.cx, p.y + g.h / 2 - g.cy);
        if (dd < d) { d = dd; meilleur = k; }
      }
      if (meilleur != null) repos(meilleur);
    }, delai);
  }

  function pas(dt) {
    if (animes.size) avancerAnims(dt);
    if (cible != null) {
      const d = cible - s;
      if (Math.abs(d) < 0.5) { s = cible; cible = null; signalerRepos(60); } else s += d * 0.14;
      sale = true;
    } else if (v) {
      s += v * dt; v *= 0.94; sale = true;
      if (Math.abs(v) < 12) { v = 0; signalerRepos(60); }
    }
  }

  // ---------- Molette et pavé tactile ----------
  zone.addEventListener("wheel", (ev) => {
    if (N < 2) return;
    // Seule l'intention verticale compte : un geste en diagonale n'est pas compté deux fois.
    const unite = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? g.zh : 1;
    const dy = ev.deltaY * unite;
    if (!dy) return;
    ev.preventDefault();
    // La grille monte verticalement d'autant que la molette, mais glisse jusqu'à sa cible
    // au lieu d'y sauter. Un cran dans l'autre sens repart aussitôt dans l'autre sens.
    v = 0;
    survol(null);
    if (reduit.matches) { deplacer(dy / g.uy); signalerRepos(180); return; }
    const base = cible ?? s;
    const d = dy / g.uy;
    cible = (Math.sign(d) !== Math.sign(base - s) && base !== s ? s : base) + d;
    sale = true;
  }, { passive: false });

  // ---------- Glisser au doigt ou à la souris ----------
  let tir = null, finGlisse = 0, parPointeur = false;
  zone.addEventListener("pointerdown", (ev) => {
    parPointeur = true;
    if (N < 2 || (ev.pointerType === "mouse" && ev.button !== 0)) return;
    arreter(); // un geste reprend la main tout de suite, même pendant l'inertie
    tir = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, x: ev.clientX, y: ev.clientY, glisse: false, hist: [] };
  });
  zone.addEventListener("pointermove", (ev) => {
    if (!tir || ev.pointerId !== tir.id) return;
    if (!tir.glisse && Math.hypot(ev.clientX - tir.x0, ev.clientY - tir.y0) > 8) {
      tir.glisse = true;
      zone.setPointerCapture(ev.pointerId);
      zone.classList.add("glisse");
    }
    if (tir.glisse) {
      const dx = ev.clientX - tir.x, dy = ev.clientY - tir.y;
      // Seule la composante le long de l'axe déplace la grille : elle suit le doigt sur sa diagonale.
      deplacer(-(dx * g.ux + dy * g.uy));
      const t = performance.now();
      tir.hist.push([t, s]);
      while (tir.hist.length > 2 && t - tir.hist[0][0] > 90) tir.hist.shift();
    }
    tir.x = ev.clientX; tir.y = ev.clientY;
  });
  function lacher(ev, annule) {
    if (!tir || ev.pointerId !== tir.id) return;
    if (tir.glisse) {
      finGlisse = performance.now();
      zone.classList.remove("glisse");
      const h = tir.hist, t = performance.now();
      if (!annule && !reduit.matches && h.length > 1 && t - h[h.length - 1][0] < 60) {
        const dt = (h[h.length - 1][0] - h[0][0]) / 1000;
        if (dt > 0) v = Math.max(-4000, Math.min(4000, (h[h.length - 1][1] - h[0][1]) / dt));
      }
      tir = null;
      if (!v) signalerRepos(60);
    } else tir = null;
  }
  zone.addEventListener("pointerup", (ev) => lacher(ev, false));
  zone.addEventListener("pointercancel", (ev) => lacher(ev, true));

  // Un glisser ne doit jamais ouvrir un projet au relâchement.
  zone.addEventListener("click", (ev) => {
    const t = ev.target.closest(".tuile[data-k]");
    if (!t || performance.now() - finGlisse < 80) return;
    const k = +t.dataset.k;
    if (entrees[k].dispo) ouvrir(k);
  });

  // ---------- Survol (fiche et aperçu) ----------
  let survolee = null;
  zone.addEventListener("pointerover", (ev) => {
    if (ev.pointerType !== "mouse" || tir?.glisse) return;
    const t = ev.target.closest(".tuile");
    if (t && t !== survolee) { survolee = t; if (t.dataset.k == null) survol(null); else survol(+t.dataset.k, t); }
  });
  zone.addEventListener("pointerleave", () => { survolee = null; survol(null); });

  // ---------- Clavier ----------
  function visible(n) {
    const p = position(n), m = 12;
    const b = parseFloat(zone.style.getPropertyValue("--biais")) || 0;
    const gauche = b * (p.y + g.h) / g.zh; // bord gauche penché de la zone
    return p.y > m && p.y + g.h < g.zh - m && p.x > gauche + m && p.x + g.l + g.h * g.ux / g.uy < g.zw - m;
  }
  function rendreVisible(n) {
    if (visible(n)) return;
    const but = (n / 3) * g.len;
    if (reduit.matches) { s = but; cible = null; } else { v = 0; cible = but; }
    sale = true;
  }
  function focaliser(n) {
    focusN = n; focusK = entree(n);
    tuiles.forEach((t, k) => (t.tabIndex = k === focusK ? 0 : -1));
    rendreVisible(n);
    sale = true; dessiner();
    tuiles[focusK].focus({ preventScroll: true });
    if (entrees[focusK].dispo) choisir(focusK);
  }
  zone.addEventListener("keydown", (ev) => {
    const t = ev.target.closest(".tuile");
    if (!t || !N) return;
    const k = +t.dataset.k;
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      if (N < 2) return;
      const d = ev.key === "ArrowDown" ? 1 : -1;
      let n = (focusN != null && entree(focusN) === k ? focusN : procheCentre(k)) + d;
      while (entree(n) == null) n += d; // la case de jonction n'est pas une étape
      focaliser(n);
    } else if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      if (entrees[k].dispo) ouvrir(k);
    }
  });
  zone.addEventListener("focusin", (ev) => {
    const t = ev.target.closest(".tuile");
    if (!t) return;
    const k = +t.dataset.k;
    if (focusN == null || entree(focusN) !== k) { focusN = procheCentre(k); focusK = k; }
    tuiles.forEach((u, j) => (u.tabIndex = j === k ? 0 : -1));
    if (!parPointeur) { rendreVisible(focusN); survol(k, t); }
    parPointeur = false;
  });
  zone.addEventListener("focusout", (ev) => {
    if (!zone.contains(ev.relatedTarget)) { focusN = null; focusK = null; survol(null); }
  });
  window.addEventListener("keydown", () => { parPointeur = false; }, true);

  // ---------- Filtrage animé ----------
  // Position affichée d'un élément, animation en cours comprise.
  function ecran(el) {
    const a = animes.get(el);
    return { x: (el._x ?? 0) + (a ? a.ox : 0), y: (el._y ?? 0) + (a ? a.oy : 0) };
  }
  const dansZone = (p) => p.y > -g.h && p.y < g.zh && p.x > -g.l * 1.5 && p.x < g.zw;
  function finirAnim(el) {
    if (!animes.delete(el)) return;
    el.style.translate = el.style.scale = el.style.opacity = "";
  }
  const sortie = (t) => 1 - (1 - t) ** 3;
  // Léger dépassement à l'arrivée, comme un ressort bien amorti.
  const ressort = (t) => { const c = 1.25; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
  function avancerAnims(dt) {
    for (const [el, a] of animes) {
      a.t += dt;
      const p = Math.max(0, Math.min(1, a.t / a.dur));
      let ox = 0, oy = 0, sc = 1, op = 1;
      if (a.type === "glisse") {
        const e = ressort(p); ox = a.dx * (1 - e); oy = a.dy * (1 - e);
      } else if (a.type === "entre") {
        const e = ressort(p); ox = a.dx * (1 - e); oy = a.dy * (1 - e);
        sc = 0.72 + 0.28 * e; op = Math.min(1, p * 2.2);
      } else { // sort
        const e = p * p; ox = -a.dx * e; oy = -a.dy * e; sc = 1 - 0.22 * e; op = 1 - sortie(p);
      }
      a.ox = ox; a.oy = oy;
      el.style.translate = `${ox.toFixed(2)}px ${oy.toFixed(2)}px`;
      el.style.scale = sc.toFixed(4);
      el.style.opacity = op.toFixed(3);
      if (p >= 1) {
        if (a.type === "sort") { animes.delete(el); el.remove(); }
        else finirAnim(el);
      }
    }
  }

  function remplacer(liste, { anime = true } = {}) {
    // 1. Ce qui est à l'écran avant le changement.
    const avant = [];
    for (const el of [...tuiles, ...copies.values()]) {
      const p = ecran(el), cle = el.dataset.cle;
      // La case de jonction n'a pas d'équivalent : elle s'efface comme une carte qui sort.
      if (dansZone(p)) avant.push({ el, cle, x: p.x, y: p.y, pris: false });
      else { finirAnim(el); el.remove(); }
    }
    // Cartes encore en train de sortir d'un filtrage précédent : retirées tout de suite.
    for (const el of [...animes.keys()]) if (!avant.some((o) => o.el === el)) { animes.delete(el); el.remove(); }
    const anciens = avant;
    copies.clear(); reserve.length = 0;
    survol(null);
    tir = null; zone.classList.remove("glisse");
    focusN = null; focusK = null;

    // 2. Nouvelle liste, posée depuis le début (carte la plus ancienne en haut à gauche).
    monter(liste);
    const k = entrees.findIndex((e) => e.id === choisi);
    tuiles.forEach((t, j) => t.setAttribute("aria-selected", String(j === k)));
    mesurer();
    api.debut();
    sale = true; dessiner();

    if (!anime || reduit.matches) {
      for (const o of anciens) { finirAnim(o.el); o.el.remove(); }
      return;
    }

    // 3. Appariement : chaque carte qui reste part de la place de son ancienne occurrence la plus proche.
    const apres = [...tuiles, ...copies.values()]
      .map((el) => ({ el, cle: el.dataset.cle, ...ecran(el) }))
      .filter((o) => dansZone(o))
      .sort((a, b) => a.y - b.y || a.x - b.x);
    const entrants = [];
    let rangG = 0;
    for (const o of apres) {
      let best = null, d = Infinity;
      for (const a of anciens) {
        if (a.pris || a.cle !== o.cle) continue;
        const dd = Math.hypot(a.x - o.x, a.y - o.y);
        if (dd < d) { d = dd; best = a; }
      }
      finirAnim(o.el);
      if (best) {
        best.pris = true;
        animes.set(o.el, { type: "glisse", dx: best.x - o.x, dy: best.y - o.y, t: -0.04 - 0.012 * rangG++, dur: 0.62, ox: best.x - o.x, oy: best.y - o.y });
      } else entrants.push(o);
    }
    // Les anciennes cartes appariées laissent la place à leur remplaçante ; les autres s'effacent.
    const sortants = anciens.filter((a) => !a.pris).sort((a, b) => a.y - b.y || a.x - b.x);
    const pasS = Math.min(0.018, 0.16 / Math.max(1, sortants.length));
    sortants.forEach((a, r) => {
      const el = a.el;
      el.classList.add("sortante");
      el.removeAttribute("role"); el.setAttribute("aria-hidden", "true"); el.tabIndex = -1;
      finirAnim(el);
      animes.set(el, { type: "sort", dx: 24 * g.ux, dy: 24 * g.uy, t: -r * pasS, dur: 0.26, ox: 0, oy: 0 });
    });
    for (const a of anciens) if (a.pris) { finirAnim(a.el); a.el.remove(); }
    // Les nouvelles arrivent en cascade, en remontant le long de l'axe de la grille.
    const pasE = Math.min(0.035, 0.36 / Math.max(1, entrants.length));
    const recul = 46;
    entrants.forEach((o, r) => {
      animes.set(o.el, { type: "entre", dx: recul * g.ux, dy: recul * g.uy, t: -(sortants.length ? 0.14 : 0.02) - r * pasE, dur: 0.5, ox: recul * g.ux, oy: recul * g.uy });
    });
    // Pose immédiate de l'état de départ, pour qu'aucune carte n'apparaisse un instant à sa place finale.
    avancerAnims(0);
  }

  new ResizeObserver(() => mesurer()).observe(zone);
  mesurer();

  const api = {
    pas, dessiner,
    // Position mémorisée en « indice au centre » : indépendante de la taille de l'écran.
    position: () => indiceCentre(),
    centrer(n) { s = (n / 3) * g.len; arreter(); sale = true; },
    // Position de départ : la carte 01 (colonne de gauche) en haut de la zone, entière.
    debut() {
      const m = parseFloat(getComputedStyle(zone).getPropertyValue("--marge-h")) || 24;
      s = (g.cy - g.h / 2 - m) / g.uy; arreter(); sale = true;
    },
    marquer(i) {
      choisi = i;
      const k = entrees.findIndex((e) => e.id === i);
      tuiles.forEach((t, j) => t.setAttribute("aria-selected", String(j === k)));
      if (focusK == null && k >= 0) tuiles.forEach((t, j) => (t.tabIndex = j === k ? 0 : -1));
      sale = true;
    },
    contient: (i) => entrees.some((e) => e.id === i),
    remplacer,
    focaliserEntree(i) {
      const k = entrees.findIndex((e) => e.id === i);
      if (k < 0) return;
      focusN = procheCentre(k); focusK = k;
      tuiles.forEach((t, j) => (t.tabIndex = j === k ? 0 : -1));
      sale = true; dessiner();
      tuiles[k].focus({ preventScroll: true });
    },
    relacher() { tir = null; zone.classList.remove("glisse"); arreter(); },
  };
  return api;
}
