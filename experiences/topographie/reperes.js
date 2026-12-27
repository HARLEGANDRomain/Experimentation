// Ce qui se pose sur les courbes : sommets, cotes d'altitude, cours d'eau. Tout suit le terrain quand il bouge.
import { ALTITUDE, alea } from "./relief.js";

// ---------- Sommets : chacun grimpe vers le point le plus haut autour de lui ----------
export class Sommets {
  constructor(relief) { this.r = relief; this.liste = []; this.chrono = 0; }
  vider() { this.liste.length = 0; this.chrono = 0; }
  pas(mer) {
    const { N, H } = this.r;
    if (this.chrono-- <= 0) { this.chrono = 24; this.chercher(mer); }
    for (const s of this.liste) {
      for (let e = 0; e < 2; e++) {
        let m = s.j * N + s.i, best = m;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = s.i + a, j = s.j + b; if (i < 0 || j < 0 || i >= N || j >= N) continue; const k = j * N + i; if (H[k] > H[best]) best = k; }
        s.i = best % N; s.j = (best / N) | 0;
      }
      s.h = H[s.j * N + s.i];
      const x = s.i / (N - 1) * 2 - 1, y = s.j / (N - 1) * 2 - 1;
      s.x += (x - s.x) * 0.12; s.y += (y - s.y) * 0.12;
      if (s.h < mer + 0.06 || Math.hypot(s.x, s.y) > 1.02) s.garde = false;
      for (const o of this.liste) if (o !== s && o.garde && s.garde && Math.hypot(o.x - s.x, o.y - s.y) < 0.13 && (o.h > s.h || (o.h === s.h && o.ne < s.ne))) s.garde = false;
      s.a += ((s.garde ? 1 : 0) - s.a) * 0.08;
    }
    this.liste = this.liste.filter((s) => s.garde || s.a > 0.02);
  }
  chercher(mer) {
    const { N, H } = this.r, R = Math.round(N * 0.075), c = [];
    for (const s of this.liste) s.garde = this.maximum(s.i, s.j, R);
    for (let j = 6; j < N - 6; j += 1) for (let i = 6; i < N - 6; i += 1) {
      const k = j * N + i, h = H[k];
      if (h < mer + 0.09 || h < H[k + 1] || h < H[k - 1] || h < H[k + N] || h < H[k - N] || !this.maximum(i, j, R)) continue;
      c.push([i, j, h]);
    }
    c.sort((a, b) => b[2] - a[2]);
    for (const [i, j, h] of c.slice(0, 14)) {
      const x = i / (N - 1) * 2 - 1, y = j / (N - 1) * 2 - 1;
      if (Math.hypot(x, y) > 1 || this.liste.some((s) => Math.hypot(s.x - x, s.y - y) < 0.13)) continue;
      this.liste.push({ i, j, h, x, y, a: 0, garde: true, ne: performance.now() });
    }
  }
  maximum(i, j, R) {
    const { N, H } = this.r, h = H[j * N + i];
    for (let b = -R; b <= R; b += 2) for (let a = -R; a <= R; a += 2) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= N || y >= N || a * a + b * b > R * R) continue; if (H[y * N + x] > h + 1e-6) return false; }
    return true;
  }
}

// ---------- Cotes : des nombres accrochés à une courbe maîtresse, qui glissent avec elle ----------
export class Cotes {
  constructor(relief) { this.r = relief; this.liste = []; this.alea = alea(5); this.g = [0, 0]; this.pas5 = 0; }
  vider() { this.liste.length = 0; }
  pas(pas, mer, nb, proj, zone) {
    const r = this.r, g = this.g, P5 = pas * 5;
    if (P5 !== this.pas5) { this.pas5 = P5; for (const c of this.liste) c.garde = false; }
    for (const c of this.liste) {
      const d = c.h - r.h(c.x, c.y); r.pente(c.x, c.y, g);
      const n = g[0] * g[0] + g[1] * g[1];
      if (n < 0.03 || Math.abs(d) > 0.08) c.garde = false;
      else { const k = Math.min(1, 0.03 / (Math.abs(d) / Math.sqrt(n) + 1e-6)) * d / n; c.x += g[0] * k; c.y += g[1] * k; }
      if (c.h <= mer) c.garde = false;
      this.placer(c, proj);
      if (c.sx < zone[0] || c.sy < zone[1] || c.sx > zone[2] || c.sy > zone[3] || Math.hypot(c.x, c.y) > 1) c.garde = false;
      for (const o of this.liste) if (o !== c && o.garde && c.garde && Math.hypot(o.sx - c.sx, o.sy - c.sy) < 90) c.garde = false;
      c.a += ((c.garde ? 1 : 0) - c.a) * 0.1;
    }
    this.liste = this.liste.filter((c) => c.garde || c.a > 0.02);
    // Une tentative ou deux par pas : point au hasard, ramené sur la courbe maîtresse la plus proche
    for (let e = 0; e < 3 && this.liste.length < nb; e++) {
      let x = this.alea() * 1.9 - 0.95, y = this.alea() * 1.9 - 0.95;
      const h = Math.round(r.h(x, y) / P5) * P5;
      for (let i = 0; i < 8; i++) { r.pente(x, y, g); const n = g[0] * g[0] + g[1] * g[1] + 1e-4, d = h - r.h(x, y), k = Math.min(1, 0.1 / (Math.abs(d) / Math.sqrt(n) + 1e-6)) * d / n; x += g[0] * k; y += g[1] * k; }
      r.pente(x, y, g);
      if (Math.abs(r.h(x, y) - h) > 0.003 || h <= mer + 0.01 || Math.hypot(g[0], g[1]) < 0.3 || Math.hypot(x, y) > 0.95) continue;
      const c = { x, y, h, a: 0, garde: true, texte: String(Math.round(h * ALTITUDE)) };
      c.demi = c.texte.length * 3.6 + 4; this.placer(c, proj);
      if (c.sx < zone[0] + 30 || c.sy < zone[1] + 20 || c.sx > zone[2] - 30 || c.sy > zone[3] - 20) continue;
      if (this.liste.some((o) => Math.hypot(o.sx - c.sx, o.sy - c.sy) < 150)) continue;
      this.liste.push(c);
    }
  }
  placer(c, proj) {
    const g = this.r.pente(c.x, c.y, this.g), n = Math.hypot(g[0], g[1]) || 1, e = 0.012, A = [0, 0, 0], B = [0, 0, 0];
    proj(c.x, c.y, c.h, A); c.sx = A[0]; c.sy = A[1]; c.w = A[2];
    proj(c.x - g[1] / n * e, c.y + g[0] / n * e, c.h, B);
    let a = Math.atan2(B[1] - A[1], B[0] - A[0]);
    if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI;
    c.angle = a;
  }
}

// ---------- Cours d'eau : depuis une source, on descend la pente jusqu'à l'eau ou au fond d'un creux ----------
export class Cours {
  constructor(relief) { this.r = relief; this.auto = []; this.poses = []; this.traits = []; }
  semer(graine) {
    // Sources réparties sur les hauteurs, assez loin les unes des autres
    const a = alea(graine * 31 + 5), c = [];
    for (let i = 0; i < 260; i++) { const x = a() * 1.7 - 0.85, y = a() * 1.7 - 0.85; if (Math.hypot(x, y) < 0.95) c.push({ x, y, h: this.r.h(x, y) }); }
    c.sort((p, q) => q.h - p.h); this.auto = [];
    for (const p of c) { if (this.auto.length >= 9) break; if (this.auto.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > 0.24)) this.auto.push(p); }
  }
  tracer(mer) {
    const r = this.r, g = [0, 0], E = 0.007;
    this.traits.length = 0;
    const faits = [];
    for (const s of [...this.poses, ...this.auto]) {
      const pts = [s.x, s.y]; let x = s.x, y = s.y, vx = 0, vy = 0, n = 1, bas = r.h(x, y), depuis = 0, fin = "creux";
      for (let i = 0; i < 420; i++) {
        r.pente(x, y, g); const m = Math.hypot(g[0], g[1]) + 1e-6;
        vx = vx * 0.72 - g[0] / m * 0.28; vy = vy * 0.72 - g[1] / m * 0.28; const l = Math.hypot(vx, vy) + 1e-6;
        x += vx / l * E; y += vy / l * E;
        const h = r.h(x, y);
        if (h < bas - 0.0004) { bas = h; depuis = 0; } else if (++depuis > 7) break;
        // Il tourne en rond au fond d'un creux
        if (n > 24 && Math.hypot(x - pts[(n - 22) * 2], y - pts[(n - 22) * 2 + 1]) < E * 8) { depuis = 18; break; }
        pts.push(x, y); n++;
        if (h <= mer) { fin = "mer"; break; }
        if (Math.abs(x) > 0.99 || Math.abs(y) > 0.99) { fin = "bord"; break; }
        // Confluence : on s'arrête en rejoignant un cours déjà tracé
        if (i > 6 && faits.some((f) => { for (let k = 0; k < f.length; k += 4) if (Math.abs(f[k] - x) < 0.008 && Math.abs(f[k + 1] - y) < 0.008) return true; return false; })) { fin = "confluence"; break; }
      }
      if (fin === "creux") { n = Math.max(1, n - depuis); }
      if (n < 14) continue;
      faits.push(pts);
      this.traits.push({ pts, n, fin, largeur: (i) => 1 + 1.9 * Math.min(1, i / 150), alpha: (i) => Math.min(1, i / 12) * (fin === "creux" ? Math.min(1, (n - 1 - i) / 14) : 1) });
    }
  }
}
