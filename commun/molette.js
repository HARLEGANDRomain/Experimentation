// Molette : une bande d'onglets penchés que l'on fait tourner du pouce.
// Une seule valeur, p, dit où l'on est (3 = quatrième élément au centre, 3.5 = entre deux).
// L'onglet du centre s'élargit, chaque passage est un cran, l'élan finit toujours sur un onglet.
// À partir de 7 éléments la bande boucle ; en dessous elle a deux bouts, pour ne pas se répéter à l'écran.
// Avance au pas fixe : appeler pas(1/60) puis dessiner().

const mod = (a, n) => ((a % n) + n) % n;
const RAIDEUR = 190;

export function creerMolette(el, { surCran = () => {}, surPrise = () => {} } = {}) {
  let items = [], N = 0, boucle = false;
  let p = 0, v = 0, cible = null, dernierCran = 0, sale = true;
  let L = 0, etroit = 40, extra = 44;
  const ecart = 5;
  const reduit = window.matchMedia("(prefers-reduced-motion: reduce)");
  const crans = new Map(), reserve = [];

  el.classList.add("molette");
  el.tabIndex = 0;
  el.setAttribute("role", "slider");
  el.setAttribute("aria-orientation", "horizontal");

  const index = (n = Math.round(p)) => (boucle ? mod(n, N) : Math.max(0, Math.min(N - 1, n)));
  const existe = (n) => N > 0 && (boucle || (n >= 0 && n < N));
  // Aux deux bouts d'une petite liste, la bande résiste comme un élastique.
  function borner(r) {
    if (boucle) return r;
    if (r < 0) return r * 0.25;
    return r > N - 1 ? N - 1 + (r - N + 1) * 0.25 : r;
  }
  // Le cran : la bande colle un peu à chaque onglet pendant qu'on la tire.
  const cranter = (r) => r - (0.6 * Math.sin(2 * Math.PI * r)) / (2 * Math.PI);

  function annoncer() {
    if (!N) return;
    const i = index();
    el.setAttribute("aria-valuemin", "1");
    el.setAttribute("aria-valuemax", String(N));
    el.setAttribute("aria-valuenow", String(i + 1));
    el.setAttribute("aria-valuetext", `${items[i].num}, ${items[i].titre}`);
  }
  function suivreCrans(vibre) {
    const n = Math.round(p);
    if (n === dernierCran) return;
    dernierCran = n;
    // Petit coup sous le doigt, sur les téléphones qui l'autorisent (Android).
    if (vibre && navigator.userActivation?.hasBeenActive) { try { navigator.vibrate?.(7); } catch {} }
    annoncer();
    surCran(index(n));
  }

  function mesurer() {
    L = el.clientWidth;
    etroit = Math.max(36, Math.min(50, L / 8.6)); extra = etroit * 1.15;
    sale = true;
  }
  new ResizeObserver(mesurer).observe(el);
  const centreDe = (d) => d * (etroit + ecart) + Math.sign(d) * (extra / 2) * Math.min(1, Math.abs(d));

  function dessiner() {
    if (!sale || !N || !L) return;
    sale = false;
    const c = Math.round(p), R = Math.ceil(L / 2 / (etroit + ecart)) + 1, vus = new Set();
    for (let n = c - R; n <= c + R; n++) {
      if (!existe(n)) continue;
      vus.add(n);
      let t = crans.get(n);
      const it = items[index(n)];
      if (!t) {
        t = reserve.pop();
        if (!t) { t = document.createElement("span"); t.className = "cran"; t.setAttribute("aria-hidden", "true"); t.innerHTML = "<i></i><i class=\"teinte\"></i><b></b><b class=\"encre\"></b>"; t._p = [...t.children]; }
        crans.set(n, t); el.append(t);
      }
      if (t._it !== it) { t._it = it; t.style.setProperty("--c", it.couleur); t._p[2].textContent = t._p[3].textContent = it.num; }
      t.style.width = etroit.toFixed(1) + "px";
      const d = n - p, a = Math.abs(d), f = Math.max(0, 1 - a), w = etroit + extra * f;
      t.style.transform = `translate3d(${(L / 2 + centreDe(d) - etroit / 2).toFixed(1)}px, 0, 0)`;
      // Rien que des transformations et des opacités, et seulement quand elles changent.
      // La teinte bascule vite au passage du centre, pour que le numéro reste toujours lisible.
      const g = Math.max(0, Math.min(1, (f - 0.42) / 0.16)).toFixed(2), forme = (w / etroit).toFixed(3), cle = forme + g;
      if (t._cle !== cle) {
        t._cle = cle;
        const [fond, teinte, clair, encre] = t._p;
        fond.style.transform = teinte.style.transform = `skewX(-16deg) scale(${forme}, ${(0.735 + 0.265 * f).toFixed(3)})`;
        clair.style.transform = encre.style.transform = `scale(${((1 + 0.75 * f) / 1.75).toFixed(3)})`;
        teinte.style.opacity = encre.style.opacity = g; clair.style.opacity = 1 - g;
      }
      const o = Math.max(0.3, 1 - Math.max(0, a - 1) * 0.16).toFixed(2);
      if (t._o !== o) t.style.opacity = t._o = o;
    }
    for (const [n, t] of crans) if (!vus.has(n)) { crans.delete(n); t.remove(); reserve.push(t); }
  }

  function pas(dt) {
    if (cible == null) return;
    v += (RAIDEUR * (cible - p) - 2 * Math.sqrt(RAIDEUR) * v) * dt;
    p += v * dt;
    if (Math.abs(cible - p) < 0.002 && Math.abs(v) < 0.02) { p = cible; v = 0; cible = null; }
    suivreCrans(true);
    sale = true;
  }

  function viser(n, vitesse) {
    if (!boucle) n = Math.max(0, Math.min(N - 1, n));
    if (vitesse != null) v = vitesse;
    cible = n; sale = true;
    if (reduit.matches) { p = n; v = 0; cible = null; suivreCrans(false); }
  }

  // ---------- Pouce ----------
  let tir = null;
  el.addEventListener("pointerdown", (ev) => {
    if (tir || !N || (ev.pointerType === "mouse" && ev.button)) return;
    tir = { id: ev.pointerId, x0: ev.clientX, r0: p, bouge: false, hist: [], enRoute: cible != null };
    cible = null; v = 0;
    try { el.setPointerCapture(ev.pointerId); } catch {}
    surPrise();
  });
  el.addEventListener("pointermove", (ev) => {
    if (!tir || ev.pointerId !== tir.id) return;
    const dx = ev.clientX - tir.x0;
    if (!tir.bouge) {
      if (Math.abs(dx) < 6) return;
      tir.bouge = true; tir.x0 = ev.clientX; return;
    }
    const r = tir.r0 - dx / (etroit + ecart);
    p = borner(cranter(r));
    const t = performance.now();
    tir.hist.push([t, r]);
    while (tir.hist.length > 2 && t - tir.hist[0][0] > 90) tir.hist.shift();
    suivreCrans(true); sale = true;
  });
  function lacher(ev, annule) {
    if (!tir || ev.pointerId !== tir.id) return;
    const g = tir; tir = null;
    if (!g.bouge) {
      // Un appui sur un onglet l'amène au centre ; un appui pendant l'élan arrête la bande.
      let n = Math.round(p);
      if (!annule && !g.enRoute) {
        const x = ev.clientX - el.getBoundingClientRect().left - L / 2;
        let mieux = Infinity;
        for (const m of crans.keys()) { const d = Math.abs(centreDe(m - p) - x); if (d < mieux) { mieux = d; n = m; } }
      }
      viser(n); return;
    }
    let elan = 0;
    const h = g.hist, fin = h[h.length - 1];
    if (!annule && h.length > 1 && performance.now() - fin[0] < 60 && fin[0] > h[0][0]) elan = (fin[1] - h[0][1]) / ((fin[0] - h[0][0]) / 1000);
    elan = Math.max(-26, Math.min(26, elan));
    viser(Math.round(p + elan * 0.24), elan);
  }
  el.addEventListener("pointerup", (ev) => lacher(ev, false));
  el.addEventListener("pointercancel", (ev) => lacher(ev, true));

  let cumul = 0;
  function roue(ev) {
    ev.preventDefault();
    cumul += (Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY) * (ev.deltaMode === 1 ? 16 : 1);
    if (Math.abs(cumul) < 45) return;
    surPrise(); api.avancer(Math.sign(cumul)); cumul = 0;
  }
  el.addEventListener("wheel", roue, { passive: false });
  el.addEventListener("keydown", (ev) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!d) return;
    ev.preventDefault(); surPrise(); api.avancer(d);
  });

  const api = {
    pas, dessiner, index, existe, roue, viser,
    get p() { return p; },
    // Là où la bande va s'arrêter : un nouveau geste repart de là, même si elle n'y est pas encore.
    get but() { return Math.round(cible ?? p); },
    get tenue() { return !!tir; },
    get repos() { return !tir && cible == null; },
    get reduit() { return reduit.matches; },
    // Position imposée de l'extérieur (geste sur la scène).
    poser(r) { cible = null; v = 0; p = borner(r); suivreCrans(true); sale = true; },
    avancer(d) { viser(Math.round(cible ?? p) + d); },
    // Liste d'éléments { num, titre, couleur }, placée sur l'élément i. `depuis` : arrivée en roulant.
    remplir(liste, i = 0, depuis = 0) {
      items = liste; N = liste.length; boucle = N >= 7;
      for (const t of crans.values()) { t.remove(); reserve.push(t); }
      crans.clear();
      tir = null; v = 0; p = i; cible = null; dernierCran = i;
      if (depuis && !reduit.matches) { p = boucle ? i - depuis : Math.max(0, i - depuis); cible = i; dernierCran = Math.round(p); }
      annoncer(); sale = true;
    },
  };
  return api;
}
