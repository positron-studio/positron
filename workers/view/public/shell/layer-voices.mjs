// demo/shell/layer-voices.mjs: the sound blocks of /ambient/layers/ and /kit/sound/ as sclang-lite programs, one text
// for SuperSonic in the tab and for the Pi's scsynth (plans/plan-building-blocks.md section 10.4): a sine layer, a ring
// a recording loops into (it can freeze), a grain layer reading it, a read head moving through it, two echoes that can
// feed back, and a room after them. bootLayerVoices loads them all.
import { bootScsynth } from './scsynth.mjs';
import { compile } from './sclang-lite.mjs';

export const DRY = 10;   // the private stereo bus the layers write and the echoes read
export const WET = 12;   // the echoes write it, the room reads it
export const BUF = 10, RING_S = 8, RING_ID = 2001;
// the material, all in this repository: nothing is fetched until a recording is chosen and the sound is on
export const MATERIAL = { beacon: '/ambient/material/beacon.mp3', sea: '/seaside/sunset.mp3' };
export const PROGRAMS = {
  // one layer: a sine with an envelope the page opens and closes; its release time is set as it is let go
  // noise 0 is the sine alone, 1 a band of noise at the same pitch. pulse 0 to 1: the layer swells at its own rate
  // prate, deeper and sharper as pulse rises (a smooth swell, no gate edges that click); the
  // throws that colour the sound (sag, shim, smear, noise) arrive in those swells, more so the higher pulse is. The throws, each 0 to 1 while the pitch wheel holds it: hop (random semitone steps), shim (an octave and a
  // twelfth on top), glide (up to a fifth up), trem (a fast flutter), sag (a fifth down and darker), smear (wobble and
  // blur), drop (stuttering dropouts), fold (an octave below). air is set by airOf()
  lsine: { bus: DRY, src: `{ var env = EnvGen.kr(Env.adsr(\\att.kr(0.005), 0.3, 0.8, \\rel.kr(1)), \\gate.kr(1), doneAction: 2);
var g = Lag.kr(\\pulse.kr(0), 2);
var ph = (LFSaw.ar(Lag.kr(\\prate.kr(0.5), 2.5) * (1 + (LFNoise2.kr(0.05 + (g * 0.4)) * (0.08 + (g * 0.3)))), \\pphase.kr(0)) + 1) * 0.5;
var swell = (((ph * 6.2832).sin * -1) + 1) * 0.5;
var hard = swell.squared.squared;
var chop = (1 - g) + (g * ((swell * (1 - (g * g))) + (hard.squared * g * g)));
var inpulse = (1 - g) + (g * swell);
var hop = Lag.kr(\\hop.kr(0), 0.05);
var sag = Lag.kr(\\sag.kr(0), 1) * inpulse;
var shim = Lag.kr(\\shim.kr(0), 0.8) * inpulse;
var smear = Lag.kr(\\smear.kr(0), 0.3) * inpulse;
var trem = Lag.kr(\\trem.kr(0), 0.1);
var drop = Lag.kr(\\drop.kr(0), 0.1);
var fold = Lag.kr(\\fold.kr(0), 0.3);
var n = Lag.kr(\\noise.kr(0), 0.2) * inpulse;
var step = TRand.kr(0, 1, Dust.kr(4 + (hop * 16))) * (12 * hop);
var jump = (60 + (step - (step % 1))).midicps / 261.6256;
var up1 = Lag.kr(\\up1.kr(0), 0.5), up2 = Lag.kr(\\up2.kr(0), 0.5), dn1 = Lag.kr(\\dn1.kr(0), 0.5), dn2 = Lag.kr(\\dn2.kr(0), 0.5);
var wob = 1 + (LFNoise2.kr(0.15 + (smear * 2)) * (0.003 + (0.025 * smear)));
var f = \\freq.kr(220) * jump * wob;
var rq = 0.04 + (smear * 0.3);
var air = BPF.ar(WhiteNoise.ar, f, rq) * \\air.kr(20) * (0.05 / rq).sqrt;
var tone = ((SinOsc.ar(f) + (SinOsc.ar(f * 2) * (up1 * 0.55)) + (SinOsc.ar(f * 4) * (up2 * 0.35)) + (SinOsc.ar(f * 0.5) * (dn1 * 0.8)) + (SinOsc.ar(f * 0.25) * (dn2 * 0.7))) * (1 - n)) + (air * n) + (SinOsc.ar(f * 2) * (shim * 0.6)) + (SinOsc.ar(f * 3) * (shim * 0.4)) + (SinOsc.ar(f * 0.5) * (fold * 0.9));
var flutter = 1 - (trem * 0.8 * ((SinOsc.kr(9 + (LFNoise2.kr(0.5) * 3)) + 1) * 0.5));
var cut = (TRand.kr(0, 1, Dust.kr(2 + (drop * 18))) + 0.1) - (drop * 0.85);
var open = Lag.kr(((cut + cut.abs) * 30).tanh, 0.006);
var lp = 16000 * ((f * (0.6 + ((1 - sag) * 8.9) + (shim * 4))) / 16000).tanh;
Pan2.ar(LPF.ar(tone, lp) * chop * flutter * open * env * \\amp.kr(0.2), \\pan.kr(0)) }` },
  // the recording, round an 8 s ring the grain layers read. freeze 1 stops the writing and parks it on the last frame,
  // which the running ring never writes, so what is held stays whole
  lring: { bus: 30, src: `{ var buf = \\buf.kr(${BUF});
var input = Mix(In.ar(2, 2)) * 0.5;
var hold = \\freeze.kr(0);
var last = BufFrames.kr(buf) - 1;
var run = Phasor.ar(0, 1 - hold, 0, last);
BufWr.ar(input, buf, (run * (1 - hold)) + (last * hold));
input }` },
  // one layer of grains: a cloud from anywhere in the part of the ring written so far (fill, 0 to 1), at the key's rate, with the same envelope as a sine
  lgrain: { bus: DRY, src: `{ var env = EnvGen.kr(Env.adsr(\\att.kr(0.005), 0.3, 0.8, \\rel.kr(1)), \\gate.kr(1), doneAction: 2);
var trig = Dust.ar(\\density.kr(24));
var spread = \\spread.kr(0.5);
var g = GrainBuf.ar(2, trig, \\size.kr(0.18), \\buf.kr(${BUF}), \\rate.kr(1), TRand.ar(0, 1, trig) * \\fill.kr(1), 2, TRand.ar(spread.neg, spread, trig) + \\pan.kr(0));
g * env * \\amp.kr(0.25) }` },
  // one long voice through the ring: 0.5 s grains, four at once, at the recording's own pitch, read from a head moving
  // at `speed` times the writing (backwards below 0) over the part written so far. No BufRd here, so grains it is
  lhead: { bus: DRY, src: `{ var env = EnvGen.kr(Env.adsr(2, 0.3, 1, \\rel.kr(3)), \\gate.kr(1), doneAction: 2);
var buf = \\buf.kr(${BUF});
var head = Phasor.ar(0, Lag.kr(\\speed.kr(0.5), 0.5) / BufFrames.kr(buf), 0, 1) * \\fill.kr(1);
var g = GrainBuf.ar(2, Impulse.ar(8), 0.5, buf, 1, head, 2, LFNoise1.kr(0.2) * 0.4);
g * env * \\amp.kr(0.3) }` },
  // two echoes, 4.3 s and 6.7 s at rest, one each side, darkened; their length glides. feedback sends what leaves back
  // into both: its gain stays under 0.7 (the tanh) whatever is sent, and the limiter is inside the loop
  lecho: { bus: WET, src: `{ var t = Lag.kr(\\time.kr(4.3), 4);
var back = LocalIn.ar(2);
var fb = Lag.kr(\\feedback.kr(0), 1).tanh * 0.7;
var eg = Lag.kr(\\pulse.kr(0), 0.4);
var es = ((((LFSaw.ar(Lag.kr(\\prate.kr(0.5), 0.6)) + 1) * 3.1416).sin * -1) + 1) * 0.5;
var duck = (1 - eg) + (eg * es.squared);
var x = LPF.ar((Mix(In.ar(${DRY}, 2)) * 0.5 * duck) + (Mix(back) * 0.5 * fb), Lag.kr(\\tone.kr(3000), 1.5));
var l = In.ar(${DRY}, 1) + CombC.ar(x, 9, t, Lag.kr(\\decay.kr(17), 1));
var r = In.ar(${DRY + 1}, 1) + CombC.ar(x, 14, t * 1.5581, Lag.kr(\\decay.kr(17), 1));
var o = Limiter.ar([l, r], 0.8, 0.01);
LocalOut.ar(LeakDC.ar(o));
o }` },
  // the room after the echoes; mix 0 is dry, where it rests
  lspace: { bus: 0, src: `{ var mix = Lag.kr(\\mix.kr(0), 0.5);
var v = FreeVerb2.ar(In.ar(${WET}, 1), In.ar(${WET + 1}, 1), mix, Lag.kr(\\room.kr(0.4), 0.5), 0.5);
Limiter.ar(v, 0.8, 0.01) }` },
};
export const ECHO_ID = 2099, SPACE_ID = 2100;

/** Grain size in seconds and grains a second from a 0 to 100 knob; 50 is 0.18 s and 24, where Seaside's granulator was best. */
/** The noise band's gain at `f` Hz: white noise (RMS 0.577) through a band 0.05 x f wide of 24 kHz, brought to a sine's RMS. */
export const airOf = (f) => 0.707 / (0.577 * Math.sqrt((f * 0.05) / 24000));
export const grainSize = (v) => 0.18 * 2 ** ((v - 50) / 25);
export const grainDensity = (v) => 24 * 2 ** ((v - 50) / 33);
/** The room's mix and size from a 0 to 100 knob: 0 is dry, as the page sounded before it had one. */
export const roomOf = (v) => ({ mix: 0.45 * v / 100, room: 0.4 + 0.55 * v / 100 });
/** The echoes' feedback from a 0 to 100 knob; lecho's tanh keeps the gain under 0.7 whatever this sends. */
export const feedbackOf = (v) => 1.5 * v / 100;

/** scsynth up on `ctx` with `input` as its input (a recording goes in there), every program loaded, the ring allocated
 *  and started, the echoes at the tail and the room after them. */
export async function bootLayerVoices({ ctx, input, log = () => {} }) {
  const sc = await bootScsynth({ audioContext: ctx, input, log });
  const alloc = await sc.sendAndWait((m) => (m[0] === '/done' || m[0] === '/fail') && (m[1] === '/b_alloc' || m[1] === '/b_allocPtr'), 5000, '/b_alloc', BUF, RING_S * ctx.sampleRate, 1);
  if (!alloc || alloc[0] !== '/done') log('the ring buffer was not allocated', 'bad');
  for (const [name, p] of Object.entries(PROGRAMS)) {
    const r = compile(p.src, { name, bus: p.bus });
    if (!r.ok) { log(`${name} did not compile: ${r.message}`, 'bad'); continue; }
    const done = await sc.sendAndWait((m) => (m[0] === '/done' && m[1] === '/d_recv') || m[0] === '/fail', 5000, '/d_recv', r.bytes);
    if (!done || done[0] !== '/done') log(`${name} was not taken: ${done?.[2] || 'no answer'}`, 'bad');
  }
  sc.send('/s_new', 'lring', RING_ID, 0, 0);
  sc.send('/s_new', 'lecho', ECHO_ID, 1, 0);
  sc.send('/s_new', 'lspace', SPACE_ID, 3, ECHO_ID);
  return sc;
}
