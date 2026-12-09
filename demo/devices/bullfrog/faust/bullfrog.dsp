// demo/devices/bullfrog/faust/bullfrog.dsp: the whole Bullfrog as one Faust program, a port of the SuperCollider
// engine (../engine/sections.mjs, whose GUESSES list holds every number here that is not from the manual).
// 1.0 is 1 V. Every cable is one sample: all sources are fed back together through one `~`.
// A jack input is a control holding the index of the source it reads (bullfrog-faust.mjs SOURCES), its normal the
// default, so a cable is a control change and never a recompile. Controls are named by bullfrog.mjs ids.
// The program's eight audio inputs are NET 1 to 8, voltages from the network (voltergeist), sources 29 to 36.

declare name "bullfrog";
import("stdfaust.lib");

// The sources, in the order of busMap(desc, { base: 0 }) in ../engine/engine.mjs, plus `supply` last.
//  0 silent  1 gatesum  2 vcosine  3 vcopulse  4 noisegen  5 midinote  6 midigate  7 modwheel  8 manualgate
//  9 voicecard  10 div2  11 div4  12 div8  13 div16  14 vcfout  15 mixout  16 sineout  17 pulseout  18 noiseout
//  19 dryout  20 wetout  21 eg1out  22 bpout  23 eg2out  24 eg2bp  25 shpulse  26 shout  27 audioout  28 phones
// then the inputs, not fed back: 29 net1  30 net2  31 net3  32 net4  33 net5  34 net6  35 net7  36 net8
NF = 29;      // sources fed back through the `~`
NS = NF + 8;  // and the eight network inputs after them, so no older index moves

// Seams for the studio's quirks (plan-bullfrog-sound.md §6b), all 0 until measured, so the compiler drops them.
FEED_VCF = 0.0;     // cutoff CV leaking into VCF OUT, volts per volt
FEED_VCA = 0.0;     // VCA control leaking into the VCA's output, volts per unit of gain
SUPPLY_PITCH = 0.0; // octaves the VCO moves per volt of load on the shared supply

// ── helpers ──
lag(t) = si.smooth(ba.tau2pole(t / 6.9078));                   // SC Lag: t is the 60 dB time
knob(s) = s : lag(0.02);
pow2(x) = pow(2.0, x);
clip(lo, hi) = max(lo) : min(hi);
pole(t) = exp(log(0.001) / (max(t, 1e-6) * ma.SR));            // SC LagUD coefficient for a 60 dB time
schmidt(lo, hi, x) = (\(s).(select2(s, x > hi, x >= lo))) ~ _;  // SC Schmidt: high above hi, low below lo
rising(t) = (t > 0) & (t' <= 0);
toggle(t) = (\(s).(select2(rising(t), s, 1 - s))) ~ _;         // SC ToggleFF
latch(t, x) = x * s : + ~ *(1 - s) with { s = rising(t); };     // SC Latch
phasor(f) = (+(f / ma.SR) : ma.frac) ~ _;

// PolyBLEP step correction at phase t of a wrap, dt the phase increment.
blep(dt, t) = ba.if(t < dt, 2 * a - a * a - 1, ba.if(t > 1 - dt, b * b + 2 * b + 1, 0))
with { a = t / dt; b = (t - 1) / dt; };

// The nonlinear ladder from rig/bullfrog/faust-test/dsp/nlLadder.dsp: moogLadder's TPT with tanh on the ladder
// input. Drive and resonance share that tanh, so passband loss and self oscillation come from the loop itself.
ladder(fc, k, x) = loop ~ si.bus(4) : (!, !, !, !, _)
with {
  loop(s1, s2, s3, s4) = v1 + lp1, v2 + lp2, v3 + lp3, v4 + lp4, lp4
  with {
    w = tan(ma.PI * fc / ma.SR);
    g = w / (1.0 + w);
    G = g * g * g * g;
    S = g*g*g*(s1*(1-g)) + g*g*(s2*(1-g)) + g*(s3*(1-g)) + (s4*(1-g));
    u = ma.tanh((x - k * S) / (1.0 + k * G));
    v1 = g * (u - s1);   lp1 = v1 + s1;
    v2 = g * (lp1 - s2); lp2 = v2 + s2;
    v3 = g * (lp2 - s3); lp3 = v3 + s3;
    v4 = g * (lp3 - s4); lp4 = v4 + s4;
  };
};

// ── the instrument: last sample's sources in, this sample's sources out, then the speaker pair ──
core(silent, gatesum, vcosine, vcopulse, noisegen, midinote, midigate, modwheel, manualgate, voicecard,
     div2, div4, div8, div16, vcfout, mixout, sineout, pulseout, noiseout, dryout, wetout,
     eg1out, bpout, eg2out, eg2bp, shpulse, shout, audioout, phones, supply, net1, net2, net3, net4, net5, net6, net7, net8) =
  0, GATESUM, VCOSINE, VCOPULSE, NOISEGEN, MIDINOTE, MIDIGATE, MODWHEEL, MANUALGATE, 0,
  DIV2, DIV4, DIV8, DIV16, VCFOUT, MIXOUT, SINEOUT, PULSEOUT, NOISEOUT, DRYOUT, WETOUT,
  EG1OUT, BPOUT, EG2OUT, EG2BP, SHPULSE, SHOUT, AUDIOOUT, PHONES, SUPPLY,
  SPEAKER, SPEAKER
with {
  S = silent, gatesum, vcosine, vcopulse, noisegen, midinote, midigate, modwheel, manualgate, voicecard,
      div2, div4, div8, div16, vcfout, mixout, sineout, pulseout, noiseout, dryout, wetout,
      eg1out, bpout, eg2out, eg2bp, shpulse, shout, audioout, phones, net1, net2, net3, net4, net5, net6, net7, net8;
  // An input jack: the source whose index the control holds.
  jack(i) = S : ba.selectn(NS, i);

  // MIDI to CV and the back panel (bf_midi). bend arrives in semitones.
  note = nentry("note", 60, 0, 127, 1);
  gate = nentry("gate", 0, 0, 1, 1);
  manual = nentry("manual", 0, 0, 1, 1);
  bend = hslider("bend", 0, -24, 24, 0.0001);
  wheel = hslider("wheel", 0, 0, 1, 0.0001);
  MIDINOTE = jack(nentry("cvin", 0, 0, NS - 1, 1)) + ((note - 60) + bend) / 12;
  MIDIGATE = gate * 5;
  MANUALGATE = manual * 5;
  MODWHEEL = wheel * 5;
  GATESUM = jack(nentry("gatein", 0, 0, NS - 1, 1)) + (gate + manual) * 5;

  // VCO (bf_vco): one phase for both waves; the sine is sin(skewed triangle), the pulse is PolyBLEP.
  tune = knob(hslider("tune", 261.63, 20, 10000, 0.0001));
  shape = knob(hslider("shape", 0.5, 0.1, 0.9, 0.0001));
  shapecv = knob(hslider("shapecv", 0, 0, 1, 0.0001));
  fmamt = knob(hslider("fmamt", 0, 0, 1, 0.0001));
  // Held noise through two one poles: no.lfnoiseN(2, 0.2) is a float32 Butterworth at 0.2 Hz that went NaN in 11 s.
  drift = no.lfnoise0(0.2) : si.smooth(dp) : si.smooth(dp) : *(3 / 1200) with { dp = exp(-2 * ma.PI * 0.2 / ma.SR); };
  volts = jack(nentry("voct", 0, 0, NS - 1, 1)) + MIDINOTE + jack(nentry("fmin", 0, 0, NS - 1, 1)) * fmamt + drift + supply * SUPPLY_PITCH;
  freq = tune * pow2(volts) : clip(0.01, 20000);
  skew = shape + jack(nentry("shcv", 0, 0, NS - 1, 1)) * shapecv * 0.1 : clip(0.05, 0.95);
  width = shape + jack(nentry("pwmcv", 0, 0, NS - 1, 1)) * shapecv * 0.1 : clip(0.1, 0.9);
  p = phasor(freq);
  dt = freq / ma.SR;
  tri = 2 * ba.if(p < skew, p / skew, (1 - p) / (1 - skew)) - 1;
  VCOSINE = sin(tri * ma.PI / 2) * 5;
  // +1 then -1, DC removed as SC's Pulse does (difference of saws), so +-5 V at a square.
  naive = ba.if(p < width, 1, -1) + blep(dt, p) - blep(dt, ma.frac(p - width + 1));
  VCOPULSE = (naive - (2 * width - 1)) * 5;

  NOISEGEN = no.noise * 4.33;

  // MIXER (bf_mix)
  a = jack(nentry("in1", 2, 0, NS - 1, 1)) * knob(hslider("sinelvl", 0.7, 0, 1, 0.0001));
  pl = jack(nentry("in2", 3, 0, NS - 1, 1)) * knob(hslider("pulselvl", 0, 0, 1, 0.0001));
  n = jack(nentry("in3", 4, 0, NS - 1, 1)) * knob(hslider("noiselvl", 0, 0, 1, 0.0001));
  SINEOUT = a;
  PULSEOUT = pl;
  NOISEOUT = n;
  MIXOUT = ma.tanh((a + pl + n) * 0.1) * 10;

  // VCF (bf_vcf). The input enters the ladder at 1/5, so its tanh is SC's 5 tanh(in / 5) drive; 1e-7 is the
  // circuit's own noise, without which a ladder past threshold with nothing in would never start.
  cv = jack(nentry("vcfcv1", 0, 0, NS - 1, 1)) * knob(hslider("cv1lvl", 0, 0, 1, 0.0001)) + jack(nentry("vcfcv2", 0, 0, NS - 1, 1)) + MODWHEEL;
  fc = 20 * pow2(knob(hslider("cutoff", 1, 0, 1, 0.0001)) * 9.9658 + cv) : clip(10, 18000);
  k = knob(hslider("reso", 0, 0, 1, 0.0001)) * (4 / 0.7);
  y = ladder(fc, k, jack(nentry("vcfin", 9, 0, NS - 1, 1)) / 5 + no.noise * 1e-7) * 5 * (1 + k * 0.25);
  VCFOUT = ma.tanh(y * 0.2) * 5 + cv * FEED_VCF;

  // VCA and delay (bf_vca). The loop is DELAY TIME exactly: the feedback's one sample is taken off the line.
  g = knob(hslider("vcaoffset", 0, 0, 1, 0.0001)) + jack(nentry("vcacv1", 0, 0, NS - 1, 1)) * knob(hslider("vcacv1lvl", 0, 0, 1, 0.0001)) * 0.2 + jack(nentry("vcacv2", 0, 0, NS - 1, 1)) * 0.2
    : clip(0, 1);
  amp = (pow2((g * 60 - 60) / 6.0206) - 0.001) / 0.999;
  dry = jack(nentry("vcain", 9, 0, NS - 1, 1)) * amp + g * FEED_VCA;
  dsamp = hslider("time", 150, 30, 340, 0.01) : lag(0.3) : *(0.001 * ma.SR) : -(1);
  fbk = knob(hslider("feedback", 0, 0, 1, 0.0001)) * 1.1;
  loopclip(v) = ma.tanh(v * 0.2) * 5;
  wet = dry : ((+ : de.fdelay3(65536, dsamp)) ~ (fi.lowpass(2, 4000) : loopclip : *(fbk)));
  dw = knob(hslider("drywet", 0, 0, 1, 0.0001));
  WETOUT = wet;
  DRYOUT = dry * (1 - dw) + wet * dw;
  // The load on the shared supply, |DRY OUT| for now. It carries no coefficient: a constant 0 times a looped
  // signal makes 2.89.2 assert (mterm.cpp 542), so the 0 sits on the reading side, SUPPLY_PITCH.
  SUPPLY = abs(dryout);

  // ENV GEN 1 and 2 (bf_eg1, bf_eg2): a one pole approach to 0 or 5 V, LOOP turning at 0.25 V and 4.75 V.
  eg(gin, loop, at, rt) = step ~ _
  with {
    step(prev) = tgt + b * (prev - tgt)
    with {
      gt = schmidt(1, 2, gin);
      top = schmidt(0.25, 4.75, prev);
      tgt = (gt + (1 - gt) * loop * (1 - top)) * 5;
      b = select2(tgt > prev, pole(rt), pole(at));
    };
  };
  egtime(x) = pow2(x * 14.2877) * 0.001;
  EG1OUT = eg(jack(nentry("gate1", 1, 0, NS - 1, 1)), nentry("loop1", 0, 0, 1, 1),
    egtime(knob(hslider("attack1", 0.1, 0, 1, 0.0001)) + jack(nentry("attackcv", 0, 0, NS - 1, 1)) * 0.1),
    egtime(knob(hslider("release1", 0.3, 0, 1, 0.0001)) + jack(nentry("releasecv", 0, 0, NS - 1, 1)) * 0.1));
  BPOUT = EG1OUT - 2.5;
  EG2OUT = eg(jack(nentry("gate2", 1, 0, NS - 1, 1)), nentry("loop2", 0, 0, 1, 1), egtime(knob(hslider("attack2", 0.1, 0, 1, 0.0001))), egtime(knob(hslider("release2", 0.3, 0, 1, 0.0001))));
  EG2BP = EG2OUT - 2.5;

  // SAMPLE&HOLD (bf_sh): GATED samples on the gate sum, PULSE OUT stays the free clock.
  clock = phasor(0.1 * pow2(knob(hslider("rate", 0.5, 0, 1, 0.0001)) * 9)) < 0.5;
  gated = nentry("gated", 0, 0, 1, 1);
  trig = clock * (1 - gated) + schmidt(1, 2, gatesum) * gated;
  SHOUT = latch(trig, jack(nentry("shcvin", 0, 0, NS - 1, 1)));
  SHPULSE = clock * 5;

  // DIVIDER (bf_div)
  dv = schmidt(2.9, 3.1, jack(nentry("divin", 0, 0, NS - 1, 1)));
  t2 = toggle(dv);
  t4 = toggle(t2);
  t8 = toggle(t4);
  t16 = toggle(t8);
  DIV2 = t2 * 5;
  DIV4 = t4 * 5;
  DIV8 = t8 * 5;
  DIV16 = t16 * 5;

  // The back's outputs and the speaker (bf_out).
  x = DRYOUT * knob(hslider("volume", 0.7, 0, 1, 0.0001));
  AUDIOOUT = x;
  PHONES = x;
  SPEAKER = x * 0.2;
};

// The `~` feeds core's first NF + 1 inputs; its last eight are left over and become the program's inputs, NET 1 to 8.
process = core ~ si.bus(NF + 1) : (si.block(NF + 1), _, _);
