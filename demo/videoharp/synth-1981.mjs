// 1981: the synth Rack played (rig/m1/vcv/make-erica-euro.mjs), rebuilt in Web Audio and played only from CV that came
// back over the relay (cv-send.mjs's rows: [t, pitch[], gate[], height, gathering]). It stands in for the hardware that
// will take the same stream. why: plans/plan-seaside-videoballet.md section 2.1
// As cv-erica-massive.vcv does it: a wavetable voice per string whose wave a slow LFO keeps sweeping (the Octasource),
// under it two saws an octave down and a sine two below (the drone); height opens the 24 dB filter, gathering raises its
// resonance towards ringing and drives it into growl; Rack's ADSR; a delay whose time wobbles (the Fusion Delay).

// 0 V is middle C, 1 V an octave; a gate is high above 2.5 V, and from 3 to 5 V it carries the velocity
const C4 = 440 * 2 ** (-9 / 12);
const DELAY = 0.1;    // the playout cushion, seconds after the sender's own time: round trips measured 38 to 55 ms median, 1 in 10 over 80 at the slow end

/** Two ends of the wavetable sweep, matched by ear: a vocal one with a bump near the 5th to 8th harmonics, and a hollow one. */
function tables(ctx) {
  const N = 40, re = new Float32Array(N), vocal = new Float32Array(N), hollow = new Float32Array(N);
  for (let n = 1; n < N; n++) {
    vocal[n] = 1 / n ** 1.2 * (1 + 1.5 * Math.exp(-(((n - 6.5) / 2) ** 2)));
    hollow[n] = n % 2 ? 1 / n ** 1.5 : 0;
  }
  return [ctx.createPeriodicWave(re, vocal), ctx.createPeriodicWave(re, hollow)];
}

const curve = (k) => { const c = new Float32Array(1024); for (let i = 0; i < c.length; i++) { const x = (i / 511.5) - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } return c; };

/** A hall: two and a half seconds of decaying noise, darker as it goes, one per ear. */
function hall(ctx, secs = 2.5) {
  const n = Math.round(ctx.sampleRate * secs), ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); let lp = 0;
    for (let i = 0; i < n; i++) { const t = i / n, k = 0.35 + 0.6 * t; lp = lp * k + (Math.random() * 2 - 1) * (1 - k); d[i] = lp * (1 - t) ** 2.2; }
  }
  const c = ctx.createConvolver(); c.buffer = ir; return c;
}

/**
 * @param {AudioContext} ctx
 * @param {AudioNode} out   where it plays
 * @returns {{ receive(msg: object): void, allOff(): void, level(): number, stats(): object, close(): void }}
 */
export function createSynth1981(ctx, out) {
  const [SOFT, HOLLOW] = tables(ctx);   // SOFT is the vocal end
  // after the voices: a slow chorus, the wobbling delay and a hall (the drive is in each voice, before its filter)
  const bus = ctx.createGain(), post = ctx.createGain();
  post.gain.value = 0.8;
  bus.connect(post);
  const SHAPE = curve(1);
  const ens = ctx.createGain(); ens.gain.value = 0.5;
  for (const [ms, hz] of [[14, 0.23], [21, 0.31]]) {
    const dl = ctx.createDelay(0.06), lfo = ctx.createOscillator(), dep = ctx.createGain();
    dl.delayTime.value = ms / 1000; lfo.frequency.value = hz; dep.gain.value = 0.004;
    lfo.connect(dep).connect(dl.delayTime); lfo.start();
    post.connect(dl).connect(ens);
  }
  // the Fusion Delay: its time wobbles like tape (8 ms at 0.4 Hz), its repeats saturate and darken
  const echo = ctx.createDelay(1), fb = ctx.createGain(), dark = ctx.createBiquadFilter(), fsat = ctx.createWaveShaper(), wet = ctx.createGain();
  echo.delayTime.value = 0.33; fb.gain.value = 0.5; dark.type = 'lowpass'; dark.frequency.value = 3000; fsat.curve = curve(1.6); wet.gain.value = 0.38;
  const wob = ctx.createOscillator(), wobD = ctx.createGain(); wob.frequency.value = 0.4; wobD.gain.value = 0.008; wob.connect(wobD).connect(echo.delayTime); wob.start();
  ens.connect(echo).connect(dark).connect(fsat).connect(fb).connect(echo);
  post.connect(echo);
  fsat.connect(wet);
  const verb = hall(ctx), verbIn = ctx.createGain(), verbOut = ctx.createGain();
  verbIn.gain.value = 0.4; verbOut.gain.value = 0.3;
  post.connect(verbIn); wet.connect(verbIn); verbIn.connect(verb).connect(verbOut);
  const master = ctx.createGain(); master.gain.value = 0.5;   // 0.7 before the limiter, whose make-up gain adds about 3 dB
  post.connect(master); ens.connect(master); wet.connect(master); verbOut.connect(master);
  // a fast limiter last: fifteen gathered voices peaked at 1.30 and clipped (measured 2026-12-02, "noisy/clippy")
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -6; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.15;
  master.connect(lim);
  const meter = ctx.createAnalyser(); meter.fftSize = 1024;
  lim.connect(out); lim.connect(meter);
  const mbuf = new Float32Array(meter.fftSize);

  const voices = [];
  function voice(i) {
    if (voices[i]) return voices[i];
    const mk = (type, wave) => { const o = ctx.createOscillator(); if (wave) o.setPeriodicWave(wave); else o.type = type; o.start(); return o; };
    // the wavetable pair at pitch; the drone under it: saws an octave down (-12 and -11.85 semitones), a sine two down
    const a = mk(null, SOFT), b = mk(null, HOLLOW), s1 = mk('sawtooth'), s2 = mk('sawtooth'), sub = mk('sine');
    s1.detune.value = -1200; s2.detune.value = -1185; sub.detune.value = -2400;
    const ga = ctx.createGain(), gb = ctx.createGain(), gs = ctx.createGain(), gsub = ctx.createGain();
    ga.gain.value = gb.gain.value = 0.25; gs.gain.value = 0.22; gsub.gain.value = 0.3;
    // the Octasource: a slow LFO of the voice's own (0.07 to 0.23 Hz) sweeping one table into the other
    const lfo = ctx.createOscillator(), la = ctx.createGain(), lb = ctx.createGain();
    lfo.frequency.value = 0.07 + 0.16 * ((i * 0.618) % 1); la.gain.value = 0.2; lb.gain.value = -0.2;
    lfo.connect(la).connect(ga.gain); lfo.connect(lb).connect(gb.gain); lfo.start();
    // gathering drives each voice into saturation before its filter, as the VCF's drive input does
    // the curve at 4x the rate: driven saws fold their overtones back as noise otherwise
    const drv = ctx.createGain(), sh = ctx.createWaveShaper(); drv.gain.value = 1.5; sh.curve = SHAPE; sh.oversample = '4x';
    // two low-passes in series: 24 dB an octave, the ladder's slope; the resonance on the first
    const lp = ctx.createBiquadFilter(), lp2 = ctx.createBiquadFilter(); lp.type = lp2.type = 'lowpass'; lp.frequency.value = lp2.frequency.value = 600; lp2.Q.value = 0.5;
    const env = ctx.createGain(); env.gain.value = 0;
    a.connect(ga).connect(drv); b.connect(gb).connect(drv); s1.connect(gs); s2.connect(gs); gs.connect(drv); sub.connect(gsub).connect(drv);
    drv.connect(sh).connect(lp).connect(lp2).connect(env).connect(bus);
    return (voices[i] = { osc: [a, b, s1, s2, sub], ga, gb, drv, lp, lp2, env, on: false });
  }

  let shaped = 0, late = 0, rows = 0, lastRt = 0;
  const rts = [];
  /** One row at audio time `at`: gate edges always, the slow controls on one row in five (200 a second). */
  function play(row, at) {
    const [, pitch, gate, height, gath] = row;
    const h = Math.max(0, Math.min(1, (height ?? 0) / 10)), g = Math.max(0, Math.min(1, (gath ?? 0) / 10));
    const slow = shaped++ % 5 === 0;
    const n = Math.max(pitch?.length ?? 0, gate?.length ?? 0);
    for (let i = 0; i < n; i++) {
      const gv = gate?.[i] ?? 0, on = gv > 2.5 && pitch?.[i] != null;
      if (!on && !voices[i]?.on) continue;
      const v = voice(i);
      if (on) {
        const hz = C4 * 2 ** pitch[i];
        for (const o of v.osc) o.frequency.setTargetAtTime(hz, at, 0.004);
        if (!v.on) {
          // Rack's ADSR: 25 ms up, 600 ms down to 0.9, held while the gate is
          const top = 0.12 * (0.4 + 0.6 * Math.max(0, Math.min(1, (gv - 3) / 2)));
          v.env.gain.cancelScheduledValues(at); v.env.gain.setTargetAtTime(top, at, 0.008); v.env.gain.setTargetAtTime(top * 0.9, at + 0.025, 0.2);
          v.on = true;
        }
      } else if (v.on) { v.env.gain.cancelScheduledValues(at); v.env.gain.setTargetAtTime(0, at, 0.4); v.on = false; }   // 1.2 s release
      if (slow && v.on) {
        const f = 120 * (5000 / 120) ** h;                                  // height: 120 Hz to 5 kHz
        v.lp.frequency.setTargetAtTime(f, at, 0.04); v.lp2.frequency.setTargetAtTime(f * 1.5, at, 0.04);
        v.lp.Q.setTargetAtTime(1 + 11 * g, at, 0.06);                       // gathering: resonance, towards ringing (Q 12)
        v.drv.gain.setTargetAtTime(1.5 + 4.5 * g, at, 0.06);                // and drive, towards growl (6x)
        v.ga.gain.setTargetAtTime(0.1 + 0.3 * h, at, 0.04); v.gb.gain.setTargetAtTime(0.4 - 0.3 * h, at, 0.04);   // height leans the sweep
      }
    }
  }

  return {
    /** A `cv` message off the relay; its rows are stamped on the sender's clock, which is this page's. */
    receive(msg) {
      if (!Array.isArray(msg?.cv) || !msg.cv.length) return;
      const now = performance.now(), last = msg.cv[msg.cv.length - 1];
      lastRt = now - last[0]; rts.push(lastRt); if (rts.length > 200) rts.shift();
      for (const row of msg.cv) {
        let at = ctx.currentTime + (row[0] - now) / 1000 + DELAY;
        if (at < ctx.currentTime) { at = ctx.currentTime; late++; }
        play(row, at); rows++;
      }
    },
    allOff() { const t = ctx.currentTime; for (const v of voices) if (v?.on) { v.env.gain.cancelScheduledValues(t); v.env.gain.setTargetAtTime(0, t, 0.3); v.on = false; } },
    level() { meter.getFloatTimeDomainData(mbuf); let e = 0; for (const x of mbuf) e += x * x; return Math.sqrt(e / mbuf.length); },
    /** The output's peak and how many samples of the last window reached full scale, for a check. */
    peak() { meter.getFloatTimeDomainData(mbuf); let p = 0, clip = 0; for (const x of mbuf) { const a = Math.abs(x); if (a > p) p = a; if (a >= 0.99) clip++; } return { peak: +p.toFixed(3), clip }; },
    /** The round trip to Cloudflare and back, ms: the newest and the median of the last 200 messages. */
    stats() { const s = [...rts].sort((a, b) => a - b); return { rows, late, rtMs: Math.round(lastRt), rtMedianMs: s.length ? Math.round(s[s.length >> 1]) : null, voices: voices.filter((v) => v?.on).length }; },
    close() { try { master.disconnect(); } catch { /* gone */ } },
  };
}
