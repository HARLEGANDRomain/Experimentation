// Rendu WebGL : chaque oiseau est un petit losange (2 triangles) orienté selon
// sa vitesse, avec des ailes qui battent légèrement. Tout part en un seul
// appel de dessin, ce qui tient sans peine 10 000 oiseaux à 60 images/s.

const VS = `
attribute vec2 a_pos;
attribute float a_alpha;
uniform vec2 u_taille;
varying float v_alpha;
void main() {
  vec2 clip = a_pos / u_taille * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_alpha = a_alpha;
}`;

const FS = `
precision mediump float;
uniform vec3 u_couleur;
varying float v_alpha;
void main() { gl_FragColor = vec4(u_couleur * v_alpha, v_alpha); }`;

function compiler(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

function hexVersRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255];
}

export function creerRenduWebGL(canvas, max) {
  const gl = canvas.getContext("webgl", { antialias: true, premultipliedAlpha: true, alpha: true });
  if (!gl) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, compiler(gl, gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, compiler(gl, gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const aPos = gl.getAttribLocation(prog, "a_pos");
  const aAlpha = gl.getAttribLocation(prog, "a_alpha");
  const uTaille = gl.getUniformLocation(prog, "u_taille");
  const uCouleur = gl.getUniformLocation(prog, "u_couleur");

  const FLOATS = 3, SOMMETS = 6;
  const donnees = new Float32Array(max * SOMMETS * FLOATS);
  const tampon = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
  gl.bufferData(gl.ARRAY_BUFFER, donnees.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, FLOATS * 4, 0);
  gl.enableVertexAttribArray(aAlpha);
  gl.vertexAttribPointer(aAlpha, 1, gl.FLOAT, false, FLOATS * 4, 8);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // Phase de battement propre à chaque oiseau
  const phase = new Float32Array(max);
  for (let i = 0; i < max; i++) phase[i] = Math.random() * Math.PI * 2;

  return function dessiner(sim, vue, theme, temps) {
    const { L, H, dpr, D, f, ox, oy } = vue;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const { n, px, py, pz, vx, vy, vz } = sim;
    const R = sim.R;
    const zMin = -R * 1.4, plage = R * 2.8;
    const [a0, , , a3] = theme.alphaOiseaux;
    const echelleRef = f / D;
    let k = 0, compte = 0;
    for (let i = 0; i < n; i++) {
      const s = f / (pz[i] + D);
      const x = ox + px[i] * s, y = oy - py[i] * s;
      if (x < -20 || x > L + 20 || y < -20 || y > H + 20) continue;
      // Direction projetée à l'écran
      let dx = vx[i], dy = -vy[i];
      const lv = Math.hypot(dx, dy) || 1;
      // Un oiseau vu de face paraît plus court
      const raccourci = 0.35 + 0.65 * Math.min(1, lv / 9);
      dx /= lv; dy /= lv;
      const rel = s / echelleRef;
      const long = 2.0 * rel * raccourci;
      const batt = 0.55 + 0.45 * Math.abs(Math.sin(temps * 13 + phase[i]));
      const larg = 1.45 * rel * batt;
      const hx = x + dx * long, hy = y + dy * long;  // tête
      const tx = x - dx * long, ty = y - dy * long;  // queue
      const gx = x - dy * larg, gy = y + dx * larg;  // aile gauche
      const ax = x + dy * larg, ay = y - dx * larg;  // aile droite
      // Plus loin = plus clair (perspective atmosphérique)
      const t = Math.min(1, Math.max(0, (pz[i] - zMin) / plage));
      const al = a3 + (a0 - a3) * t;
      donnees[k++] = hx * dpr; donnees[k++] = hy * dpr; donnees[k++] = al;
      donnees[k++] = gx * dpr; donnees[k++] = gy * dpr; donnees[k++] = al;
      donnees[k++] = tx * dpr; donnees[k++] = ty * dpr; donnees[k++] = al;
      donnees[k++] = hx * dpr; donnees[k++] = hy * dpr; donnees[k++] = al;
      donnees[k++] = tx * dpr; donnees[k++] = ty * dpr; donnees[k++] = al;
      donnees[k++] = ax * dpr; donnees[k++] = ay * dpr; donnees[k++] = al;
      compte++;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, donnees.subarray(0, k));
    gl.uniform2f(uTaille, canvas.width, canvas.height);
    gl.uniform3fv(uCouleur, hexVersRgb(theme.oiseaux));
    gl.drawArrays(gl.TRIANGLES, 0, compte * SOMMETS);
  };
}
