// Message affiché à l'entrée du site. Script classique (pas un module), placé juste après
// la boîte de dialogue : elle s'ouvre avant le premier affichage de l'accueil.
// Une fois par visite : revenir d'une expérience ne le réaffiche pas.
{
  const CLE = "avertissement-vu";
  const boite = document.getElementById("avertissement");
  let vu = false;
  try { vu = sessionStorage.getItem(CLE) === "1"; } catch {}
  if (!vu && boite.showModal) boite.showModal();
  // Le bouton et la touche Échap ferment tous les deux la boîte.
  boite.addEventListener("close", () => { try { sessionStorage.setItem(CLE, "1"); } catch {} });
}
