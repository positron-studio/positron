// demo/shell/ambient-sound.mjs: the drone and echoes nodes of nodes.mjs in Web Audio, after /ambient/drone/'s
// SuperCollider chain (plans/plan-ambient-piece.md section 3): root, fifth and octave saws under a wandering
// low-pass with wind beside them, then two echoes of unrelated length. Each has an `output` (and the echoes an
// `input`) to connect; nothing starts until the page has a context.

/** Root, fifth and octave saws whose low-pass wanders, wind beside them, and a dropout gain the page can close. */
export function createDrone(ctx, { root = 36 } = {}) {
  const hz = (n) => 440 * 2 ** ((n - 69) / 12);
  const output = ctx.createGain(); output.gain.value = 0;
  const gate = ctx.createGain(); gate.gain.value = 1;   // the dropout: a lost signal closes it
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 0.7;
  const lfo = ctx.createOscillator(), lfoAmt = ctx.createGain(); lfo.frequency.value = 0.043; lfoAmt.gain.value = 320;
  lfo.connect(lfoAmt); lfoAmt.connect(lp.frequency); lfo.start();
  const voices = [[1, 0.5, 0], [1.4983, 0.32, 4], [2.003, 0.22, -6], [0.5, 0.35, 2]].map(([ratio, amp, cents]) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.detune.value = cents; g.gain.value = amp * 0.16;
    o.connect(g); g.connect(lp); o.start(); return { o, ratio };
  });
  // wind: two seconds of noise, looped, through a slowly moving band-pass
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
  const windG = ctx.createGain(); windG.gain.value = 0.05;
  const wl = ctx.createOscillator(), wa = ctx.createGain(); wl.frequency.value = 0.07; wa.gain.value = 500; wl.connect(wa); wa.connect(bp.frequency); wl.start();
  noise.connect(bp); bp.connect(windG); noise.start();
  lp.connect(gate); windG.connect(gate); gate.connect(output);
  // static for a lost signal: white noise, high-passed, silent until asked
  const hiss = ctx.createBufferSource(); hiss.buffer = buf; hiss.loop = true; hiss.playbackRate.value = 1.37;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2400;
  const hissG = ctx.createGain(); hissG.gain.value = 0;
  hiss.connect(hp); hp.connect(hissG); hissG.connect(output); hiss.start();
  function setRoot(n, glide = 1.2) {
    const t = ctx.currentTime;
    for (const v of voices) { v.o.frequency.cancelScheduledValues(t); v.o.frequency.setTargetAtTime(hz(n) * v.ratio, t, glide / 3); }
  }
  setRoot(root, 0.01);
  return {
    output, setRoot,
    /** level 0 to 1, fading in over a second. */
    level(v) { output.gain.setTargetAtTime(v, ctx.currentTime, 0.4); },
    /** How much of the signal arrives, 0 to 1: the drone ducks fast and comes back slower; static when nothing does. */
    arrive(v, hissing = false) {
      const t = ctx.currentTime;
      gate.gain.setTargetAtTime(v, t, v < gate.gain.value ? 0.012 : 0.08);
      hissG.gain.setTargetAtTime(hissing ? 0.06 : 0, t, 0.05);
    },
    /** tone 0 to 1: where the low-pass wanders around. */
    tone(v) { lp.frequency.setTargetAtTime(300 + 1600 * v, ctx.currentTime, 0.5); },
    stop() { for (const n of [...voices.map((v) => v.o), lfo, wl, noise, hiss]) try { n.stop(); } catch { /* stopped */ } },
  };
}

/** Two echoes, 4.3 s and 6.7 s, one each side, darkening as they repeat; `amount` 0 to 1 sets the feedback. */
export function createEchoes(ctx) {
  const input = ctx.createGain(), output = ctx.createGain();
  const merge = ctx.createChannelMerger(2);
  const sides = [4.3, 6.7].map((time, ch) => {
    const dl = ctx.createDelay(10), fb = ctx.createGain(), lp = ctx.createBiquadFilter();
    dl.delayTime.value = time; fb.gain.value = 0.5; lp.type = 'lowpass'; lp.frequency.value = 2600;
    input.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(merge, 0, ch);
    return fb;
  });
  input.connect(output); merge.connect(output);
  return {
    input, output,
    amount(v) { for (const fb of sides) fb.gain.setTargetAtTime(0.2 + 0.55 * v, ctx.currentTime, 0.3); },
  };
}
