// demo/devices/formant/faust/formant.dsp: the Elektor Formant as one Faust program, from the circuits in Elektor's
// book 1 (p.N is the scan's page). 1.0 is 1 V. Every cable is one sample: all sources are fed back through one `~`.
// A jack input is a control holding the index of the source it reads (formant-faust.mjs SOURCES); a knob is the
// pot's rotation 0 to 1 and the circuit's own taper turns it into volts; a switch is the index of its state.
// Every number not cited here is in formant-faust.mjs GUESSES.

declare name "formant";
import("stdfaust.lib");

// SOURCES: silent comout1 comout2 adsr1out adsr2out vcaout lfo1a lfo1b lfo1tri lfo2a lfo2b lfo2tri lfo3a lfo3b lfo3tri noisewhite noisecoloured noiserandom vco1out vco2out vco3out vcfout vcf24out rfmout
NS = 24;

// ── helpers ──
lag(t) = si.smooth(ba.tau2pole(t / 6.9078));
knob(s) = s : lag(0.02);
pow2(x) = pow(2.0, x);
clip(lo, hi) = max(lo) : min(hi);
phasor(f) = (+(f / ma.SR) : ma.frac) ~ _;
blep(dt, t) = ba.if(t < dt, 2 * a - a * a - 1, ba.if(t > 1 - dt, b * b + 2 * b + 1, 0))
with { a = t / dt; b = (t - 1) / dt; };
// A log (audio taper) pot's fraction at rotation x: 9 % at half way.
logpot(x) = (pow(100.0, x) - 1) / 99;
// A linear pot of R ohms from 0 to V volts into an input of Rin: the wiper's own resistance is in series.
potin(x, V, R, Rin) = V * x * Rin / (Rin + R * x * (1 - x));
on(x) = x == 0;  // an ON/OFF switch: state 0 is ON

// The 24 dB VCF (p.52, figure 6 and 7): four OTA one pole TPT sections, each LP or HP (S2, all four together), the Q
// loop from the fourth section's output into the first, the output tap 1 to 4 (S3, 6 to 24 dB).
vcf24core(fc, k, hp, tap, x) = loop ~ si.bus(4) : (!, !, !, !, _)
with {
  loop(s1, s2, s3, s4) = 2 * l1 - s1, 2 * l2 - s2, 2 * l3 - s3, 2 * l4 - s4, ba.selectn(4, tap, y1, y2, y3, y4)
  with {
    g = tan(ma.PI * min(fc, 0.45 * ma.SR) / ma.SR);
    G = g / (1 + g);
    a = select2(hp, G, 1 - G);
    sg = select2(hp, 1 - G, G - 1);
    // y4 = a^4 u + B, solved with the loop closed (zero delay); the OTA's tanh at its 20 V input scale.
    B = a * a * a * sg * s1 + a * a * sg * s2 + a * sg * s3 + sg * s4;
    u = 20.3 * ma.tanh(((x - k * B) / (1 + k * a * a * a * a)) / 20.3);
    y1 = a * u + sg * s1;  l1 = G * u + (1 - G) * s1;
    y2 = a * y1 + sg * s2; l2 = G * y1 + (1 - G) * s2;
    y3 = a * y2 + sg * s3; l3 = G * y2 + (1 - G) * s3;
    y4 = a * y3 + sg * s4; l4 = G * y3 + (1 - G) * s4;
  };
};

// The 12 dB VCF: a two integrator loop (p.44, figure 1) as a TPT state variable filter; returns (hp, bp, lp).
svf(fc, R, x) = loop ~ (_, _) : (!, !, _, _, _)
with {
  loop(s1, s2) = s1n, s2n, hp, bp, lp
  with {
    g = tan(ma.PI * min(fc, 0.45 * ma.SR) / ma.SR);
    hp = (x - (2 * R + g) * s1 - s2) / (1 + 2 * R * g + g * g);
    bp = g * hp + s1;
    lp = g * bp + s2;
    s1n = g * hp + bp;
    s2n = g * bp + lp;
  };
};

// ── the instrument: last sample's sources in, this sample's sources out, then the speaker pair ──
core(silent, comout1, comout2, adsr1out, adsr2out, vcaout, lfo1a, lfo1b, lfo1tri, lfo2a, lfo2b, lfo2tri,
     lfo3a, lfo3b, lfo3tri, noisewhite, noisecoloured, noiserandom, vco1out, vco2out, vco3out, vcfout, vcf24out, rfmout) =
  NEW, OUT, OUT
with {
  NEW = 0, COMOUT, COMOUT, ADSR1, ADSR2, VCAOUT, L1a, L1b, L1t, L2a, L2b, L2t, L3a, L3b, L3t, WHITE, COLOURED, RANDOM,
    V1e, V2e, V3e, VCFOUT, VCF24OUT, RFMOUT;
  // The speaker, or with `probe` above 0 that source's volts (the render tests read jacks through it; the page never sets it).
  pr = nentry("probe", 0, 0, NS - 1, 1);
  OUT = select2(pr > 0, SPEAKER, NEW : ba.selectn(NS, pr));
  S = silent, comout1, comout2, adsr1out, adsr2out, vcaout, lfo1a, lfo1b, lfo1tri, lfo2a, lfo2b, lfo2tri,
      lfo3a, lfo3b, lfo3tri, noisewhite, noisecoloured, noiserandom, vco1out, vco2out, vco3out, vcfout, vcf24out, rfmout;
  jack(i) = S : ba.selectn(NS, i);

  // The keyboard: 0 V at the lowest key and 1 V per octave (p.27), the lowest note held wins (p.13), gate +5 V (p.21).
  note = nentry("note", 60, 0, 127, 1);
  KOV = (note - 36) / 12;
  GATE = nentry("gate", 0, 0, 1, 1) * 5;

  // ── VCO (p.30 to p.42, figures 2a and 2b on p.37 and p.38) ──
  // 15 Hz at 0 V (P8, p.33); KOV or ECV through R9 100k is 1 V per octave; COARSE P1 100k lin from 0 to +15 V
  // through R1 150k; FINE P2 from 0 to 0.149 V (R3 10k, R4 100R off 15 V); FM P3 50k log through R5 47k, about 2 oct/V.
  vco(n) = eos, ios
  with {
    cv = select2(nentry("vco%{n}ecvkov", 1, 0, 1, 1), jack(nentry("vco%{n}ecv", 0, 0, NS - 1, 1)), KOV);
    coarse = potin(knob(hslider("vco%{n}coarse", 0.2381, 0, 1, 0.0001)), 15, 100, 150) * 100 / 150;
    fine = 0.149 * knob(hslider("vco%{n}fine", 0, 0, 1, 0.0001));
    fm = jack(nentry("vco%{n}fm", 0, 0, NS - 1, 1)) * logpot(knob(hslider("vco%{n}fmamt", 0, 0, 1, 0.0001))) * 100 / 47;
    f = 15 * pow2(cv + coarse + fine + fm) : clip(0.5, 20000);
    p = phasor(f);
    dt = f / ma.SR;
    // The CCO's rising ramp, reset at the top; every wave is trimmed to 2.5 V p-p at EOS (p.42).
    saw = (2 * p - 1 - blep(dt, p)) * 1.25;
    // Spaced sawtooth (figure 11): IC5 x5.5 then IC7 x4 pass only the last 1/22 of the ramp, the rest clamped.
    w = 1 / 22;
    sp = max(p - (1 - w), 0) / w - 0.5 * blep(dt, p);
    spaced = (sp - w / 2) * 2.5;
    // Triangle (figure 12): the difference of the two half wave rectified halves of the sawtooth.
    tu = 2 * abs(2 * p - 1) - 1;
    tri = tu * 1.25;
    // Sine (figure 13): the triangle limited by the diode pair D5, D6.
    sine = ma.tanh(1.6 * tu) / ma.tanh(1.6) * 1.25;
    // Square (figure 14): a comparator on the ramp; P5 sets 1 to 99 %, the PWM input through P4 moves it.
    duty = 0.01 + 0.98 * knob(hslider("vco%{n}pw", 0.5, 0, 1, 0.0001))
      + jack(nentry("vco%{n}pwm", 0, 0, NS - 1, 1)) * knob(hslider("vco%{n}pwmamt", 0, 0, 1, 0.0001)) * 0.2 : clip(0.01, 0.99);
    th = 1 - duty;
    sq = ba.if(p >= th, 1, -1) + blep(dt, ma.frac(p - th + 1)) - blep(dt, p) - (2 * duty - 1);
    square = sq * 1.25;
    // The output adder (figure 15): S2 to S6, any together. EOS is the socket; P6 (4k7 log) sets only IOS.
    eos = saw * on(nentry("vco%{n}saw", 0, 0, 1, 1)) + spaced * on(nentry("vco%{n}spaced", 1, 0, 1, 1)) + square * on(nentry("vco%{n}square", 1, 0, 1, 1))
      + tri * on(nentry("vco%{n}tri", 1, 0, 1, 1)) + sine * on(nentry("vco%{n}sine", 1, 0, 1, 1));
    ios = eos * logpot(knob(hslider("vco%{n}lvl", n == 1, 0, 1, 0.0001)));
  };
  V1 = vco(1); V2 = vco(2); V3 = vco(3);
  V1e = V1 : (_, !); V2e = V2 : (_, !); V3e = V3 : (_, !);
  VCOS = (V1 : (!, _)) + (V2 : (!, _)) + (V3 : (!, _));

  // ── ADSR (p.65 to p.69, figure 7): C2 10u charged and discharged through diodes; P1 to P3 1M log ──
  // Attack charges from IC1 (+6 V with the gate) less D2 until IC3 trips at 4.7 V; decay discharges into the
  // sustain level through D4 while the flip-flop is reset; release discharges into IC1's 0 V through D1, which
  // stops at about 0.5 V. In AD mode IC1 sits at +6 V, so there is no release (p.67).
  adsr(n) = (step ~ (_, _)) : (_ + 0.5, !)
  with {
    C = 10e-6;
    ra = 1e6 * logpot(knob(hslider("adsr%{n}a", 0.15, 0, 1, 0.0001))) + 220;
    rd = 1e6 * logpot(knob(hslider("adsr%{n}d", 0.4, 0, 1, 0.0001))) + 1000;
    rr = 1e6 * logpot(knob(hslider("adsr%{n}r", 0.3, 0, 1, 0.0001))) + 1000;
    sus = 0.5 + 4.5 * knob(hslider("adsr%{n}s", 0.6, 0, 1, 0.0001));
    ad = nentry("adsr%{n}mode", 1, 0, 1, 1) == 0;
    gt = GATE > 2.5;
    ic1 = select2(gt | ad, 0, 6);
    trig = gt & (gt' == 0);
    // The state is (v - 0.5, attack flag), so a fresh program rests at the 0.5 V floor.
    step(w, af) = vn - 0.5, an
    with {
      v = w + 0.5;
      a = af | trig;
      ga = (a & (ic1 - 0.6 > v)) / (ra * C);
      gd = ((a == 0) & (v > sus)) / (rd * C);
      gr = (v > ic1 + 0.5) / (rr * C);
      gs = ga + gd + gr;
      vt = (ga * (ic1 - 0.6) + gd * sus + gr * (ic1 + 0.5)) / max(gs, 1e-9);
      vn = select2(gs > 0, v, vt + (v - vt) * exp(0 - gs / ma.SR));
      an = a & (vn < 4.7);
    };
  };
  ADSR1 = adsr(1);
  ADSR2 = adsr(2);
  // Which ADSR feeds what (p.86 figure 5): ADSR 1 the VCF, ADSR 2 the VCA. The 24 dB VCF came later (p.57).
  ENVF = ADSR1;
  ENVA = ADSR2;

  // The filters' exponential converter (p.53, figure 7a): a passive sum into the matched pair, weights relative
  // to KOV's 100k. OCTAVES P1 100k lin from 0 to +15 V through R2 100k; ENV via P2 47k lin and R5 33k;
  // TM via P3 47k lin and R3 47k. 1 V per octave from a floor fixed by P7.
  fcv(sel, ecv, ot, pe, pt, tmin, f0) = f0 * pow2(cv + oct + env + tm)
  with {
    cv = select2(sel, ecv, KOV);
    oct = potin(ot, 15, 100, 100);
    env = ENVF * pe * 100 / (33 + 47 * pe * (1 - pe));
    tm = tmin * pt * 100 / (47 + 47 * pt * (1 - pt));
  };
  fc12 = fcv(nentry("vcfecvkov", 1, 0, 1, 1), jack(nentry("vcfecv", 0, 0, NS - 1, 1)), knob(hslider("vcfoctaves", 0.5, 0, 1, 0.0001)),
    knob(hslider("vcfenv", 0.4, 0, 1, 0.0001)), knob(hslider("vcftmamt", 0, 0, 1, 0.0001)), jack(nentry("vcftm", 0, 0, NS - 1, 1)), 5);
  fc24 = fcv(nentry("vcf24ecvkov", 1, 0, 1, 1), jack(nentry("vcf24ecv", 0, 0, NS - 1, 1)), knob(hslider("vcf24octaves", 0.5, 0, 1, 0.0001)),
    knob(hslider("vcf24env", 0.4, 0, 1, 0.0001)), knob(hslider("vcf24tmamt", 0, 0, 1, 0.0001)), jack(nentry("vcf24tm", 0, 0, NS - 1, 1)), 5);

  // ── VCF 12 dB (p.44 to p.49): the VCOs' IOS and ES in, HP, BP and LP switched onto one output, HP and LP the notch ──
  es12 = jack(nentry("vcfes", 0, 0, NS - 1, 1)) * logpot(knob(hslider("vcfesamt", 0, 0, 1, 0.0001))) * 39 / 12;
  q12 = 0.5 * pow(60.0, knob(hslider("vcfq", 0.2, 0, 1, 0.0001)));
  F12 = svf(fc12, 1 / (2 * q12), VCOS + es12);
  VCFOUT = (F12 : (_ * on(nentry("vcfhp", 1, 0, 1, 1)), _ * on(nentry("vcfbp", 1, 0, 1, 1)), _ * on(nentry("vcflp", 0, 0, 1, 1))) :> _) : ma.tanh(_ / 13.5) * 13.5;
  VCFIOS = VCFOUT * logpot(knob(hslider("vcflvl", 0, 0, 1, 0.0001)));

  // ── VCF 24 dB (p.50 to p.57) ──
  // S4 (p.52): VCOs puts the three VCOs into the 24 dB and adds the 12 dB's IOS at A12 (parallel); the other way
  // feeds the 12 dB's IOS in and inhibits the VCOs (cascade). ES enters A1 through P5 47k log and R10 12k (x 3.25).
  par24 = nentry("vcf24vcoses", 0, 0, 1, 1) == 0;
  pes = knob(hslider("vcf24esamt", 0, 0, 1, 0.0001));
  es24 = jack(nentry("vcf24es", 0, 0, NS - 1, 1)) * logpot(pes) * 39 / 12;
  // 1e-7 V is the circuit's own noise: without it a loop past its threshold with nothing in would never start.
  in24 = select2(par24, VCFIOS, VCOS) + es24 + no.noise * 1e-7;
  // The Q loop (figure 6): the fourth section through Rx 100k and the Q pot (100k lin to ground) into A1's +,
  // whose gain from + is 2 + 39k / (12k + the ES pot's source resistance); it stays under 4, so it never rings.
  k24 = 0.5 * knob(hslider("vcf24q", 0.3, 0, 1, 0.0001)) * (2 + 39 / (12 + 47 * logpot(pes)));
  hp24 = nentry("vcf24hplp", 1, 0, 1, 1) == 0;
  tap24 = nentry("vcf24slope", 3, 0, 3, 1);
  y24 = vcf24core(fc24, k24, hp24, tap24, in24) : ma.tanh(_ / 13.5) * 13.5;
  VCF24OUT = y24 + select2(par24, 0, VCFIOS);
  VCF24IOS = VCF24OUT * logpot(knob(hslider("vcf24lvl", 1, 0, 1, 0.0001)));

  // ── DUAL VCA (p.70 to p.76, figure 5) ──
  // Two CA3080s, each after a 12k/100R attenuator, so a signal meets tanh at 6.3 V. The first is exponential at
  // about 12 dB per volt of ENV, 0 dB at 5 V (p.71, p.75); S1 OFF gives a fixed gain. The second is linear: GAIN
  // P3 plus AM through P4, an LFO of 2.5 V at full depth swinging it 0 to 1 about GAIN at mid (p.76).
  ota(v) = 6.29 * ma.tanh(v / 6.29);
  vin = VCF24IOS + jack(nentry("vcaes", 0, 0, NS - 1, 1)) * logpot(knob(hslider("vcaesamt", 0, 0, 1, 0.0001)));
  g1 = select2(nentry("vcaenvoff", 0, 0, 1, 1), pow(10.0, 0.6 * (ENVA - 5)), 1);
  g2 = knob(hslider("vcagain", 0.5, 0, 1, 0.0001)) + jack(nentry("vcaam", 0, 0, NS - 1, 1)) * knob(hslider("vcaamamt", 0.5, 0, 1, 0.0001)) * 0.2 : max(0);
  VCAOUT = g2 * ota(g1 * ota(vin));

  // ── LFOs (p.76 to p.80): one cycle in three minutes to 20 Hz, FAST at the left; outputs +-2.5 V ──
  lfo(n) = sqr, saw, tri
  with {
    f = 20 * pow(1 / 3600.0, knob(hslider("lfo%{n}rate", 0.17, 0, 1, 0.0001)));
    p = phasor(f);
    sqr = ba.if(p < 0.5, 2.5, -2.5);
    saw = (2 * p - 1) * 2.5;
    tri = (1 - 4 * abs(p - 0.5)) * 2.5;
  };
  L1 = lfo(1); L2 = lfo(2); L3 = lfo(3);
  L1a = L1 : (_, !, !); L1b = L1 : (!, _, !); L1t = L1 : (!, !, _);
  L2a = L2 : (_, !, !); L2b = L2 : (!, _, !); L2t = L2 : (!, !, _);
  // LFO 3: SAW DN and SAW UP, two sawtooths in antiphase.
  L3a = 0 - (L3 : (!, _, !)); L3b = L3 : (!, _, !); L3t = L3 : (!, !, _);

  // ── NOISE (p.80 to p.82) ──
  // Coloured: IC2's two feedback networks, +20 dB below 90 Hz falling 6 dB per octave to 0 dB at about 1 kHz
  // (H(s) = (s + 2 pi 900) / (s + 2 pi 90), bilinear). Random: the coloured noise through a 12 dB low pass.
  WHITE = no.noise * 1.25;
  K2 = 2 * ma.SR; wz = 2 * ma.PI * 900; wp = 2 * ma.PI * 90;
  COLOURED = WHITE : fi.tf1((K2 + wz) / (K2 + wp), (wz - K2) / (K2 + wp), (wp - K2) / (K2 + wp)) : *(0.3);
  // The TPT state variable at Q 0.707 is the same Butterworth; fi.lowpass(2) under 1 Hz went unstable in float32 (NaN in 4 s).
  RANDOM = svf(20 * pow(0.01, knob(hslider("noiserate", 0.5, 0, 1, 0.0001))), 0.7071, COLOURED) : (!, !, _) : *(13);

  // ── RFM (p.58 to p.64): three resonant stages, each fo, Q and boost, on the ES input; BYPASS passes it ──
  rfmin = jack(nentry("rfmes", 0, 0, NS - 1, 1)) * logpot(knob(hslider("rfmesamt", 0, 0, 1, 0.0001)));
  stage(i) = fi.peak_eq(24 * knob(hslider("rfma%{i}", 0.5, 0, 1, 0.0001)), fo, fo / qq)
  with {
    fo = 100 * pow(100.0, knob(hslider("rfmf%{i}", 0.5, 0, 1, 0.0001)));
    qq = 0.5 * pow(40.0, knob(hslider("rfmq%{i}", 0.5, 0, 1, 0.0001)));
  };
  RFMOUT = rfmin <: select2(nentry("rfmbypass", 0, 0, 1, 1), (stage(1) : stage(2) : stage(3)), _);

  // ── COM (p.83 to p.87): VOL, a 12 dB 20 Hz high pass against plops, bass, middle and treble, A4 ──
  tone(x) = (x - 0.5) * 30;
  COMOUT = VCAOUT * logpot(knob(hslider("comvol", 0.85, 0, 1, 0.0001))) : fi.highpass(2, 20)
    : fi.low_shelf(tone(knob(hslider("combass", 0.5, 0, 1, 0.0001))), 100)
    : fi.peak_eq(0.8 * tone(knob(hslider("commid", 0.5, 0, 1, 0.0001))), 1000, 1000)
    : fi.high_shelf(tone(knob(hslider("comtreble", 0.5, 0, 1, 0.0001))), 8000)
    : *(3);
  SPEAKER = COMOUT * 0.25;
};

process = core ~ si.bus(NS) : (si.block(NS), _, _);
