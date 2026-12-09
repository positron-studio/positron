// demo/devices/formant/formant.mjs: the Elektor Formant as a description, with no coordinates
// (plans/plan-panel-abstraction.md §2.1). p.N is the page of Elektor's book 1 scan (v2in research/studio/manuals/
// elektor-formant-book-1.pdf), which is also the book's own FORMANT nnn label. `null` means the book does not say.
// Ids are unique across the instrument and contain no "-": the page's address joins a cable as from-to.

// Which modules: the book's 'basic' system (p.29, figure 13), twelve panels. The studio's photo 10 shows only the
// bottom edge of at least eight ELEKTOR FORMANT panels, none of their names legible, so the set is the book's, not seen.
const DIAL = { min: 0, max: 9 };

const vco = (n) => ({ id: `vco${n}`, label: 'VCO', size: '6U', src: 'p.39 figure 3, p.41',
  wired: ['kov'], gives: [`vco${n}ios`], parts: [
    { id: `vco${n}fm`, is: 'jack', label: 'FM', dir: 'in', kind: 'cv', normal: null, volts: null, by: `vco${n}fmamt`, src: 'p.41' },
    { id: `vco${n}ecv`, is: 'jack', label: 'ECV', dir: 'in', kind: 'cv', perOct: 1, normal: null, says: 'used when the switch is at ECV', src: 'p.3, p.41' },
    { id: `vco${n}pwm`, is: 'jack', label: 'PWM', dir: 'in', kind: 'cv', normal: null, volts: null, by: `vco${n}pwmamt`, src: 'p.41' },
    { id: `vco${n}ecvkov`, is: 'switch', label: '', states: ['ECV', 'KOV'], says: 'S1, the front jack or the keyboard voltage', src: 'p.41' },
    { id: `vco${n}fmamt`, is: 'knob', label: '', spec: DIAL, scales: [`vco${n}fm`], says: 'P3, FM depth', src: 'p.41' },
    { id: `vco${n}pwmamt`, is: 'knob', label: '', spec: DIAL, scales: [`vco${n}pwm`], says: 'P4, PWM depth', src: 'p.41' },
    { id: `vco${n}fine`, is: 'knob', label: 'FINE', spec: { min: -1, max: 1 }, says: 'P2', src: 'p.41' },
    { id: `vco${n}pw`, is: 'knob', label: 'PW', spec: { min: 0.01, max: 0.99, unit: 'duty' }, says: 'P5, 1 to 99 %', src: 'p.39' },
    { id: `vco${n}coarse`, is: 'knob', label: 'COARSE', main: true, spec: { min: -5, max: 5, unit: 'oct' }, says: 'P1, under OCTAVES', src: 'p.39, p.41' },
    { id: `vco${n}lvl`, is: 'knob', label: 'OUT', spec: DIAL, says: 'P6, the IOS level into the filters; the OUT socket is not set by it', src: 'p.41, p.38 figure 2b' },
    // S2 to S6 put each wave on the one output; more than one may be on.
    ...[['saw', 'SAW'], ['spaced', 'SPACED'], ['square', 'SQR'], ['tri', 'TRI'], ['sine', 'SIN']].map(([w, l]) =>
      ({ id: `vco${n}${w}`, is: 'switch', label: l, states: ['ON', 'OFF'], src: 'p.39, p.41' })),
    { id: `vco${n}out`, is: 'jack', label: 'OUT', dir: 'out', kind: 'audio', volts: null, says: 'EOS, each wave trimmed to about 2.5 V p-p in calibration', src: 'p.41, p.42' },
  ] });

const vcfParts = (m) => [
  { id: `${m}tm`, is: 'jack', label: 'TM', dir: 'in', kind: 'cv', normal: null, volts: null, by: `${m}tmamt`, says: 'tone colour modulation', src: 'p.46, p.55' },
  { id: `${m}ecv`, is: 'jack', label: 'ECV', dir: 'in', kind: 'cv', perOct: 1, normal: null, src: 'p.46, p.55' },
  { id: `${m}es`, is: 'jack', label: 'ES', dir: 'in', kind: 'audio', normal: null, by: `${m}esamt`, says: 'external signal, e.g. noise', src: 'p.46, p.55' },
  { id: `${m}ecvkov`, is: 'switch', label: '', states: ['ECV', 'KOV'], src: 'p.46, p.55' },
  { id: `${m}tmamt`, is: 'knob', label: '', spec: DIAL, scales: [`${m}tm`], src: 'p.46' },
  { id: `${m}esamt`, is: 'knob', label: '', spec: DIAL, scales: [`${m}es`], src: 'p.46' },
  { id: `${m}env`, is: 'knob', label: 'ENV', spec: DIAL, says: 'P2, depth of the hardwired envelope', src: 'p.46, p.55' },
  { id: `${m}q`, is: 'knob', label: 'Q', spec: DIAL, src: 'p.46, p.55' },
  { id: `${m}octaves`, is: 'knob', label: 'OCTAVES', main: true, spec: { min: -5, max: 5, unit: 'oct' }, says: 'P1, coarse; no fine control', src: 'p.46, p.47' },
  { id: `${m}lvl`, is: 'knob', label: 'OUT', spec: DIAL, says: 'P6, sets the hardwired IOS level, not the front OUT', src: 'p.46, p.55' },
];

export const FORMANT = {
  id: 'formant', maker: 'Elektor', model: 'Formant',
  // Every front jack is a 3.5 mm socket carrying a voltage (p.29 and the parts lists), so any output may go to any
  // input. The one exception is the COM's OUT 2, a 6.3 mm socket a 3.5 mm cord does not fit (p.85).
  patching: 'any', plugs: 3.5,
  // What the module housing wires without a cord (p.88 onward): not on any panel, so not patchable.
  signals: [
    { id: 'kov', kind: 'cv', says: 'keyboard output voltage, 1 V per octave', src: 'p.3, p.27' },
    { id: 'gate', kind: 'gate', says: 'the keyboard gate, set to +5 V', src: 'p.21' },
    { id: 'env', kind: 'cv', says: 'ADSR output inside the housing: ADSR 1 to the VCF, ADSR 2 to the VCA (figure 5); the 24 dB VCF is not in that drawing', src: 'p.67, p.86' },
    ...[1, 2, 3].map((n) => ({ id: `vco${n}ios`, kind: 'audio', says: `VCO ${n} into every VCF`, src: 'p.41, p.46' })),
    { id: 'vcfios', kind: 'audio', src: 'p.46' },
    { id: 'vcf24ios', kind: 'audio', src: 'p.55' },
    { id: 'rfmios', kind: 'audio', src: 'p.62' },
    { id: 'vcaios', kind: 'audio', says: 'into the COM', src: 'p.76, p.83' },
  ],
  sections: [
    { id: 'com', label: 'COM', size: '3U', src: 'p.83 to p.85, figure 3', wired: ['vcaios', 'gate'], parts: [
      { id: 'combass', is: 'knob', label: 'B', spec: DIAL, says: 'bass', src: 'p.83' },
      { id: 'comtreble', is: 'knob', label: 'T', spec: DIAL, says: 'treble', src: 'p.83' },
      { id: 'comgateled', is: 'led', label: 'GATE', of: 'gate', src: 'p.83' },
      { id: 'commid', is: 'knob', label: 'M', spec: DIAL, says: 'middle', src: 'p.83' },
      { id: 'comvol', is: 'knob', label: 'VOL.', spec: DIAL, src: 'p.83' },
      { id: 'comm15', is: 'led', label: '-15V', of: null, says: 'supply indicator', src: 'p.83' },
      { id: 'comp5', is: 'led', label: '+5V', of: null, says: 'supply indicator', src: 'p.83' },
      { id: 'comp15', is: 'led', label: '+15V', of: null, says: 'supply indicator', src: 'p.83' },
      { id: 'comout1', is: 'jack', label: 'OUT 1', dir: 'out', kind: 'audio', volts: null, src: 'p.85' },
      { id: 'comout2', is: 'jack', label: 'OUT 2', dir: 'out', kind: 'audio', plug: 6.3, says: 'headphones, over 600 ohm', src: 'p.83, p.85' },
    ] },
    ...[1, 2].map((n) => ({ id: `adsr${n}`, label: 'ADSR', size: '3U', src: 'p.65, p.69 figure 9', wired: ['gate'], gives: ['env'], parts: [
      { id: `adsr${n}a`, is: 'knob', label: 'A', spec: { min: 0.01, max: 20, warp: 'exp', unit: 's' }, src: 'p.65' },
      { id: `adsr${n}d`, is: 'knob', label: 'D', spec: { min: 0.01, max: 20, warp: 'exp', unit: 's' }, src: 'p.65' },
      { id: `adsr${n}s`, is: 'knob', label: 'S', spec: { min: 0.5, max: 5, unit: 'V' }, src: 'p.65' },
      { id: `adsr${n}r`, is: 'knob', label: 'R', spec: { min: 0.01, max: 20, warp: 'exp', unit: 's' }, src: 'p.65' },
      { id: `adsr${n}led`, is: 'led', of: `adsr${n}out`, src: 'p.69' },
      { id: `adsr${n}mode`, is: 'switch', label: '', states: ['AD', 'ADSR'], says: 'AD is triggered, runs through on any key', src: 'p.67, p.69' },
      // The ADSR has no gate jack: the keyboard gate reaches it through the housing.
      { id: `adsr${n}out`, is: 'jack', label: 'OUT', dir: 'out', kind: 'cv', volts: [0, 5], says: 'EOS; ENV goes to the filters and VCA inside', src: 'p.65, p.67' },
    ] })),
    { id: 'vca', label: 'DUAL VCA', size: '3U', src: 'p.70 to p.76, p.75 figure 7', wired: ['env', 'vcfios'], gives: ['vcaios'], parts: [
      { id: 'vcaam', is: 'jack', label: 'AM', dir: 'in', kind: 'cv', normal: null, volts: null, by: 'vcaamamt', says: 'an LFO (plus and minus 2.5 V) with P3 at mid gives 100 % depth', src: 'p.74, p.76' },
      { id: 'vcaes', is: 'jack', label: 'ES', dir: 'in', kind: 'audio', normal: null, by: 'vcaesamt', src: 'p.74' },
      { id: 'vcaenvoff', is: 'switch', label: '', states: ['ENV', 'OFF'], says: 'S1; OFF passes the signal without the envelope', src: 'p.74, p.76' },
      { id: 'vcaamamt', is: 'knob', label: '', spec: DIAL, scales: ['vcaam'], says: 'P4, AM depth', src: 'p.74' },
      { id: 'vcaesamt', is: 'knob', label: '', spec: DIAL, scales: ['vcaes'], says: 'P5, external input level', src: 'p.74' },
      { id: 'vcaled', is: 'led', of: 'vcaes', says: 'D5, glows at about 2.5 V peak to peak in', src: 'p.74, p.76' },
      { id: 'vcagain', is: 'knob', label: 'GAIN', spec: DIAL, says: 'P3, manual gain', src: 'p.74' },
      { id: 'vcaout', is: 'jack', label: 'OUT', dir: 'out', kind: 'audio', volts: null, says: 'EOS, about 500 ohm', src: 'p.74, p.76' },
    ] },
    { id: 'lfo', label: 'LFOs', size: '3U', src: 'p.76, p.80 figure 4', parts: [1, 2, 3].flatMap((n) => [
      { id: `lfo${n}rate`, is: 'knob', label: 'FAST f SLOW', spec: DIAL, src: 'p.76' },
      { id: `lfo${n}led`, is: 'led', of: `lfo${n}tri`, says: 'follows the triangle (INFERRED from the drawing)', src: 'p.77, p.80' },
      // LFO 1 and 2: square, sawtooth, triangle. LFO 3: two sawtooths in antiphase and a triangle.
      { id: `lfo${n}a`, is: 'jack', label: n < 3 ? 'SQR' : 'SAW DN', dir: 'out', kind: 'cv', volts: [-2.5, 2.5], src: 'p.76, p.80' },
      { id: `lfo${n}b`, is: 'jack', label: n < 3 ? 'SAW' : 'SAW UP', dir: 'out', kind: 'cv', volts: [-2.5, 2.5], src: 'p.76, p.80' },
      { id: `lfo${n}tri`, is: 'jack', label: 'TRI', dir: 'out', kind: 'cv', volts: [-2.5, 2.5], src: 'p.76, p.80' },
    ]) },
    { id: 'noise', label: 'NOISE', size: '3U', src: 'p.80, p.82 figure 7', parts: [
      { id: 'noiserate', is: 'knob', label: 'FAST f SLOW', spec: DIAL, scales: ['noiserandom'], says: 'how fast the random voltage moves', src: 'p.80' },
      { id: 'noiseled', is: 'led', of: 'noiserandom', src: 'p.82, p.99' },
      { id: 'noisewhite', is: 'jack', label: 'WHITE', dir: 'out', kind: 'audio', volts: 'about 2.5 V peak to peak', src: 'p.80, p.81' },
      { id: 'noisecoloured', is: 'jack', label: 'COLOURED', dir: 'out', kind: 'audio', volts: null, src: 'p.80' },
      { id: 'noiserandom', is: 'jack', label: 'RANDOM', dir: 'out', kind: 'cv', volts: null, src: 'p.80' },
    ] },
    ...[1, 2, 3].map(vco),
    { id: 'vcf', label: 'VCF', size: '6U', src: 'p.45 to p.49, p.49 figure 7', wired: ['kov', 'env', 'vco1ios', 'vco2ios', 'vco3ios'], gives: ['vcfios'], parts: [
      ...vcfParts('vcf'),
      // S2 to S4; HP and LP together give the notch (N).
      ...[['hp', 'HP'], ['bp', 'BP'], ['lp', 'LP']].map(([w, l]) => ({ id: `vcf${w}`, is: 'switch', label: l, states: ['ON', 'OFF'], src: 'p.46' })),
      { id: 'vcfout', is: 'jack', label: 'OUT', dir: 'out', kind: 'audio', volts: null, says: 'EOS, not set by the OUT knob', src: 'p.46' },
    ] },
    { id: 'vcf24', label: 'VCF 24dB', size: '6U', src: 'p.50 to p.56, p.56 figure 10', wired: ['kov', 'env', 'vco1ios', 'vco2ios', 'vco3ios', 'vcfios'], gives: ['vcf24ios'], parts: [
      ...vcfParts('vcf24'),
      { id: 'vcf24slope', is: 'switch', label: 'dB/Oct.', states: ['6', '12', '18', '24'], says: 'S3', src: 'p.56, p.57' },
      { id: 'vcf24hplp', is: 'switch', label: '', states: ['HP', 'LP'], says: 'S2', src: 'p.56, p.57' },
      { id: 'vcf24vcoses', is: 'switch', label: '', states: ['VCOs', 'ES'], says: 'the hardwired VCOs or the ES jack', src: 'p.56' },
      { id: 'vcf24out', is: 'jack', label: 'OUT', dir: 'out', kind: 'audio', volts: null, src: 'p.55' },
    ] },
    { id: 'rfm', label: 'RFM', size: '6U', src: 'p.58 to p.64, p.62 figure 6', wired: [], gives: ['rfmios'], parts: [
      { id: 'rfmes', is: 'jack', label: 'ES', dir: 'in', kind: 'audio', normal: null, by: 'rfmesamt', says: 'its hardwired input is not named in what was read', src: 'p.62' },
      { id: 'rfmesamt', is: 'knob', label: '', spec: DIAL, scales: ['rfmes'], src: 'p.62' },
      // Three resonant stages, each fo, Q and A (boost), in rows of three (p.63).
      ...[1, 2, 3].flatMap((n) => [
        { id: `rfmf${n}`, is: 'knob', label: 'fo', spec: DIAL, src: 'p.62, p.63' },
        { id: `rfmq${n}`, is: 'knob', label: 'Q', spec: DIAL, src: 'p.62, p.63' },
        { id: `rfma${n}`, is: 'knob', label: 'A', spec: DIAL, src: 'p.62, p.63' },
      ]),
      { id: 'rfmbypass', is: 'switch', label: '', states: ['ON', 'BYPASS'], src: 'p.62' },
      { id: 'rfmout', is: 'jack', label: 'OUT', dir: 'out', kind: 'audio', volts: null, says: 'EOS', src: 'p.62' },
    ] },
  ],
  // The keyboard case's INTERFACE panel (p.23) has controls and no patch jacks; it is not in the rack, so not drawn.
  back: [],
};

/** Every part by id, with its section. */
export function partsOf(desc) {
  const all = new Map();
  for (const s of desc.sections) for (const p of s.parts) all.set(p.id, { ...p, section: s.id });
  for (const p of desc.back) all.set(p.id, { ...p, section: 'back' });
  return all;
}

/** The jacks a cable can go in: a jack with a direction. */
export const jacksOf = (desc) => new Map([...partsOf(desc)].filter(([, p]) => p.is === 'jack' && p.dir));
