// Écran de chargement commun aux expériences longues à démarrer.
// Script classique (pas un module), placé juste après <body> : il s'affiche avant le téléchargement des modules.
// Dans main.js : await chargement.etape("Texte", 0.4) avant chaque calcul long, puis chargement.fini().
(() => {
  const el = document.createElement("div");
  el.className = "chargement plein inconnu";
  el.innerHTML = `<div class="chargement-corps"><div class="chargement-tete"><span>Chargement</span><output></output></div><div class="chargement-barre"><i></i></div><p role="status"></p></div>`;
  document.body.prepend(el);
  const titre = el.querySelector("span"), pct = el.querySelector("output"), barre = el.querySelector("i"), texte = el.querySelector("p");
  let actif = true, bloque = false, dit = "", long = 0, cache = 0;

  // Laisse le navigateur afficher l'écran avant un calcul qui bloque la page (le délai sert aux onglets cachés)
  const peindre = () => new Promise((ok) => { requestAnimationFrame(() => setTimeout(ok)); setTimeout(ok, 120); });

  // part : avancement de 0 à 1, ou rien si on ne sait pas
  function etape(t, part) {
    if (!actif || bloque) return Promise.resolve();
    el.classList.remove("arret"); titre.textContent = "Chargement";
    if (t !== dit) {
      dit = texte.textContent = t; clearTimeout(long);
      long = setTimeout(() => { texte.textContent = `${t.replace(/\.$/, "")}. C'est plus long que d'habitude, ça continue.`; }, 10000);
    }
    const connu = part !== undefined; el.classList.toggle("inconnu", !connu);
    pct.textContent = connu ? `${Math.round(part * 100)} %` : ""; barre.style.transform = connu ? `scaleX(${part})` : "";
    return peindre();
  }
  function ouvrir(t) {
    if (bloque) return Promise.resolve();
    clearTimeout(cache); actif = true; dit = "";
    if (el.hidden) { el.hidden = false; el.offsetWidth; }
    el.classList.add("plein"); return etape(t);
  }
  function fini() {
    if (!actif || bloque) return;
    actif = false; clearTimeout(long);
    // Deux images de plus : la scène est dessinée avant que l'écran s'efface
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (actif) return;
      el.classList.remove("plein"); cache = setTimeout(() => (el.hidden = true), 1000);
    }));
  }
  // Démarrage impossible : la barre laisse place à la raison.
  // Si l'erreur vient peut-être d'ailleurs (extension du navigateur), la suite du chargement peut encore l'effacer.
  function echec(t, definitif = true) {
    ouvrir(t); clearTimeout(long); dit = ""; bloque ||= definitif;
    el.classList.remove("inconnu"); el.classList.add("arret"); titre.textContent = "Chargement interrompu"; texte.textContent = t;
  }
  window.chargement = { etape, ouvrir, fini, echec };
  etape("Téléchargement de la scène");

  // Fichier manquant ou erreur pendant le démarrage : on le dit au lieu de charger sans fin
  const rate = (raison) => { if (actif && !el.classList.contains("arret")) echec(`La scène n'a pas pu démarrer. ${raison || "Un fichier n'a pas été chargé : vérifie la connexion ou un bloqueur, puis recharge la page."}`, false); };
  addEventListener("error", (e) => {
    if (e.target === window) rate(e.message);
    else if (e.target.tagName === "SCRIPT" && e.target.src.includes("main.js")) rate();
  }, true);
  addEventListener("unhandledrejection", (e) => rate(e.reason?.message));
})();
