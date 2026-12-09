// demo/devices/bullfrog/engine/sections.mjs: the Bullfrog as SuperCollider program text, one SynthDef per section
// (plans/plan-panel-abstraction.md §6, plans/plan-bullfrog-sound.md §2). Compiled by demo/shell/sclang-lite.mjs with
// { outs: true }. Every control is named by its id in bullfrog.mjs; an input or output jack's control holds a bus.
// 1.0 on a bus is 1 V. sclang-lite has no operator precedence, so every expression is bracketed left to right.

/**
 * Every number in the programs that is not from the manual, with what the studio visit measures to replace it
 * (plans/plan-bullfrog-sound.md §4 and §6.4, the block named). `at` is where it sits in the text below.
 */
export const GUESSES = [
  { at: 'all', what: 'audio outputs swing +-5 V, gates and pulses are 0 to 5 V', measure: 'voltmeter on each output, §6.2; levels are "not stated anywhere"' },
  { at: 'midi', what: 'MIDI note 60 is 0 V, so TUNE is the pitch of middle C', measure: 'block V, the anchor note' },
  { at: 'midi', what: 'pitch wheel range +-2 semitones', measure: 'block V, bend' },
  { at: 'midi', what: 'mod wheel 0 to 127 is 0 to 5 V into the cutoff', measure: 'block F, self oscillation stepped by CC 1' },
  { at: 'midi', what: 'back CV IN is summed with MIDI note and front 1V/OCT', measure: 'the GP8413 on visit 2; "combines" is null in the description' },
  { at: 'midi', what: 'GATE 1 and 2 normal is the SUM of MANUAL GATE, GATE IN and MIDI gate, and a plug breaks it', measure: 'block E: patch a gate and press MANUAL GATE' },
  { at: 'vco', what: 'SHAPE bends the sine as sin(skewed triangle), skew = SHAPE, not a captured sharkfin', measure: 'block S, 11 marked SHAPE positions, to become VOsc tables' },
  { at: 'vco', what: 'SINE SH CV and PWM CV move the shape 0.1 per volt at full SHAPE CV', measure: 'GP8413 into each, visit 2' },
  { at: 'vco', what: 'FM IN is exponential, 1 octave per volt at full FM', measure: 'EG 2 into FM IN with marked FM, or the DAC; §2.1' },
  { at: 'vco', what: 'drift 3 cents by LFNoise2 at 0.2 Hz', measure: 'block R repeated four times' },
  { at: 'vco', what: 'Pulse is band limited with no edge slew and no output coupling', measure: 'block S on PULSE OUT, the OnePole and LeakDC fit' },
  { at: 'noise', what: 'flat white noise, 2.5 V rms', measure: 'block N, third octave spectrum and level' },
  { at: 'mix', what: 'level knobs are linear; the sum soft clips as 10 tanh(sum / 10)', measure: 'block N, 5 marks per knob and the all three at full take' },
  { at: 'vcf', what: 'CUTOFF 0 to 1 is 20 Hz to 20 kHz exponential, plus 1 V/oct from CV1, CV2 and the mod wheel', measure: 'block F, 5 cutoff marks; 1V/oct needs visit 2' },
  { at: 'vcf', what: 'CV1 LVL scales CV1 0 to 1', measure: 'visit 2' },
  { at: 'vcf', what: 'RESONANCE reaches MoogFF gain 3.9 at about 2 PM (0.68 of travel), linear below, held there because at 4 an input onset rings at the cutoff without decaying', measure: 'block F, 4 resonance marks and self oscillation' },
  { at: 'vcf', what: 'input drive 5 tanh(in / 5), output compensation 1 + gain / 4', measure: 'block F, passband loss against resonance and the sweep at two levels' },
  { at: 'vcf', what: 'self oscillation is a 4 V sine at the cutoff, faded in from 2 PM (0.7) to 3 PM (0.8) and added to the filter output, because MoogFF holds its gain at 4 and never self oscillates (measured: gain 5 sits at the noise floor like gain 4)', measure: 'block F, level and frequency per CC 1 step; if it fails, the OTA cascade of §2.4 step 2' },
  { at: 'vcf', what: 'the ring is ducked by the input: a follower of |in| (5 ms up, 100 ms down) takes 0.18 per volt off it, floor 0.1 (-20 dB), and it goes through the output tanh with the filtered input', measure: 'block F with the p.39 patch 2: resonance past 3 PM, the self oscillation taken with nothing in VCF AUDIO IN and again with MIX OUT patched in, the level at the cutoff compared' },
  { at: 'vca', what: 'OFFSET plus CV1 x LVL / 5 plus CV2 / 5 is a 0 to 1 control, 60 dB exponential law with the floor at 0', measure: 'block E, the VCA law take' },
  { at: 'vca', what: 'no bleed when closed', measure: 'block E, OFFSET full CCW with a loud input' },
  { at: 'vca', what: 'the delay loop is one block (128 samples at 48 kHz) longer than DELAY TIME; 2.67 ms is taken off', measure: 'block D, click onsets at 6 marks' },
  { at: 'vca', what: 'FEEDBACK 0 to 1 is loop gain 0 to 1.1, so full CW runs away', measure: 'block D, dB lost per repeat at 4 marks, the runaway' },
  { at: 'vca', what: 'loop low pass 4 kHz at every delay time, loop clips as 5 tanh(x / 5)', measure: 'block D, the 5th repeat corner per time (a PT2399 darkens as time grows)' },
  { at: 'vca', what: 'DELAY TIME glides with a 0.3 s lag', measure: 'block D, the hand turn, by ear only' },
  { at: 'eg', what: 'ATTACK and RELEASE 0 to 1 are 1 ms to 20 s exponential, as LagUD 60 dB times', measure: 'block E, 5 x 5 marks, time constants' },
  { at: 'eg', what: 'the curve is a one pole approach (RC), LOOP turns at 0.25 V and 4.75 V', measure: 'block E, curve residual and loop period' },
  { at: 'eg', what: 'gate threshold: high above 2 V, low below 1 V', measure: 'not on MIDI; the DAC on visit 2 ("threshold: null")' },
  { at: 'eg', what: 'ATTACK CV and RELEASE CV add 0.1 of knob travel per volt', measure: 'the DAC on visit 2' },
  { at: 'sh', what: 'RATE 0 to 1 is 0.1 Hz to 51 Hz exponential, square clock', measure: 'block H, 5 RATE marks' },
  { at: 'sh', what: 'GATED samples on the same gate sum as the envelopes; PULSE OUT stays the free clock', measure: 'block H' },
  { at: 'sh', what: 'no droop during the hold', measure: 'block H, droop over a slow hold' },
  { at: 'div', what: 'advances above 3.1 V, rearms below 2.9 V; outputs are 0 to 5 V squares', measure: 'block H, divider at 4 pitches' },
  { at: 'out', what: 'AUDIO OUT and PHONES are DRY OUT times VOLUME; the speaker is AUDIO OUT / 5', measure: 'calibration sine at AUDIO OUT, §6.2' },
];

// 2^x written with what the subset has: midicps(12x + 69) / 440. Pass a bracketed expression.
const pow2 = (x) => `((${x} * 12) + 69).midicps * (1 / 440)`;

/**
 * The program text of each section, by SynthDef name. `b` is the bus of every signal, out jack and normal
 * (engine.mjs `busMap`), baked in as each control's default so normalling holds even before an n_set.
 */
export const PROGRAMS = {
  // The hidden MIDI to CV stage and the back panel's inputs.
  bf_midi: (b) => `{
  var note = \\note.kr(60);
  var gate = \\gate.kr(0);
  var bend = \\bend.kr(0);
  var wheel = \\wheel.kr(0);
  var manual = \\manual.kr(0);
  var cv = InFeedback.ar(\\cvin.kr(${b.silent}));
  var gin = InFeedback.ar(\\gatein.kr(${b.silent}));
  Out.ar(\\midinote.kr(${b.midinote}), cv + (((note - 60) + bend) * (1 / 12)));
  Out.ar(\\midigate.kr(${b.midigate}), K2A.ar(gate * 5));
  Out.ar(\\manualgate.kr(${b.manualgate}), K2A.ar(manual * 5));
  Out.ar(\\modwheel.kr(${b.modwheel}), K2A.ar(wheel * 5));
  Out.ar(\\gatesum.kr(${b.gatesum}), gin + ((gate + manual) * 5))
}`,

  bf_vco: (b) => `{
  var tune = \\tune.kr(261.63, 0.02);
  var shape = \\shape.kr(0.5, 0.02);
  var shapecv = \\shapecv.kr(0, 0.02);
  var fmamt = \\fmamt.kr(0, 0.02);
  var volts = InFeedback.ar(\\voct.kr(${b.silent})) + InFeedback.ar(\\midinote.kr(${b.midinote}));
  var fm = InFeedback.ar(\\fmin.kr(${b.silent})) * fmamt;
  var drift = LFNoise2.kr(0.2) * (3 / 1200);
  var freq = ${pow2('(volts + fm + drift)')} * tune;
  var skew = Clip.ar(shape + ((InFeedback.ar(\\shcv.kr(${b.silent})) * shapecv) * 0.1), 0.05, 0.95);
  var width = Clip.ar(shape + ((InFeedback.ar(\\pwmcv.kr(${b.silent})) * shapecv) * 0.1), 0.1, 0.9);
  Out.ar(\\vcosine.kr(${b.vcosine}), (VarSaw.ar(freq, 0, skew) * 0.5pi).sin * 5);
  // Pulse.ar swings +-0.5 (measured), so 10 makes +-5 V; at +-2.5 V the divider never reached its 3 V.
  Out.ar(\\vcopulse.kr(${b.vcopulse}), Pulse.ar(freq, width) * 10)
}`,

  bf_noise: (b) => `{
  Out.ar(\\noisegen.kr(${b.noisegen}), WhiteNoise.ar * 4.33)
}`,

  bf_mix: (b) => `{
  var a = InFeedback.ar(\\in1.kr(${b.vcosine})) * \\sinelvl.kr(0, 0.02);
  var p = InFeedback.ar(\\in2.kr(${b.vcopulse})) * \\pulselvl.kr(0, 0.02);
  var n = InFeedback.ar(\\in3.kr(${b.noisegen})) * \\noiselvl.kr(0, 0.02);
  Out.ar(\\sineout.kr(${b.sineout}), a);
  Out.ar(\\pulseout.kr(${b.pulseout}), p);
  Out.ar(\\noiseout.kr(${b.noiseout}), n);
  Out.ar(\\mixout.kr(${b.mixout}), ((a + p + n) * 0.1).tanh * 10)
}`,

  bf_vcf: (b) => `{
  var in = InFeedback.ar(\\vcfin.kr(${b.voicecard}));
  var cv = (InFeedback.ar(\\vcfcv1.kr(${b.silent})) * \\cv1lvl.kr(0, 0.02)) + InFeedback.ar(\\vcfcv2.kr(${b.silent})) + InFeedback.ar(\\modwheel.kr(${b.modwheel}));
  var freq = Clip.ar(${pow2('((\\cutoff.kr(1, 0.02) * 9.9658) + cv)')} * 20, 10, 18000);
  // Held under 4: at exactly 4 MoogFF is marginal and an input's onset rings at the cutoff for ever (measured).
  var k = Clip.kr(\\reso.kr(0, 0.02) * (4 / 0.7), 0, 3.9);
  var y = MoogFF.ar((in * 0.2).tanh * 5, freq, k) * (1 + (k * 0.25));
  // MoogFF holds its gain at 4 and never rings on its own (measured), so the ring is added, ducked by the input.
  var level = LagUD.ar(in.abs, 0.005, 0.1);
  var duck = Clip.ar(1 - (level * 0.18), 0.1, 1);
  var ring = SinOsc.ar(freq) * (Clip.kr((\\reso.kr(0, 0.02) - 0.7) * 10, 0, 1) * 4) * duck;
  Out.ar(\\vcfout.kr(${b.vcfout}), ((y + ring) * 0.2).tanh * 5)
}`,

  bf_vca: (b) => `{
  var in = InFeedback.ar(\\vcain.kr(${b.voicecard}));
  var c1 = (InFeedback.ar(\\vcacv1.kr(${b.silent})) * \\vcacv1lvl.kr(0, 0.02)) * 0.2;
  var c2 = InFeedback.ar(\\vcacv2.kr(${b.silent})) * 0.2;
  var g = Clip.ar(\\vcaoffset.kr(0, 0.02) + c1 + c2, 0, 1);
  var amp = (${pow2('((g * 60) - 60) * (1 / 6.0206)')} - 0.001) * (1 / 0.999);
  var dry = in * amp;
  var fb = LocalIn.ar(1);
  var t = (\\time.kr(150, 0.3) * 0.001) - 0.00267;
  var wet = DelayC.ar(dry + (fb * (\\feedback.kr(0, 0.02) * 1.1)), 0.35, t);
  var dw = \\drywet.kr(0, 0.02);
  LocalOut.ar((LPF.ar(wet, 4000) * 0.2).tanh * 5);
  Out.ar(\\wetout.kr(${b.wetout}), wet);
  Out.ar(\\dryout.kr(${b.dryout}), (dry * (1 - dw)) + (wet * dw))
}`,

  // Two envelopes from one text; only EG 1 has the time CVs (p.53).
  bf_eg1: (b) => eg(b, 1),
  bf_eg2: (b) => eg(b, 2),

  bf_sh: (b) => `{
  var clock = LFPulse.ar(${pow2('(\\rate.kr(0.5, 0.02) * 9)')} * 0.1, 0, 0.5);
  var gated = \\gated.kr(0);
  var gate = Schmidt.ar(InFeedback.ar(\\gatesum.kr(${b.gatesum})), 1, 2);
  var trig = (clock * (1 - gated)) + (gate * gated);
  Out.ar(\\shout.kr(${b.shout}), Latch.ar(InFeedback.ar(\\shcvin.kr(${b.silent})), trig));
  Out.ar(\\shpulse.kr(${b.shpulse}), clock * 5)
}`,

  bf_div: (b) => `{
  var t = Schmidt.ar(InFeedback.ar(\\divin.kr(${b.silent})), 2.9, 3.1);
  var d2 = ToggleFF.ar(t);
  var d4 = ToggleFF.ar(d2);
  var d8 = ToggleFF.ar(d4);
  var d16 = ToggleFF.ar(d8);
  Out.ar(\\div2.kr(${b.div2}), d2 * 5);
  Out.ar(\\div4.kr(${b.div4}), d4 * 5);
  Out.ar(\\div8.kr(${b.div8}), d8 * 5);
  Out.ar(\\div16.kr(${b.div16}), d16 * 5)
}`,

  // The back's outputs and the speaker. `speaker` is the engine's hardware bus, not a jack.
  bf_out: (b) => `{
  var x = InFeedback.ar(\\dryout.kr(${b.dryout})) * \\volume.kr(0.7, 0.02);
  Out.ar(\\audioout.kr(${b.audioout}), x);
  Out.ar(\\phones.kr(${b.phones}), x);
  Out.ar(\\speaker.kr(0), [x * 0.2, x * 0.2])
}`,
};

function eg(b, n) {
  const one = n === 1;
  const cv = (id) => (one ? ` + (InFeedback.ar(\\${id}.kr(${b.silent})) * 0.1)` : '');
  const bp = one ? 'bpout' : 'eg2bp';
  return `{
  var gate = Schmidt.ar(InFeedback.ar(\\gate${n}.kr(${b.gatesum})), 1, 2);
  var loop = \\loop${n}.kr(0);
  var prev = LocalIn.ar(1);
  var top = Schmidt.ar(prev, 0.25, 4.75);
  var rise = gate + (((1 - gate) * loop) * (1 - top));
  var at = ${pow2(`((\\attack${n}.kr(0.1, 0.02)${cv('attackcv')}) * 14.2877)`)} * 0.001;
  var rt = ${pow2(`((\\release${n}.kr(0.3, 0.02)${cv('releasecv')}) * 14.2877)`)} * 0.001;
  var env = LagUD.ar(rise * 5, at, rt);
  LocalOut.ar(env);
  Out.ar(\\eg${n}out.kr(${b[`eg${n}out`]}), env);
  Out.ar(\\${bp}.kr(${b[bp]}), env - 2.5)
}`;
}

/** Which SynthDef owns each section of the description, in the order the nodes start (writers before readers). */
export const ORDER = ['bf_midi', 'bf_eg1', 'bf_eg2', 'bf_sh', 'bf_vco', 'bf_noise', 'bf_div', 'bf_mix', 'bf_vcf', 'bf_vca', 'bf_out'];
export const OWNER = { div: 'bf_div', vco: 'bf_vco', vcofm: 'bf_vco', vcf: 'bf_vcf', mix: 'bf_mix', vca: 'bf_vca',
  eg1: 'bf_eg1', eg2: 'bf_eg2', sh: 'bf_sh', top: 'bf_out', back: 'bf_midi' };
/** Back panel jacks by owner where the back is split: outputs go to bf_out, inputs to bf_midi. */
export const BACK_OWNER = { audioout: 'bf_out', phones: 'bf_out', cvin: 'bf_midi', gatein: 'bf_midi' };
