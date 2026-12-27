# Expérimentations

Site statique (HTML + JavaScript, sans étape de build) qui regroupe des expérimentations visuelles.

## Lancer en local

Les modules JavaScript ne se chargent pas en `file://`, il faut un petit serveur :

```sh
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

## Structure

```
index.html              Accueil : écran de sélection (cartes, aperçu en direct, fond animé)
accueil/accueil.js      Contenu des cartes, fiche, aperçu choisi, boucle à 60 Hz
accueil/avertissement.js  Message à l'entrée du site (texte dans index.html), une fois par visite
accueil/grille.js       Grille inclinée à 3 colonnes qui boucle (molette, glisser, clavier)
commun/fond.js          Fond neutre commun (trame, lueur dans la teinte de l'expérience)
accueil/mobile.js, .css  Accueil sur téléphone : une expérience par écran, coupe penchée, molette sous le pouce
accueil/apercus.js      Aperçus en direct, qui réutilisent les simulations des expériences
commun/molette.js, .css  Molette d'onglets penchés (accueil sur téléphone et menu des expériences)
commun/parcours.js, .css  En-tête des expériences sur téléphone, et passage de l'une à l'autre sans revenir à l'accueil
commun/chargement.js, .css  Écran de chargement des expériences longues à démarrer (télés, ASCII, blob, metaballs, topographie)
commun/ecran.js         Condition « téléphone », à garder identique dans les fichiers CSS qui la reprennent
experiences.js          Registre des expérimentations (titre, résumé, tags, couleur, fiche)
commun/base.css         Couleurs et polices partagées
commun/experience.css   Habillage commun des pages d'expérience (boutons, panneaux, curseurs)
commun/experience.js    Remplissage coloré des curseurs
experiences/<slug>/     Une expérimentation = un dossier avec son index.html
```

## Ajouter une expérimentation

1. Créer `experiences/<slug>/index.html` (lier `../../commun/base.css` et mettre un lien retour vers `../../index.html`).
2. Lier aussi `../../commun/experience.css` après le style de la page, et `../../commun/experience.js`.
   Pour la navigation sur téléphone : `../../commun/molette.css` et `../../commun/parcours.css` juste après `experience.css`,
   `../../commun/parcours.js` après `main.js`, et la balise `<style>` avec `@view-transition` en tête de page (la copier d'une autre expérience).
3. Ajouter une entrée dans `experiences.js` (slug, titre, résumé, date, tags, couleur, fiche, dégradé de vignette, type).
   `type` est une clé de `types` (en haut d'`experiences.js`) ou une liste de clés : il sert aux filtres de l'accueil.
   Nouveau type (ex. jeu) : ajouter une entrée dans `types` (nom + icône SVG 20×20 en currentColor). Chaque type devient un onglet de filtre (sous « Sélection »), même sans projet : ses 20 emplacements sont alors des places verrouillées à son icône.
4. Si elle a besoin d'une souris : champ `mieuxSurPC` (une phrase qui dit pourquoi). Sur téléphone, une étiquette prévient à l'accueil et un avis s'affiche à l'entrée.
5. Si l'expérience est longue à démarrer (bibliothèque externe, shaders, calcul au lancement) : lier `../../commun/chargement.css`
   après `parcours.css`, mettre `<script src="../../commun/chargement.js"></script>` juste après `<body>`, puis dans `main.js`
   `await chargement.etape("Texte", 0.4)` avant chaque calcul long et `chargement.fini()` après le premier `requestAnimationFrame(boucle)`.
   `chargement.echec("raison")` remplace la barre par un message. Un fichier manquant est signalé tout seul.
6. Facultatif : un aperçu animé dans `accueil/apercus.js` et une vignette dessinée dans `GLYPHES` de `accueil/accueil.js`.

Toutes les boucles d'animation tournent à 60 Hz maximum, avec un pas de simulation fixe de 1/60 s.

## Murmuration

`experiences/murmuration/` : boids en 3D projetés en perspective.

- `simulation.js` : séparation / alignement / cohésion limitées à ~10 voisins (comme les étourneaux réels),
  grille spatiale hachée (blocs de 2×2×2 cellules), retour doux vers un dortoir qui dérive, faucon et clic qui effraient la nuée.
  Environ 3 à 6 ms par pas pour 10 000 oiseaux.
- `rendu-webgl.js` : un losange par oiseau, ailes qui battent, transparence selon la profondeur, un seul appel de dessin.
  Repli Canvas 2D dans `main.js` si WebGL est indisponible.
- `ciel.js` : ciels Aube, Bleu et Crépuscule, halo du soleil et paysage procédural.

Les paramètres de comportement sont dans `PARAMS_DEFAUT` en haut de `simulation.js`.

## Toile d'araignée

`experiences/toile/` : toile tissée à la main ou depuis des préréglages, rendu Canvas 2D.

- `physique.js` : Verlet + contraintes de distance (3 sous-pas × 9 itérations). Un fil = chaîne de segments de ~12 px
  qui ne résistent qu'à l'étirement et cassent au-delà d'un seuil. Élasticité, tension (longueur au repos raccourcie) et vent réglables.
  Scission d'un segment pour accrocher un fil au milieu d'un autre ; grille spatiale et plus courts chemins (Dijkstra) pour l'araignée.
- `prereglages.js` : Orbe, Secteur ouvert, Deux orbes, Chaotique. Les fils sont enregistrés dans l'ordre réel de tissage
  (amarres, cadre, rayons, moyeu, spirale gluante de l'extérieur vers l'intérieur) pour rejouer la construction.
- `araignee.js` : épeire qui marche sur le graphe des fils (repos tête en bas au moyeu, errance, chasse), pèse sur la toile,
  tombe au bout de son fil si on coupe sous elle puis remonte ; 8 pattes procédurales qui se posent sur les fils. Mouches qui se prennent et se débattent.
- `decor.js` : jardin avant l'aube, branches et tiges qui servent de supports (les bords de l'écran aussi).

## Lignes de métro

`experiences/metro/` : réseau de métro à tracer soi-même, rendu Canvas 2D.

- `simulation.js` : stations (5 types : habitat, bureaux, parc, santé, monument), lignes (8 couleurs, boucles possibles), rames et voyageurs.
  Tracés à 45° et 90°, voies décalées quand plusieurs lignes partagent un tronçon. Itinéraires par nombre d'arrêts
  (parcours en largeur par type de destination) : un voyageur monte si l'arrêt suivant le rapproche, descend sinon (correspondance).
  Coordonnées des stations normalisées dans une zone de l'écran, pour suivre le redimensionnement.
- `situations.js` : Premiers pas (la ville grandit), Centre dense, Fleuve, Couronne, Réseau en service.
- `rendu.js` : lignes, poignées de prolongement, stations avec pictogrammes, jauge d'affluence, rames chargées. Réutilisé par l'aperçu de l'accueil.
- `main.js` : outils Tracer (nouvelle ligne, prolonger par la poignée, raccourcir en revenant, boucler, faire passer une ligne par une station),
  Station (poser, déplacer), Gomme ; annuler, rames par ligne, affluence, vitesse, croissance.

## ASCII

`experiences/ascii/` : une source convertie en caractères en direct, sur le GPU (Three.js 0.170 chargé depuis jsDelivr par une import map).

- Sources : scène 3D (nœud, tore, facettes, cubes, ou modèle `.glb` / `.gltf` glissé-déposé, animations comprises, Draco et Meshopt pris en charge),
  image, vidéo locale (en boucle, sans le son) et webcam (en miroir). Tout fichier peut être déposé n'importe où sur la page.
- `scene3d.js` : la scène est rendue en demi-résolution dans une texture hors écran, avec rotation automatique et caméra orbitale.
- `atlas.js` : planche de caractères dessinée dans un canvas 2D, triée par densité d'encre mesurée. Jeux Classique, Blocs (trames dessinées),
  Binaire, Katakana (Noto Sans JP, sous-ensemble). Quatre caractères de contour sont ajoutés à la fin.
- `shader.js` : une passe plein écran. Luminosité moyenne de chaque case (4 échantillons), contraste, luminosité, inversion,
  couleur unie dans la teinte ou couleurs d'origine. Mode contours : filtre de Sobel sur les cases voisines, arêtes remplacées par | / _ \ selon l'orientation.
- `apercu.js` : aperçu léger de l'accueil, un tore calculé sur le processeur et écrit en caractères dans un canvas 2D.

## Morphing

`experiences/morphing/` : des formes qui se transforment les unes en les autres, rendu Canvas 2D.

- `formes.js` : contours 2D (cercle, carré, triangle, étoile, cœur, fleur, infini, forme au hasard) rééchantillonnés à pas constant,
  et nuages 3D (sphère, cube, tore, nœud, hélice, galaxie, cœur, texte tapé). Correspondance « proche » : décalage circulaire du contour
  qui minimise le trajet total, ou tri des nuages en bandes de latitude en serpentin ; « mélangée » : permutation au hasard.
- `morph.js` : chaque point suit une cible animée (courbe Linéaire/Douce/Élastique/Rebond, trajet Direct/Tourbillon/Explosion/Onde,
  décalage par hasard, balayage ou depuis le centre) au moyen d'un ressort amorti (réglage Inertie). Le pointeur écarte les points.
- `rendu.js` : points en perspective groupés par paliers de couleur (profondeur, vitesse, suivi par numéro), ou tracé fermé avec halo. Réutilisé par l'aperçu.
- `main.js` : enchaînement automatique, glisser pour tourner, molette pour zoomer, traînée, trajets visibles. Espace : pause, flèche droite : forme suivante.

## Metaballs

`experiences/metaballs/` : des formes posées à la main qui fusionnent comme des gouttes de matière, librement ou selon une grille.

- `formes.js` : six formes (cercle, carré, triangle, anneau, barre, étoile) décrites par des champs de distance signée, en JavaScript et en GLSL.
  Chaque forme apporte un poids w(d) égal à 1 sur son contour ; le contour fusionné est là où la somme vaut 1.
  Forme de la fusion : Losange = w = exp(-d / k) (fusion classique), Ronde = (1 - d / L)^1,5, Carrée = (1 - d / L)^1
  (L calculé pour que deux formes se touchent à la même distance, k = réglage Fusion). C'est l'exposant qui fixe la forme
  du creux entre quatre formes : rond, carré ou losange. Métamorphose d'une forme en une autre par mélange des deux distances.
- `simulation.js` : mouvement libre (dérive, attraction, écart minimal, rebonds sur les bords, lancer au pointeur) et règles de grille :
  Aucune (repère seul), Aimant (ressort vers le centre de la case, quart de tour, taille alignée sur la case), Marche (une case par battement,
  tourne devant un obstacle), Chute (sable, rangée complète dissoute, pluie de formes), Vie (Conway sur tore, la forme qui naît reprend la plus fréquente autour).
- `rendu-webgl.js` : WebGL2. Passe 1, chaque forme est tamponnée (quad instancié, mélange additif) dans une texture RGBA16F ;
  passe 2, rendu Plein (aplat), Contour ou Niveaux (lignes tous les 12 px), anticrénelé sur D. Six nuanciers de couleur et une couleur au choix (`couleurs()` des deux rendus), couleur exacte par défaut, option Nuances.
- `rendu-2d.js` : même champ calculé sur le processeur (un échantillon tous les 3 px), pour le repli sans WebGL2 et l'aperçu de l'accueil.
- `main.js` : poser (clic), lancer (glisser), sélectionner une forme posée (taille, rotation, « Toutes », supprimer), gomme, double-clic pour changer de forme, molette pour la taille, Maj + molette pour la rotation,
  peinture de cases en mode grille. Touches : 1 à 8 pour les outils, G pour la grille, Espace pour la pause, Suppr pour effacer la forme survolée.

## Blob

`experiences/blob/` : un blob (Physarum polycephalum) qui pousse, explore et tisse ses veines, sur le GPU (WebGL2 + textures flottantes).

- `physarum.js` : modèle à agents de Jeff Jones. Jusqu'à 1 048 576 agents dans une texture RGBA32F 1024 × 1024 (position en px CSS, cap).
  Chaque pas : capteurs gauche/devant/droite, virage vers le plus fort, avance, dépôt de piste (points additifs), puis diffusion 3 × 3 et évaporation.
  La piste (canal R) sature au-delà du réglage Épaisseur des veines (une veine pleine attire moins), ce qui donne un réseau au lieu d'un seul cordon.
  L'avoine émet dans un canal à part (G) qui attire sans s'afficher. Croissance : de nouveaux agents naissent sur la position d'un agent vivant au hasard.
  Rétraction : près de la taille maximale, un agent qui ne sent presque rien se replace sur le reste de la masse (les branches mortes se retirent).
  Territoire (texture RGBA16F : vivant, jeunesse, mucus) : le front jeune gagne les cellules voisines au hasard, par lobes (bruit qui dérive),
  plus vite vers l'avoine, moins vite sur son propre mucus ; les trous sont comblés. Une cellule vieillie meurt si aucune veine ni avoine
  ne la retient (durée de vie = réglage Rétraction). Les agents restent dans le territoire et font des allers-retours : à l'aller le front
  jeune les attire, au retour le cœur ancien et l'avoine, ce qui creuse des veines entre le front et l'arrière. Le nombre d'agents suit
  la surface vivante (moyenne lue par mipmap tous les 15 pas) × Densité des veines.
  Couper : les agents dans le cercle rejoignent la masse, la piste y est effacée. Résolution de calcul : px CSS (Standard) ou px de l'écran (Fine).
- `objets.js` : murs (pinceau, bloc, rond), avoine, sel, gomme, gardés comme une liste d'opérations (Annuler, redimensionnement).
  Dessinés dans le milieu du calcul (R mur, G avoine, B sel) et dans deux masques à la résolution de l'écran (murs hachurés à liseré, sel grenu).
  Odeur de l'avoine : Dijkstra à 16 voisins sur une grille de 4 px qui contourne les murs, odeur = (1 - distance / portée)², légèrement floutée.
  Elle ne guide que les éclaireurs, là où il n'y a pas encore de piste. Générateur de labyrinthe (parcours en profondeur).
- `situations.js` : Une spore, Labyrinthe (avoine à la sortie, accélération × 4), Villes (réseau entre des tas d'avoine), Obstacles (murs, ronds, sel).
- `apercu.js` : la même simulation pour l'accueil, calculée à la résolution de l'écran dans un contexte WebGL partagé.
- `main.js` : outils (touches 1 à 8), molette pour la taille du pinceau, Ctrl + Z, Espace pour la pause. Rendus Matière (gelée en relief), Veines (aplat), Agents (points).
  Six couleurs et une au choix ; la couleur choisie est exacte au cœur des veines.


## Navigations (08 à 12)

Cinq façons de parcourir une liste de projets, d'après les maquettes Figma de Romain. Le contenu est fictif et neutre :
12 projets (`commun/navigation/projets.js`) dessinés en SVG (aplat de couleur, nom qui traverse la carte, forme graphique, 4 variantes par projet).

Socle commun dans `commun/navigation/` :
- `navigation.js` : boucle à 60 Hz en pas fixe, `Ressort` (amorti, raideur réglable), `Defileur` (position continue sur une boucle :
  glisser, élan projeté au lâcher puis aimant doux vers l'élément le plus proche, molette qui déplace la cible), glisser au pointeur
  avec mesure de vitesse, thème clair/sombre mémorisé, panneau de réglages (vitesse des animations : normale, ralenti, très lent ; ressorts).
- `fiche.js` : ouverture d'un projet par élément partagé (la carte s'agrandit jusqu'à la fiche, texte en cascade, retour sur la carte). Échap ferme.
- `navigation.css` : habillage commun et mode clair. `commun/fond.js` accepte un 4e paramètre `"clair"`.
- `apercu.js` : aperçus dessinés en Canvas 2D pour l'accueil.

- `experiences/liste/` (08) : titres en boucle verticale, taille et flou selon la distance au centre, vague de lettres sur le titre choisi,
  aperçu qui change en rideau dans le sens du défilement et penche avec la vitesse, compteur à chiffres roulants.
- `experiences/defile/` (09) : bande horizontale en boucle ; largeur = étroite + bosse lissée autour du centre, position = intégrale des largeurs
  (les cartes restent jointives pendant qu'elles s'élargissent). Parallaxe du visuel, inclinaison selon la vitesse, titre vertical puis horizontal.
- `experiences/planche/` (10) : 48 images éparpillées sur une tuile plus grande que l'écran, répétée à l'infini ; glisser avec inertie.
  Au survol (délai réglable), les images du même projet rejoignent des places autour de la carte (choisies selon leur direction d'arrivée),
  les autres s'écartent radialement et s'estompent ; tout se défait dès que le pointeur quitte la carte centrale ou que la planche bouge. Plan miniature.
- `experiences/arc/` (11) : cartes sur un cercle ou une ellipse, espacement en longueur d'arc ; réglages rayon, aplatissement, côté, espacement,
  profondeur, cartes droites ou orientées sur le cercle, tracé. Textes du projet qui changent en fenêtre dans le sens du défilement.
- `experiences/bento/` (12) : grille de 6 cases dont les proportions (colonnes, rangées, cases) sont des ressorts ; après un survol maintenu
  (0,5 s par défaut, barre d'attente visible), la case visée multiplie ses poids. « Projets suivants » fait basculer les 6 cartes une à une.

## Télés suspendues

`experiences/teles/` (13) : une grappe de 5 à 30 télés cathodiques pendues à un seul point, dans un vide blanc (Three.js 0.170, jsDelivr).
Seule expérience sans le fond neutre commun, à la demande de Romain : le blanc fait partie de la scène.

- `modeles.js` : quatre familles (salon, bois, portable, moniteur) construites en code par sections tendues entre des rectangles arrondis, une géométrie par télé.
- `disposition.js` : agglutine les télés une à une, au contact, en refusant toute position qui cacherait plus de la moitié d'un écran.
  Le calcul prend quelques secondes, donc les résultats sont enregistrés dans `amas.js` (7 grappes, bouton « Nouvel amas »).
  Changer les tailles dans `modeles.js` (`tirerTele`) oblige à recalculer `amas.js`.
- `fils.js` : physique des câbles, sans rendu. Un à quatre câbles par télé (vers le haut, vers une voisine, ou qui pendent), tracés par plus court chemin
  entre les coques sur une grille de 10 cm, puis simulés en cordes de Verlet (mou, raideur, contacts avec trois boîtes par télé, colliers).
  Refait à chaque changement du nombre de télés ou de l'accroche (« Libre » : chacun monte de son côté ; « Un seul point » : nœud et tronc commun).
  Un tracé qui traverse une télé ou masque un écran est refusé ; un câble coincé après une secousse reprend son tracé de repos.
- `cables.js` : rendu des câbles. Points rangés dans une texture, tubes construits par le shader (lisse, tresse, torsade, nappe, spirale), prises et colliers.
- `vegetation.js` : herbes, fougères, trèfles et fleurs en instances ; densité et hauteur baissent avec la distance. Chaque pousse a un rang, le curseur les fait sortir une à une.
- `chaines.js` : 16 programmes en shader dans une planche 4 × 4 (320 × 240 chacun, 30 i/s) ; « Surveillance » filme la vraie scène.
- `ecran.js` : effet cathodique par télé (lignes, luminophores, franges, halo, barre, accrocs, reflet du verre). La trame s'efface avant le moiré.
- `scene.js` : lumière, occlusion entre voisines, ombre au sol (vue depuis une lampe proche, donc élargie, puis floutée), pendules et contacts.
  La rotation est celle de la caméra seule, bornée à environ 15° de chaque côté (`AZ_MAX` dans `main.js`) : télés, sol et végétation
  tournent ensemble, et les écrans restent visibles.
  « Étrange » : de temps en temps, tous les écrans montrent un œil qui suit le pointeur.
- `lueurs.js` : variante sombre. Chaque écran éclaire ses voisines, les câbles, l'herbe et le sol (couleur moyenne de l'image en direct), plus un halo.
  « Lumière derrière » ajoute un contre-jour, coupé par défaut. Le choix Clair ou Sombre est retenu par le navigateur.
- Démarrage (`preparer` dans `scene.js`) : les shaders compilent en arrière-plan, la scène d'abord avec de la neige sur les écrans, puis les chaînes une à une.
  Si un fichier manque ou si la carte graphique refuse un effet, la raison s'affiche sur l'écran de chargement.
- `son.js` : bourdonnement du secteur et des néons, coupé par défaut.
- `apercu.js` + `apercu.webp` : grappe détourée avec les écrans percés, programmes 2D dessinés derrière.

## Topographie

`experiences/topographie/` (14) : un relief vivant dessiné seulement avec des lignes, en WebGL2 sans bibliothèque.

- `relief.js` : grille d'altitudes 256 × 256 calculée sur le processeur. Sept terrains (Massif, Montagnes, Collines, Archipel, Volcan, Canyon, Dunes)
  écrits comme des fonctions h(x, y, temps). Trois terrains-clés mélangés par B-spline font évoluer le relief ; le suivant est calculé quelques rangées par pas.
  La sculpture est une couche à part. Ajouter un terrain : une entrée dans `TERRAINS` et un bouton dans `index.html`.
- `rendu.js` : grille de triangles soulevée par la texture d'altitudes ; les lignes sont calculées par pixel (interpolation bicubique, épaisseur constante à l'écran).
  Six effets : courbes, éclairées (Tanaka), strates, hachures, profils, trame. Éléments : eau en tirets, forêts en semis, falaises en hachures, rivage.
  Ce qui est vide reste transparent mais cache les lignes derrière. Cours d'eau et trait de coupe : rubans posés sur le relief.
- `reperes.js` : sommets qui grimpent vers le point haut, cotes d'altitude qui glissent avec leur courbe (la courbe s'interrompt dessous), rivières qui descendent la pente.
- `camera.js` : projection (la même que dans le shader, à garder identique) et visée du terrain sous le pointeur.
- `main.js` : outils Monter, Creuser, Aplanir, Source, Coupe, Tourner (touches 1 à 6), clic droit pour tourner, molette ou deux doigts pour zoomer,
  Ctrl + Z, Espace pour figer, N pour un autre terrain. La résolution baisse seule si l'affichage passe sous 45 i/s.
- `apercu.js` : même relief en 104 × 104 pour l'accueil, courbes tracées en Canvas 2D (marching squares).
