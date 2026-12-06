// Rendu Canvas 2D du morphing, partagé par la page et l'aperçu de l'accueil.
// Nuage : un carré par particule, en perspective, couleurs regroupées par paliers (peu de changements d'état).
// Contour : un tracé fermé, rempli ou non, avec ses sommets.

const PALIERS = 10;

function rgb(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Paliers de couleur : teinte sombre, teinte, puis blanc
export function palette(teinte) {
  const [r, g, b] = rgb(teinte), out = [];
  for (let k = 0; k < PALIERS; k++) {
    const v = k / (PALIERS - 1);
    let c;
    if (v < 0.62) { const u = v / 0.62; c = [r, g, b].map((x) => x * (0.32 + 0.68 * u)); }
    else { const u = (v - 0.62) / 0.38; c = [r, g, b].map((x) => x + (255 - x) * u * 0.85); }
    out.push(`rgb(${c.map((x) => Math.round(x)).join(",")})`);
  }
  return out;
}

export function creerRendu(teinte) {
  const couleurs = palette(teinte), [tr, tg, tb] = rgb(teinte);
  let X = new Float32Array(0), Y = new Float32Array(0), S = new Float32Array(0), B = new Uint8Array(0);

  function projeter(morph, vue) {
    const { n, p } = morph;
    if (X.length < n) { X = new Float32Array(n); Y = new Float32Array(n); S = new Float32Array(n); B = new Uint8Array(n); }
    const { R, echelle, cx, cy } = vue, D = 4;
    for (let i = 0; i < n; i++) {
      const k = i * 3, x = p[k], y = p[k + 1], z = p[k + 2];
      const qx = R[0] * x + R[1] * y + R[2] * z, qy = R[3] * x + R[4] * y + R[5] * z, qz = R[6] * x + R[7] * y + R[8] * z;
      const f = D / (D - qz);
      X[i] = cx + qx * echelle * f; Y[i] = cy - qy * echelle * f; S[i] = f;
    }
  }

  // Valeur 0..1 de chaque particule selon le mode de couleur, rangée en palier
  function paliers(morph, mode) {
    const { n, v } = morph;
    for (let i = 0; i < n; i++) {
      const prof = Math.min(1, Math.max(0, (S[i] - 0.76) / 0.5)); // 0 au fond, 1 devant
      let val;
      if (mode === "vitesse") { const k = i * 3, sp = Math.hypot(v[k], v[k + 1], v[k + 2]); val = 0.12 + Math.min(1, sp / 2.2) * 0.78 + prof * 0.1; }
      else if (mode === "degrade") val = 0.08 + (i / n) * 0.72 + prof * 0.2;
      else val = 0.1 + prof * 0.72;
      B[i] = Math.min(PALIERS - 1, Math.max(0, Math.floor(val * PALIERS)));
    }
  }

  function dessinerNuage(ctx, morph, vue, o) {
    const { n } = morph, t = o.taille;
    paliers(morph, o.couleur);
    for (let b = 0; b < PALIERS; b++) {
      ctx.fillStyle = couleurs[b];
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        if (B[i] !== b) continue;
        const s = t * S[i];
        ctx.rect(X[i] - s / 2, Y[i] - s / 2, s, s);
      }
      ctx.fill();
    }
  }

  function dessinerContour(ctx, morph, o) {
    const { n } = morph;
    if (n < 2) return;
    ctx.beginPath();
    ctx.moveTo(X[0], Y[0]);
    for (let i = 1; i < n; i++) ctx.lineTo(X[i], Y[i]);
    ctx.closePath();
    if (o.remplir) {
      ctx.fillStyle = `rgba(${tr},${tg},${tb},.16)`;
      ctx.fill("evenodd");
    }
    ctx.lineJoin = "round";
    ctx.strokeStyle = `rgba(${tr},${tg},${tb},.22)`; ctx.lineWidth = 7 * o.trait; ctx.stroke(); // halo
    ctx.strokeStyle = `rgb(${tr},${tg},${tb})`; ctx.lineWidth = 2 * o.trait; ctx.stroke();
    if (o.sommets) {
      paliers(morph, o.couleur === "teinte" ? "degrade-sommets" : o.couleur);
      const t = 1.6 + o.taille * 1.4;
      for (let b = 0; b < PALIERS; b++) {
        ctx.fillStyle = o.couleur === "teinte" ? "#f3f4f0" : couleurs[b];
        ctx.beginPath();
        for (let i = 0; i < n; i++) { if (B[i] !== b) continue; ctx.rect(X[i] - t / 2, Y[i] - t / 2, t, t); }
        ctx.fill();
      }
    }
  }

  // Lignes faibles entre départ et arrivée de chaque particule pendant une transition
  function dessinerTrajets(ctx, morph, vue) {
    if (!morph.enCours) return;
    const { n, s, c } = morph, { R, echelle, cx, cy } = vue, D = 4;
    const pas = Math.max(1, Math.floor(n / 700));
    const proj = (A, k) => {
      const x = A[k], y = A[k + 1], z = A[k + 2];
      const qx = R[0] * x + R[1] * y + R[2] * z, qy = R[3] * x + R[4] * y + R[5] * z, qz = R[6] * x + R[7] * y + R[8] * z;
      const f = D / (D - qz);
      return [cx + qx * echelle * f, cy - qy * echelle * f];
    };
    const a = 0.22 * Math.sin(Math.PI * morph.progression);
    ctx.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < n; i += pas) {
      const [x0, y0] = proj(s, i * 3), [x1, y1] = proj(c, i * 3);
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    }
    ctx.stroke();
  }

  return {
    dessiner(ctx, morph, vue, o) {
      projeter(morph, vue);
      if (o.trajets) dessinerTrajets(ctx, morph, vue);
      if (o.mode === "contour") dessinerContour(ctx, morph, o);
      else dessinerNuage(ctx, morph, vue, o);
    },
  };
}
