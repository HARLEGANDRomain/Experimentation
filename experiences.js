// Registre des expérimentations.
// Pour en ajouter une : créer un dossier dans experiences/<slug>/ avec un index.html,
// puis ajouter une entrée ici. La page d'accueil se met à jour toute seule.
export const experiences = [
  {
    slug: "murmuration",
    titre: "Murmuration",
    resume: "Des milliers d'étourneaux qui dansent dans le ciel de l'aube, sans chef d'orchestre.",
    date: "2026-12-02",
    tags: ["simulation", "boids", "webgl"],
    // Dégradé utilisé pour la vignette de la carte
    vignette: "linear-gradient(180deg, #1d2b4f 0%, #6b5a8e 45%, #f2a07b 80%, #ffd6a0 100%)",
  },
  {
    slug: "toile",
    titre: "Toile d'araignée",
    resume: "Tisse ta propre toile, fil après fil : la soie s'étire, vibre et casse, et une épeire vient y chasser les mouches.",
    date: "2026-12-02",
    tags: ["physique", "verlet", "canvas"],
    vignette: "radial-gradient(circle at 80% 10%, rgba(255,186,138,.45) 0%, rgba(255,186,138,0) 45%), linear-gradient(180deg, #0b1424 0%, #10222a 60%, #16261f 100%)",
  },
];
