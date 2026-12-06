// Registre des expérimentations.
// Pour en ajouter une : créer un dossier dans experiences/<slug>/ avec un index.html,
// puis ajouter une entrée ici. La page d'accueil se met à jour toute seule.
// couleur : teinte (accent de la carte, de l'accueil et de la page de l'expérience). mots : mots du bandeau qui défile.
// L'aperçu animé se branche dans accueil/apercus.js.
export const experiences = [
  {
    slug: "murmuration",
    titre: "Murmuration",
    resume: "Des milliers d'étourneaux qui dansent ensemble, sans chef d'orchestre.",
    date: "2026-12-02",
    tags: ["simulation", "boids", "webgl"],
    mots: ["étourneaux", "nuée", "séparation", "alignement", "cohésion", "faucon"],
    couleur: "#ff9b6b",
    fiche: [["Étourneaux", "1 000 à 10 000"], ["Rendu", "WebGL, un seul appel de dessin"], ["Interaction", "Clic pour effrayer la nuée"]],
    // Fond de la vignette de la carte : le fond neutre du site, dans la teinte de l'expérience
    vignette: "radial-gradient(circle at 72% 40%, rgba(255,155,107,.32) 0%, rgba(255,155,107,0) 60%), linear-gradient(180deg, #1b1d23, #121317)",
  },
  {
    slug: "toile",
    titre: "Toile d'araignée",
    resume: "Tisse ta propre toile, fil après fil : la soie s'étire, vibre et casse, et une épeire vient y chasser les mouches.",
    date: "2026-12-02",
    tags: ["physique", "verlet", "canvas"],
    mots: ["araignée", "soie", "fils", "rosée", "mouches", "épeire"],
    couleur: "#8fe9ff",
    fiche: [["Outils", "Tisser, toucher, couper, mouche"], ["Préréglages", "Orbe, secteur ouvert, deux orbes, chaotique"], ["Rendu", "Canvas 2D, physique de Verlet"]],
    vignette: "radial-gradient(circle at 72% 40%, rgba(143,233,255,.28) 0%, rgba(143,233,255,0) 60%), linear-gradient(180deg, #1b1d23, #121317)",
  },
  {
    slug: "metro",
    titre: "Lignes de métro",
    resume: "Trace tes lignes de métro entre les stations et regarde les voyageurs s'y retrouver, correspondances comprises.",
    date: "2026-12-03",
    tags: ["simulation", "réseau", "canvas"],
    mots: ["stations", "rames", "voyageurs", "correspondances", "lignes", "réseau"],
    couleur: "#c29bff",
    fiche: [["Outils", "Tracer, station, gomme"], ["Situations", "Premiers pas, centre dense, fleuve, couronne, réseau en service"], ["Voyageurs", "Itinéraires avec correspondances"]],
    vignette: "radial-gradient(circle at 72% 40%, rgba(194,155,255,.3) 0%, rgba(194,155,255,0) 60%), linear-gradient(180deg, #1b1d23, #121317)",
  },
  {
    slug: "ascii",
    titre: "ASCII",
    resume: "Une scène 3D, une image, une vidéo ou ta webcam, redessinées en direct avec des caractères.",
    date: "2026-12-04",
    tags: ["shader", "three.js", "typographie"],
    mots: ["caractères", "glyphes", "contours", "katakana", "binaire", "luminance"],
    couleur: "#6dffb3",
    fiche: [["Sources", "3D, modèle .glb, image, vidéo, webcam"], ["Caractères", "Classique, blocs, binaire, katakana"], ["Rendu", "Shader WebGL, contours orientés"]],
    vignette: "radial-gradient(circle at 72% 40%, rgba(109,255,179,.26) 0%, rgba(109,255,179,0) 60%), linear-gradient(180deg, #1b1d23, #121317)",
  },
  {
    slug: "morphing",
    titre: "Morphing",
    resume: "Des milliers de points qui passent d'une forme à l'autre : sphère, nœud, galaxie, ton propre mot, ou des contours qui se déforment.",
    date: "2026-12-06",
    tags: ["animation", "interpolation", "canvas"],
    mots: ["formes", "points", "tourbillon", "interpolation", "contours", "métamorphose"],
    couleur: "#ff7ac6",
    fiche: [["Modes", "Nuage 3D, contour 2D"], ["Trajets", "Direct, tourbillon, explosion, onde"], ["Interaction", "Tourner, zoomer, écarter les points"]],
    vignette: "radial-gradient(circle at 72% 40%, rgba(255,122,198,.28) 0%, rgba(255,122,198,0) 60%), linear-gradient(180deg, #1b1d23, #121317)",
  },
];
