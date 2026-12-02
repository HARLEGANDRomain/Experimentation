// Remplissage des curseurs (partie gauche colorée) pour les navigateurs WebKit/Blink.
function remplir(el) {
  const min = Number(el.min || 0), max = Number(el.max || 100);
  el.style.setProperty("--rempli", ((Number(el.value) - min) / (max - min)) * 100 + "%");
}
for (const el of document.querySelectorAll('input[type=range]')) {
  remplir(el);
  el.addEventListener("input", () => remplir(el));
}
