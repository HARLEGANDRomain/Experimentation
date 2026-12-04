// Planche de caractères : chaque jeu est dessiné une fois dans un canvas 2D,
// en blanc sur transparent, puis envoyé au GPU comme texture.
// Les caractères sont triés par densité d'encre mesurée (du vide au plein),
// et quatre caractères de contour sont ajoutés à la fin : | / _ \

export const POLICE_MONO = '"JetBrains Mono", Consolas, "DejaVu Sans Mono", monospace';
export const POLICE_KANA = '"Noto Sans JP", "Yu Gothic", "Hiragino Sans", "MS Gothic", sans-serif';

// ratio = hauteur / largeur d'une case
export const JEUX = {
  classique: { nom: "Classique", ratio: 1.6, police: POLICE_MONO, graisse: 600, car: " .,:;~-=+*?ixoaXO#%&@$" },
  blocs: { nom: "Blocs", ratio: 1.25, blocs: true },
  binaire: { nom: "Binaire", ratio: 1.6, police: POLICE_MONO, graisse: 700, car: " 01" },
  katakana: { nom: "Katakana", ratio: 1, police: POLICE_KANA, graisse: 500, car: " ーヽノイヘフクシツソンミハホメヌモキサカネムヰヱヨラリル" },
};
export const CONTOURS = ["|", "/", "_", "\\"];

const TL = 48; // largeur d'une case de la planche, en pixels

// Blocs dessinés à la main : trames sur 4 × 4 sous-cases, comme ░ ▒ ▓ █
const TRAMES = [
  [],
  [5],
  [0, 10],
  [0, 2, 8, 10],
  [0, 2, 5, 7, 8, 10, 13, 15],
  [0, 2, 5, 7, 8, 10, 13, 15, 1, 11],
  [0, 1, 2, 3, 5, 7, 8, 9, 10, 11, 13, 15],
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15],
  [...Array(16).keys()],
];

export function creerPlanche(cle) {
  const jeu = JEUX[cle];
  const th = Math.round(TL * jeu.ratio);
  const glyphes = jeu.blocs ? TRAMES.map((t) => ({ trame: t })) : [...jeu.car].map((c) => ({ c }));
  const total = glyphes.length + CONTOURS.length;
  const colonnes = Math.min(16, total), lignes = Math.ceil(total / colonnes);
  const cv = document.createElement("canvas");
  cv.width = colonnes * TL; cv.height = lignes * th;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#fff";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";

  function case_(i) { return [(i % colonnes) * TL, Math.floor(i / colonnes) * th]; }
  function texte(c, x, y, police, graisse, taille) {
    ctx.font = `${graisse} ${taille}px ${police}`;
    ctx.fillText(c, x + TL / 2, y + th / 2 + taille * 0.04);
  }

  // Remplissage
  const mesures = glyphes.map((g, i) => {
    const [x, y] = case_(i);
    if (g.trame) {
      const sw = TL / 4, sh = th / 4, m = 1.5;
      for (const k of g.trame) ctx.fillRect(x + (k % 4) * sw + m, y + Math.floor(k / 4) * sh + m, sw - 2 * m, sh - 2 * m);
      if (g.trame.length === 16) ctx.fillRect(x, y, TL, th);
    } else {
      texte(g.c, x, y, jeu.police, jeu.graisse, jeu.ratio > 1.2 ? th * 0.74 : TL * 0.86);
    }
    const d = ctx.getImageData(x, y, TL, th).data;
    let s = 0;
    for (let p = 3; p < d.length; p += 4) s += d[p];
    return s / (TL * th * 255);
  });

  // Tri par densité : on redessine dans l'ordre trié
  const ordre = glyphes.map((_, i) => i).sort((a, b) => mesures[a] - mesures[b]);
  const copie = document.createElement("canvas");
  copie.width = cv.width; copie.height = cv.height;
  copie.getContext("2d").drawImage(cv, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  ordre.forEach((src, i) => {
    const [sx, sy] = case_(src), [dx, dy] = case_(i);
    ctx.drawImage(copie, sx, sy, TL, th, dx, dy, TL, th);
  });

  // Contours : toujours en police mono, quel que soit le jeu
  CONTOURS.forEach((c, k) => {
    const [x, y] = case_(glyphes.length + k);
    texte(c, x, y, POLICE_MONO, 700, Math.min(th * 0.74, TL * 1.3));
  });

  return { canvas: cv, colonnes, lignes, nb: glyphes.length, ratio: jeu.ratio };
}

// Attend les polices web avant de dessiner la planche (sinon le navigateur utilise un repli).
export async function chargerPolices() {
  if (!document.fonts) return;
  const kana = JEUX.katakana.car.trim();
  await Promise.all([
    document.fonts.load(`600 40px "JetBrains Mono"`, "@#01"),
    document.fonts.load(`700 40px "JetBrains Mono"`, "01|/_\\"),
    document.fonts.load(`500 40px "Noto Sans JP"`, kana),
  ]).catch(() => {});
}
