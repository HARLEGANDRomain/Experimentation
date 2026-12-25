// Le bourdonnement du lieu : secteur à 50 Hz et ses harmoniques, souffle des néons. Plus un « tchac » au changement de chaîne.
export function creerSon() {
  let ctx = null, sortie, bruit;
  function demarrer() {
    ctx = new AudioContext(); sortie = ctx.createGain(); sortie.gain.value = 0; sortie.connect(ctx.destination);
    const grave = ctx.createBiquadFilter(); grave.type = "lowpass"; grave.frequency.value = 420; grave.connect(sortie);
    for (const [f, g, type] of [[50, 0.10, "sine"], [100, 0.10, "sawtooth"], [100.6, 0.05, "sawtooth"], [200, 0.03, "square"]]) {
      const o = ctx.createOscillator(), v = ctx.createGain(); o.type = type; o.frequency.value = f; v.gain.value = g; o.connect(v).connect(grave); o.start();
    }
    const n = ctx.sampleRate * 3; bruit = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = bruit.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    for (const [f, q, g] of [[3100, 2.5, 0.02], [240, 0.7, 0.05]]) {
      const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), v = ctx.createGain(); s.buffer = bruit; s.loop = true; b.type = "bandpass"; b.frequency.value = f; b.Q.value = q; v.gain.value = g; s.connect(b).connect(v).connect(sortie); s.start();
    }
    const lfo = ctx.createOscillator(), a = ctx.createGain(); lfo.frequency.value = 0.13; a.gain.value = 0.05; lfo.connect(a).connect(sortie.gain); lfo.start();
  }
  let actif = false;
  return {
    regler(on) { actif = on; if (on && !ctx) demarrer(); if (ctx) { ctx.resume(); sortie.gain.cancelScheduledValues(ctx.currentTime); sortie.gain.setTargetAtTime(on ? 0.4 : 0, ctx.currentTime, 0.5); if (!on) setTimeout(() => !actif && ctx.suspend(), 2500); } },
    parasite() {
      if (!actif) return;
      const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), v = ctx.createGain(), t = ctx.currentTime; s.buffer = bruit; b.type = "highpass"; b.frequency.value = 1400;
      v.gain.setValueAtTime(0.14, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.32); s.connect(b).connect(v).connect(ctx.destination); s.start(t, Math.random() * 2, 0.35);
    },
  };
}
