// 1981: the synth Rack played (rig/m1/vcv/make-erica-euro.mjs), rebuilt in Web Audio and played only from CV that came
// back over the relay (cv-send.mjs's rows: [t, pitch[], gate[], height, gathering]). It stands in for the hardware that
// will take the same stream. why: plans/plan-seaside-videoballet.md section 2.1
// Warm and dark, as Rack was (asked: "should be stranger-things-like like our rack"): detuned saws and a square sub
// into a 24 dB low-pass that height opens no further than 2.2 kHz, a gentle drive, a slow chorus, dark echoes, a hall.

// 0 V is middle C, 1 V an octave; a gate is high above 2.5 V, and from 3 to 5 V it carries the velocity
const C4 = 440 * 2 ** (-9 / 12);
const DELAY = 0.1;    // the playout cushion, seconds after the sender's own time: round trips measured 38 to 55 ms median, 1 in 10 over 80 at the slow end

/** A soft table and a hollow one, the two ends of the wavetable sweep, matched by ear. */
function tables(ctx) {
  const N = 32, re = new Float32Array(N), soft = new Float32Array(N), hollow = new Float32Array(N);
  for (let n = 1; n < N; n++) {
    soft[n] = 1 / n ** 1.6;
    hollow[n] = n % 2 ? 1 / n ** 1.8 : 0;
  }
  return [ctx.createPeriodicWave(re, soft), ctx.createPeriodicWave(re, hollow)];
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
  const [SOFT, HOLLOW] = tables(ctx);
  // after the voices: a gentle drive (gathering), a slow chorus, dark echoes and a hall
  const bus = ctx.createGain(), drive = ctx.createGain(), shaper = ctx.createWaveShaper(), post = ctx.createGain();
  shaper.curve = curve(1.2); post.gain.value = 0.7;
  bus.connect(drive).connect(shaper).connect(post);
  const ens = ctx.createGain(); ens.gain.value = 0.5;
  for (const [ms, hz] of [[14, 0.23], [21, 0.31]]) {
    const dl = ctx.createDelay(0.06), lfo = ctx.createOscillator(), dep = ctx.createGain();
    dl.delayTime.value = ms / 1000; lfo.frequency.value = hz; dep.gain.value = 0.004;
    lfo.connect(dep).connect(dl.delayTime); lfo.start();
    post.connect(dl).connect(ens);
  }
  const echo = ctx.createDelay(1), fb = ctx.createGain(), dark = ctx.createBiquadFilter(), wet = ctx.createGain();
  echo.delayTime.value = 0.38; fb.gain.value = 0.42; dark.type = 'lowpass'; dark.frequency.value = 2000; wet.gain.value = 0.32;
  ens.connect(echo).connect(dark).connect(fb).connect(echo);
  dark.connect(wet);
  const verb = hall(ctx), verbIn = ctx.createGain(), verbOut = ctx.createGain();
  verbIn.gain.value = 0.5; verbOut.gain.value = 0.42;
  post.connect(verbIn); wet.connect(verbIn); verbIn.connect(verb).connect(verbOut);
  const master = ctx.createGain(); master.gain.value = 0.7;
  post.connect(master); ens.connect(master); wet.connect(master); verbOut.connect(master);
  const meter = ctx.createAnalyser(); meter.fftSize = 1024;
  master.connect(out); master.connect(meter);
  const mbuf = new Float32Array(meter.fftSize);

  const voices = [];
  function voice(i) {
    if (voices[i]) return voices[i];
    const mk = (type, wave) => { const o = ctx.createOscillator(); if (wave) o.setPeriodicWave(wave); else o.type = type; o.start(); return o; };
    const a = mk(null, SOFT), b = mk(null, HOLLOW), s1 = mk('sawtooth'), s2 = mk('sawtooth'), sub = mk('square');
    s1.detune.value = 7; s2.detune.value = -7;
    const ga = ctx.createGain(), gb = ctx.createGain(), gs = ctx.createGain(), gsub = ctx.createGain();
    gs.gain.value = 0.3; gsub.gain.value = 0.16;
    // two low-passes in series: 24 dB an octave, the classic synth filter
    const lp = ctx.createBiquadFilter(), lp2 = ctx.createBiquadFilter(); lp.type = lp2.type = 'lowpass'; lp.frequency.value = lp2.frequency.value = 600; lp2.Q.value = 0.5;
    const env = ctx.createGain(); env.gain.value = 0;
    a.connect(ga).connect(lp); b.connect(gb).connect(lp); s1.connect(gs); s2.connect(gs); gs.connect(lp); sub.connect(gsub).connect(lp);
    lp.connect(lp2).connect(env).connect(bus);
    return (voices[i] = { osc: [a, b, s1, s2], sub, ga, gb, lp, lp2, env, on: false });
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
          // 40 ms up, a slow fall to 0.85, held while the gate is
          const top = 0.15 * (0.4 + 0.6 * Math.max(0, Math.min(1, (gv - 3) / 2)));
          v.env.gain.cancelScheduledValues(at); v.env.gain.setTargetAtTime(top, at, 0.013); v.env.gain.setTargetAtTime(top * 0.85, at + 0.04, 0.4);
          v.on = true;
        }
      } else if (v.on) { v.env.gain.cancelScheduledValues(at); v.env.gain.setTargetAtTime(0, at, 0.5); v.on = false; }   // 1.5 s release
      if (slow && v.on) {
        const f = 150 * (2200 / 150) ** h;                                  // height: 150 Hz to 2.2 kHz
        v.lp.frequency.setTargetAtTime(f, at, 0.04); v.lp2.frequency.setTargetAtTime(f, at, 0.04);
        v.lp.Q.setTargetAtTime(0.7 + 4.3 * g, at, 0.06);                    // gathering: resonance up to Q 5
        v.ga.gain.setTargetAtTime(0.22 * h, at, 0.04); v.gb.gain.setTargetAtTime(0.22 * (1 - h), at, 0.04);   // the wavetable sweep
      }
    }
    if (slow) drive.gain.setTargetAtTime(1 + 1.2 * g, at, 0.08);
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
    /** The round trip to Cloudflare and back, ms: the newest and the median of the last 200 messages. */
    stats() { const s = [...rts].sort((a, b) => a - b); return { rows, late, rtMs: Math.round(lastRt), rtMedianMs: s.length ? Math.round(s[s.length >> 1]) : null, voices: voices.filter((v) => v?.on).length }; },
    close() { try { master.disconnect(); } catch { /* gone */ } },
  };
}
