// demo/devices/bullfrog/bullfrog.mjs: the Erica Synths Bullfrog as a description, with no coordinates
// (plans/plan-panel-abstraction.md §2.1). Facts are from v2in research/studio/manuals.md; p.N is the user manual's
// PDF page. `null` means the manual does not say, which is not the same as absent.
// Ids are unique across the instrument and contain no "-": the page's address joins a cable as from-to.

export const BULLFROG = {
  id: 'bullfrog', maker: 'Erica Synths', model: 'Bullfrog',
  // Every jack is a voltage, so any output may go to any input (a Buchla 100 would say 'like').
  patching: 'any',
  // What a normal may name that is not a jack.
  signals: [
    { id: 'vcosine', kind: 'audio' }, { id: 'vcopulse', kind: 'audio' }, { id: 'noisegen', kind: 'audio' },
    { id: 'midinote', kind: 'cv' }, { id: 'midigate', kind: 'gate' }, { id: 'modwheel', kind: 'cv' },
    { id: 'manualgate', kind: 'gate' }, { id: 'voicecard', kind: 'audio' },
  ],
  sections: [
    { id: 'div', label: 'DIVIDER', parts: [
      { id: 'divin', is: 'jack', label: 'IN', dir: 'in', kind: 'gate', normal: null, threshold: 3, src: 'p.65, p.68' },
      ...[2, 4, 8, 16].flatMap((n) => [
        { id: `div${n}`, is: 'jack', label: `/${n}`, dir: 'out', kind: 'gate', volts: null, src: 'p.65' },
        { id: `div${n}led`, is: 'led', of: `div${n}` },
      ]),
    ] },
    { id: 'vco', label: 'VCO', parts: [
      { id: 'tune', is: 'knob', label: 'TUNE', main: true, spec: { min: 20, max: 10000, warp: 'exp', unit: 'Hz' }, src: 'p.28' },
      { id: 'voct', is: 'jack', label: '1V/OCT', dir: 'in', kind: 'cv', perOct: 1, adds: 'midinote', src: 'p.28, p.34, p.74' },
      { id: 'shape', is: 'knob', label: 'SHAPE', spec: { min: 0.1, max: 0.9, unit: 'duty' }, says: 'pulse width 10 to 90 %', src: 'p.28' },
      { id: 'shapecv', is: 'knob', label: 'SHAPE CV', spec: { min: 0, max: 1 }, scales: ['shcv', 'pwmcv'], src: 'p.28' },
      { id: 'shcv', is: 'jack', label: 'SINE SH CV', dir: 'in', kind: 'cv', normal: null, volts: null, by: 'shapecv', src: 'p.28' },
      { id: 'pwmcv', is: 'jack', label: 'PWM CV', dir: 'in', kind: 'cv', normal: null, volts: null, by: 'shapecv', src: 'p.28' },
    ] },
    { id: 'vcofm', label: '', parts: [
      { id: 'fmamt', is: 'knob', label: 'FM', spec: { min: 0, max: 1 }, scales: ['fmin'], src: 'p.28' },
      { id: 'fmin', is: 'jack', label: 'FM IN', dir: 'in', kind: 'cv', normal: null, volts: null, by: 'fmamt', src: 'p.28' },
    ] },
    { id: 'vcf', label: 'VCF', parts: [
      { id: 'cutoff', is: 'knob', label: 'CUTOFF', main: true, spec: { min: 0, max: 1 }, says: '24 dB/oct lowpass, tracks 1V/oct', src: 'p.37' },
      { id: 'vcfin', is: 'jack', label: 'AUDIO IN', dir: 'in', kind: 'audio', normal: 'voicecard', src: 'p.27, p.37' },
      { id: 'vcfcv2', is: 'jack', label: 'CV2 IN', dir: 'in', kind: 'cv', normal: null, adds: 'modwheel', volts: null, src: 'p.37' },
      { id: 'cv1lvl', is: 'knob', label: 'CV1 LVL', spec: { min: 0, max: 1 }, scales: ['vcfcv1'], src: 'p.37' },
      { id: 'reso', is: 'knob', label: 'RESONANCE', spec: { min: 0, max: 1 }, says: 'self oscillates above about 2 to 3 o\'clock', src: 'p.37, p.39' },
      { id: 'vcfcv1', is: 'jack', label: 'CV1 IN', dir: 'in', kind: 'cv', normal: null, volts: null, by: 'cv1lvl', src: 'p.37' },
      { id: 'vcfout', is: 'jack', label: 'OUT', dir: 'out', kind: 'audio', volts: null, src: 'p.37' },
    ] },
    { id: 'mix', label: 'MIXER', parts: [
      { id: 'sinelvl', is: 'knob', label: 'SINE LEVEL', spec: { min: 0, max: 1 }, src: 'p.29' },
      { id: 'pulselvl', is: 'knob', label: 'PULSE LVL', spec: { min: 0, max: 1 }, src: 'p.29' },
      { id: 'noiselvl', is: 'knob', label: 'NOISE LVL', spec: { min: 0, max: 1 }, src: 'p.29' },
      { id: 'mixout', is: 'jack', label: 'MIX OUT', dir: 'out', kind: 'audio', volts: null, src: 'p.29' },
      { id: 'in1', is: 'jack', label: 'IN 1', dir: 'in', kind: 'audio', normal: 'vcosine', by: 'sinelvl', src: 'p.29' },
      { id: 'sineout', is: 'jack', label: 'SINE OUT', dir: 'out', kind: 'audio', by: 'sinelvl', src: 'p.29' },
      { id: 'in2', is: 'jack', label: 'IN 2', dir: 'in', kind: 'audio', normal: 'vcopulse', by: 'pulselvl', src: 'INFERRED from p.29' },
      { id: 'pulseout', is: 'jack', label: 'PULSE OUT', dir: 'out', kind: 'audio', by: 'pulselvl', src: 'p.29' },
      { id: 'in3', is: 'jack', label: 'IN 3', dir: 'in', kind: 'audio', normal: 'noisegen', by: 'noiselvl', src: 'INFERRED from p.29' },
      { id: 'noiseout', is: 'jack', label: 'NOISE OUT', dir: 'out', kind: 'audio', by: 'noiselvl', src: 'p.29' },
    ] },
    { id: 'vca', label: 'VCA/DELAY', parts: [
      { id: 'vcaoffset', is: 'knob', label: 'VCA OFFSET', main: true, spec: { min: 0, max: 1 }, says: 'logarithmic', src: 'p.42' },
      { id: 'vcain', is: 'jack', label: 'AUDIO IN', dir: 'in', kind: 'audio', normal: 'voicecard', src: 'p.42' },
      { id: 'vcacv2', is: 'jack', label: 'CV2 IN', dir: 'in', kind: 'cv', normal: null, volts: null, src: 'p.42' },
      { id: 'vcacv1lvl', is: 'knob', label: 'CV1 LVL', spec: { min: 0, max: 1 }, scales: ['vcacv1'], src: 'p.42' },
      { id: 'drywet', is: 'knob', label: 'DRY/WET', spec: { min: 0, max: 1 }, src: 'p.42' },
      { id: 'vcacv1', is: 'jack', label: 'CV1 IN', dir: 'in', kind: 'cv', normal: null, volts: null, by: 'vcacv1lvl', src: 'p.42' },
      // The panel says DRY OUT; the manual's text says DRY/WET OUT.
      { id: 'dryout', is: 'jack', label: 'DRY OUT', dir: 'out', kind: 'audio', by: 'drywet', src: 'p.42' },
      { id: 'time', is: 'knob', label: 'DELAY TIME', spec: { min: 30, max: 340, unit: 'ms' }, src: 'p.42' },
      { id: 'feedback', is: 'knob', label: 'FEEDBACK', spec: { min: 0, max: 1 }, src: 'p.42' },
      { id: 'wetout', is: 'jack', label: 'WET OUT', dir: 'out', kind: 'audio', src: 'p.42' },
    ] },
    ...[1, 2].map((n) => ({ id: `eg${n}`, label: `ENV GEN ${n}`, parts: [
      ...(n === 1 ? [{ id: 'attackcv', is: 'jack', label: 'ATTACK CV', dir: 'in', kind: 'cv', normal: null, volts: null, says: 'added to ATTACK 1, more positive is longer', src: 'p.53' }] : []),
      { id: `attack${n}`, is: 'knob', label: n === 1 ? 'ATTACK' : 'ATTACK 2', spec: { min: 0, max: 1 }, src: 'p.53' },
      { id: `eg${n}led`, is: 'led', of: `eg${n}out` },
      { id: `release${n}`, is: 'knob', label: n === 1 ? 'RELEASE' : 'RELEASE 2', spec: { min: 0, max: 1 }, src: 'p.53' },
      ...(n === 1 ? [{ id: 'releasecv', is: 'jack', label: 'RELEASE CV', dir: 'in', kind: 'cv', normal: null, volts: null, src: 'p.53' }] : []),
      { id: `loop${n}`, is: 'switch', states: ['LOOP', 'FREE'], src: 'p.53' },
      // MANUAL GATE, back GATE IN and MIDI note on all start the envelopes; whether a plug here breaks them is not stated.
      { id: `gate${n}`, is: 'jack', label: `GATE ${n}`, dir: 'in', kind: 'gate', normal: ['manualgate', 'gatein', 'midigate'], breaks: null, threshold: null, src: 'p.5, p.48, p.73' },
      { id: `eg${n}out`, is: 'jack', label: `EG${n} OUT`, dir: 'out', kind: 'cv', volts: [0, 5], src: 'p.47, p.49' },
      { id: n === 1 ? 'bpout' : 'eg2bp', is: 'jack', label: 'BP OUT', dir: 'out', kind: 'cv', volts: [-2.5, 2.5], src: 'p.49' },
    ] })),
    { id: 'sh', label: 'SAMPLE&HOLD', parts: [
      { id: 'rate', is: 'knob', label: 'RATE', spec: { min: 0, max: 1 }, src: 'p.58' },
      { id: 'rateled', is: 'led', of: 'shpulse' },
      { id: 'gated', is: 'switch', states: ['GATED', 'FREE'], src: 'p.58' },
      { id: 'gateled', is: 'led', of: 'manual' },
      { id: 'manual', is: 'button', label: 'MANUAL GATE', gives: 'manualgate', src: 'p.48' },
      { id: 'shpulse', is: 'jack', label: 'PULSE OUT', dir: 'out', kind: 'gate', volts: null, says: 'clocks the divider, so above +3 V (INFERRED)', src: 'p.53, p.58' },
      { id: 'shcvin', is: 'jack', label: 'S&H CV IN', dir: 'in', kind: 'cv', normal: null, volts: null, src: 'p.58' },
      { id: 'shout', is: 'jack', label: 'S&H OUT', dir: 'out', kind: 'cv', volts: 'as its input', src: 'p.58' },
    ] },
    { id: 'top', label: '', parts: [
      { id: 'volume', is: 'knob', label: 'VOL', spec: { min: 0, max: 1 }, src: 'p.5' },
    ] },
  ],
  // The back, left to right as seen from behind (photo 09, manual p.5).
  back: [
    { id: 'config', is: 'button', label: 'CONFIG', says: 'CONFIG plus a key sets the MIDI channel, C is channel 1', src: 'p.74' },
    { id: 'boot', is: 'button', label: 'BOOT', src: 'p.5' },
    { id: 'usb', is: 'usb', label: 'USB', says: 'USB MIDI and firmware', src: 'p.74' },
    { id: 'midiin', is: 'din', label: 'MIDI IN', dir: 'in', says: 'note, gate, pitch wheel, mod wheel to cutoff; one note, highest priority', src: 'p.74' },
    { id: 'audioout', is: 'jack', label: 'AUDIO OUT', dir: 'out', kind: 'audio', big: true, mutes: 'speaker', volts: null, src: 'p.5' },
    { id: 'phones', is: 'jack', label: 'PHONES OUT', dir: 'out', kind: 'audio', mutes: 'speaker', src: 'p.5' },
    { id: 'cvin', is: 'jack', label: 'CV IN', dir: 'in', kind: 'cv', perOct: 1, adds: 'midinote', combines: null, src: 'p.5' },
    { id: 'gatein', is: 'jack', label: 'GATE IN', dir: 'in', kind: 'gate', threshold: null, src: 'p.5, p.72' },
    { id: 'power', is: 'power', label: '12V DC', says: 'only the supplied adapter', src: 'p.5, p.85' },
  ],
};

/** Every part by id, front and back, with its section. */
export function partsOf(desc) {
  const all = new Map();
  for (const s of desc.sections) for (const p of s.parts) all.set(p.id, { ...p, section: s.id });
  for (const p of desc.back) all.set(p.id, { ...p, section: 'back' });
  return all;
}

/** The jacks a cable can go in: a jack with a direction, front or back. */
export const jacksOf = (desc) => new Map([...partsOf(desc)].filter(([, p]) => p.is === 'jack' && p.dir));
