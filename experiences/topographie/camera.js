// Caméra en perspective au-dessus du terrain. inclinaison 0 : vue de dessus, comme une carte.
// La même projection est écrite dans le shader (rendu.js) : à garder identique.
export const DIST = 3.4;

export function creerCamera() {
  const C = {
    az: 0, inc: 0, zoom: 1, x: 0, y: 0, cx: 0, cy: 0, f: 1, relief: 0.3, mer: -0.4, L: 1, H: 1,
    ca: 1, sa: 0, ci: 1, si: 0,
    preparer(L, H, cx, cy) {
      C.L = L; C.H = H; C.cx = cx; C.cy = cy;
      // À zoom 1 et vu de dessus, le terrain déborde de l'écran dans sa plus grande dimension
      C.f = Math.max(L, H) / 2 * 1.13 * C.zoom * (DIST - C.relief * 0.35);
      C.ca = Math.cos(C.az); C.sa = Math.sin(C.az); C.ci = Math.cos(C.inc); C.si = Math.sin(C.inc);
    },
    z: (h) => Math.max(h, C.mer) * C.relief,
    // Point du terrain vers l'écran (px CSS), o = [x, y, profondeur]
    projeter(x, y, h, o) {
      const X = x - C.x, Y = y - C.y, z = C.z(h);
      const x1 = X * C.ca - Y * C.sa, y1 = X * C.sa + Y * C.ca;
      const w = DIST + y1 * C.si - z * C.ci;
      o[0] = C.cx + C.f * x1 / w; o[1] = C.cy - C.f * (y1 * C.ci + z * C.si) / w; o[2] = w;
      return o;
    },
    // Écran vers terrain : on avance le long du rayon jusqu'à passer sous le relief. Rend [x, y, profondeur] ou null.
    viser(sx, sy, relief) {
      const a = (sx - C.cx) / C.f, b = (C.cy - sy) / C.f;
      const point = (w) => {
        const x1 = a * w, y2 = b * w, z2 = DIST - w, y1 = y2 * C.ci - z2 * C.si;
        return [x1 * C.ca + y1 * C.sa + C.x, -x1 * C.sa + y1 * C.ca + C.y, y2 * C.si + z2 * C.ci];
      };
      let w0 = DIST - 1.9;
      const pas = 0.035;
      for (let w = w0; w < DIST + 2.2; w += pas) {
        const p = point(w);
        if (Math.abs(p[0]) <= 1 && Math.abs(p[1]) <= 1 && p[2] <= C.z(relief.h(p[0], p[1]))) {
          let bas = w - pas, haut = w;
          for (let i = 0; i < 9; i++) { const m = (bas + haut) / 2, q = point(m); if (q[2] <= C.z(relief.h(q[0], q[1]))) haut = m; else bas = m; }
          const q = point(haut);
          return [q[0], q[1], haut];
        }
      }
      return null;
    },
  };
  return C;
}
