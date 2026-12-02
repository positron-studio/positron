// 1981 in the browser: cv-erica-massive.vcv (rig/m1/vcv/make-erica-euro.mjs) rebuilt in Web Audio, played only from CV
// that came back over the relay (cv-send.mjs's rows: [t, pitch[], gate[], height, gathering]). It stands in for the
// hardware that will take the same stream. why: plans/plan-seaside-videoballet.md section 2.1

// 0 V is middle C, 1 V an octave; a gate is high above 2.5 V, and from 3 to 5 V it carries the velocity
const C4 = 440 * 2 ** (-9 / 12);
const DELAY = 0.08;   // the playout cushion, seconds after the sender's own time: 41 ms median round trip, 1 in 10 over 50 measured

/** A bright table and a hollow one, the two ends of the WaveTable VCO's sweep, matched by ear rather than copied. */
function tables(ctx) {
  const N = 48, re = new Float32Array(N), bright = new Float32Array(N), hollow = new Float32Array(N);
  for (let n = 1; n < N; n++) {
    bright[n] = 1 / n;
    hollow[n] = n % 2 ? 1 / n ** 1.3 : (n === 2 || n === 4 ? 0.25 / n : 0);
  }
  return [ctx.createPeriodicWave(re, bright), ctx.createPeriodicWave(re, hollow)];
}

const tanh = (k) => { const c = new Float32Array(1024); for (let i = 0; i < c.length; i++) { const x = (i / 511.5) - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } return c; };

/**
 * @param {AudioContext} ctx
 * @param {AudioNode} out   where it plays
 * @returns {{ receive(msg: object): void, allOff(): void, level(): number, stats(): object, close(): void }}
 */
export function createErica(ctx, out) {
  const [BRIGHT, HOLLOW] = tables(ctx);
  // after the voices: the drive (gathering), then the ensemble, a chorus into a short saturated feedback delay
  const bus = ctx.createGain(), drive = ctx.createGain(), shaper = ctx.createWaveShaper(), post = ctx.createGain();
  shaper.curve = tanh(2.2); shaper.oversample = '2x'; post.gain.value = 0.6;
  bus.connect(drive).connect(shaper).connect(post);
  const ens = ctx.createGain(); ens.gain.value = 0.45;
  for (const [ms, hz] of [[12, 0.31], [17, 0.43]]) {
    const dl = ctx.createDelay(0.05), lfo = ctx.createOscillator(), dep = ctx.createGain();
    dl.delayTime.value = ms / 1000; lfo.frequency.value = hz; dep.gain.value = 0.003;
    lfo.connect(dep).connect(dl.delayTime); lfo.start();
    post.connect(dl).connect(ens);
  }
  const echo = ctx.createDelay(1), fb = ctx.createGain(), sat = ctx.createWaveShaper(), wet = ctx.createGain();
  echo.delayTime.value = 0.23; fb.gain.value = 0.35; sat.curve = tanh(1.5); wet.gain.value = 0.3;
  ens.connect(echo).connect(sat).connect(fb).connect(echo);
  sat.connect(wet);
  const master = ctx.createGain(); master.gain.value = 0.8;
  post.connect(master); ens.connect(master); wet.connect(master);
  const meter = ctx.createAnalyser(); meter.fftSize = 1024;
  master.connect(out); master.connect(meter);
  const mbuf = new Float32Array(meter.fftSize);

  const voices = [];
  function voice(i) {
    if (voices[i]) return voices[i];
    const mk = (type, wave) => { const o = ctx.createOscillator(); if (wave) o.setPeriodicWave(wave); else o.type = type; o.start(); return o; };
    const a = mk(null, BRIGHT), b = mk(null, HOLLOW), s1 = mk('sawtooth'), s2 = mk('sawtooth'), sub = mk('sine');
    s1.detune.value = 7; s2.detune.value = -7;
    const ga = ctx.createGain(), gb = ctx.createGain(), gs = ctx.createGain(), gsub = ctx.createGain();
    gs.gain.value = 0.18; gsub.gain.value = 0.35;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200;
    const env = ctx.createGain(); env.gain.value = 0;
    a.connect(ga).connect(lp); b.connect(gb).connect(lp); s1.connect(gs); s2.connect(gs); gs.connect(lp); sub.connect(gsub).connect(lp);
    lp.connect(env).connect(bus);
    return (voices[i] = { osc: [a, b, s1, s2], sub, ga, gb, lp, env, on: false });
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
        v.sub.frequency.setTargetAtTime(hz / 2, at, 0.004);
        if (!v.on) {
          // the ADSR: 25 ms up, 600 ms down to 0.9, held while the gate is
          const top = 0.16 * (0.4 + 0.6 * Math.max(0, Math.min(1, (gv - 3) / 2)));
          v.env.gain.cancelScheduledValues(at); v.env.gain.setTargetAtTime(top, at, 0.008); v.env.gain.setTargetAtTime(top * 0.9, at + 0.025, 0.2);
          v.on = true;
        }
      } else if (v.on) { v.env.gain.cancelScheduledValues(at); v.env.gain.setTargetAtTime(0, at, 0.4); v.on = false; }   // 1.2 s release
      if (slow && v.on) {
        v.lp.frequency.setTargetAtTime(200 * 30 ** h, at, 0.03);        // height: 200 Hz to 6 kHz
        v.lp.Q.setTargetAtTime(0.7 + 13.3 * g, at, 0.05);               // gathering: resonance
        v.ga.gain.setTargetAtTime(0.3 * h, at, 0.03); v.gb.gain.setTargetAtTime(0.3 * (1 - h), at, 0.03);   // the wavetable sweep
      }
    }
    if (slow) drive.gain.setTargetAtTime(1 + 5 * g, at, 0.05);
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
    allOff() { const t = ctx.currentTime; for (const v of voices) if (v?.on) { v.env.gain.cancelScheduledValues(t); v.env.gain.setTargetAtTime(0, t, 0.2); v.on = false; } },
    level() { meter.getFloatTimeDomainData(mbuf); let e = 0; for (const x of mbuf) e += x * x; return Math.sqrt(e / mbuf.length); },
    /** The round trip to Cloudflare and back, ms: the newest and the median of the last 200 messages. */
    stats() { const s = [...rts].sort((a, b) => a - b); return { rows, late, rtMs: Math.round(lastRt), rtMedianMs: s.length ? Math.round(s[s.length >> 1]) : null, voices: voices.filter((v) => v?.on).length }; },
    close() { try { master.disconnect(); } catch { /* gone */ } },
  };
}
