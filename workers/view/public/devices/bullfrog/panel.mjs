// demo/devices/bullfrog/panel.mjs: the Erica Synths Bullfrog's panels as data, for drawing a patch and later for an
// emulation that uses the same names. Traced from the owner's photos (v2in research/studio/08-bullfrog-top.jpg and
// 09-bullfrog-back.jpg) at 900 px wide; `x` and `y` are photo pixels, and the page scales them.
// Which jack is normalled to which, and every range, come from the manual: until read, `normal` is absent.

// Where a section's heading sits inside its box, from its top edge.
export const PILL = { top: 4, h: 14 };

// The top panel's outline in photo pixels, and each section's box.
export const TOP = { x: 55, y: 175, w: 790, h: 450 };
export const SECTIONS = [
  { id: 'div', label: 'DIVIDER', x: 128, y: 180, w: 165, h: 52 },
  { id: 'vco', label: 'VCO', x: 63, y: 236, w: 222, h: 207 },
  { id: 'fm', label: '', x: 63, y: 449, w: 118, h: 148 },
  { id: 'vcf', label: 'VCF', x: 290, y: 236, w: 135, h: 207 },
  { id: 'mix', label: 'MIXER', x: 186, y: 449, w: 239, h: 148 },
  { id: 'vca', label: 'VCA/DELAY', x: 430, y: 243, w: 160, h: 354 },
  { id: 'eg1', label: 'ENV GEN 1', x: 596, y: 251, w: 242, h: 107 },
  { id: 'eg2', label: 'ENV GEN 2', x: 596, y: 363, w: 242, h: 102 },
  { id: 'sh', label: 'SAMPLE&HOLD', x: 596, y: 469, w: 242, h: 128 },
];

// Knob caps take their section's colour, as on the instrument.
export const CAPS = { vco: '#2f63b5', fm: '#2f63b5', vcf: '#2e9b55', vca: '#c4252d', other: '#1c1c1c', volume: '#1c1c1c' };

// r: cap radius in photo pixels (the big ones are the section's main knob).
export const KNOBS = [
  { id: 'tune', label: 'TUNE', section: 'vco', x: 180, y: 305, r: 23, at: 0.3 },
  { id: 'shape', label: 'SHAPE', section: 'vco', x: 128, y: 386, r: 13, at: 0.45 },
  { id: 'shapecv', label: 'SHAPE CV', section: 'vco', x: 200, y: 386, r: 13, at: 0.5 },
  { id: 'fm', label: 'FM', section: 'fm', x: 104, y: 489, r: 13, at: 0.45 },
  { id: 'cutoff', label: 'CUTOFF', section: 'vcf', x: 356, y: 305, r: 23, at: 0.7 },
  { id: 'cv1lvl', label: 'CV1 LVL', section: 'vcf', x: 306, y: 386, r: 12, at: 0.4 },
  { id: 'reso', label: 'RESONANCE', section: 'vcf', x: 384, y: 386, r: 12, at: 0.55 },
  { id: 'vcaoffset', label: 'VCA OFFSET', section: 'vca', x: 522, y: 312, r: 23, at: 0.6 },
  { id: 'vcacv1lvl', label: 'CV1 LVL', section: 'vca', x: 478, y: 389, r: 12, at: 0.45 },
  { id: 'drywet', label: 'DRY/WET', section: 'vca', x: 558, y: 389, r: 12, at: 0.55 },
  { id: 'time', label: 'DELAY TIME', section: 'vca', x: 478, y: 507, r: 12, at: 0.5 },
  { id: 'feedback', label: 'FEEDBACK', section: 'vca', x: 558, y: 507, r: 12, at: 0.65 },
  { id: 'sine', label: 'SINE LEVEL', section: 'mix', x: 212, y: 498, r: 13, at: 0.55 },
  { id: 'pulse', label: 'PULSE LVL', section: 'mix', x: 293, y: 502, r: 13, at: 0.4 },
  { id: 'noise', label: 'NOISE LVL', section: 'mix', x: 373, y: 502, r: 13, at: 0.6 },
  { id: 'attack1', label: 'ATTACK', section: 'eg1', x: 656, y: 304, r: 13, at: 0.35 },
  { id: 'release1', label: 'RELEASE', section: 'eg1', x: 730, y: 310, r: 13, at: 0.25 },
  { id: 'attack2', label: 'ATTACK 2', section: 'eg2', x: 656, y: 419, r: 13, at: 0.4 },
  { id: 'release2', label: 'RELEASE 2', section: 'eg2', x: 737, y: 419, r: 13, at: 0.3 },
  { id: 'rate', label: 'RATE', section: 'sh', x: 670, y: 522, r: 13, at: 0.5 },
  { id: 'volume', label: 'VOL', section: 'volume', x: 625, y: 212, r: 10, at: 0.4 },
];

// dir: what the jack does, as printed (an OUT sends, an IN takes). kind: audio, cv or gate, read from its name;
// on the instrument every jack is a voltage, so any out may go to any in.
export const JACKS = [
  { id: 'divin', label: 'IN', section: 'div', x: 147, y: 220, dir: 'in', kind: 'gate' },
  { id: 'div2', label: '/2', section: 'div', x: 177, y: 220, dir: 'out', kind: 'gate' },
  { id: 'div4', label: '/4', section: 'div', x: 207, y: 220, dir: 'out', kind: 'gate' },
  { id: 'div8', label: '/8', section: 'div', x: 237, y: 220, dir: 'out', kind: 'gate' },
  { id: 'div16', label: '/16', section: 'div', x: 267, y: 220, dir: 'out', kind: 'gate' },
  { id: 'voct', label: '1V/OCT', section: 'vco', x: 266, y: 345, dir: 'in', kind: 'cv' },
  { id: 'shcv', label: 'SH CV', section: 'vco', x: 186, y: 428, dir: 'in', kind: 'cv' },
  { id: 'pwmcv', label: 'PWM CV', section: 'vco', x: 232, y: 432, dir: 'in', kind: 'cv' },
  { id: 'fmin', label: 'FM IN', section: 'fm', x: 148, y: 537, dir: 'in', kind: 'cv' },
  { id: 'vcfin', label: 'AUDIO IN', section: 'vcf', x: 304, y: 339, dir: 'in', kind: 'audio' },
  { id: 'vcfcv2', label: 'CV2 IN', section: 'vcf', x: 409, y: 344, dir: 'in', kind: 'cv' },
  { id: 'vcfcv1', label: 'CV1 IN', section: 'vcf', x: 295, y: 434, dir: 'in', kind: 'cv' },
  { id: 'vcfout', label: 'OUT', section: 'vcf', x: 366, y: 434, dir: 'out', kind: 'audio' },
  { id: 'vcain', label: 'AUDIO IN', section: 'vca', x: 467, y: 339, dir: 'in', kind: 'audio' },
  { id: 'vcacv2', label: 'CV2 IN', section: 'vca', x: 572, y: 346, dir: 'in', kind: 'cv' },
  { id: 'vcacv1', label: 'CV1 IN', section: 'vca', x: 462, y: 447, dir: 'in', kind: 'cv' },
  { id: 'dryout', label: 'DRY OUT', section: 'vca', x: 538, y: 444, dir: 'out', kind: 'audio' },
  { id: 'wetout', label: 'WET OUT', section: 'vca', x: 505, y: 556, dir: 'out', kind: 'audio' },
  { id: 'in1', label: 'IN 1', section: 'mix', x: 199, y: 540, dir: 'in', kind: 'audio' },
  { id: 'sineout', label: 'SINE OUT', section: 'mix', x: 244, y: 540, dir: 'out', kind: 'audio' },
  { id: 'in2', label: 'IN 2', section: 'mix', x: 275, y: 540, dir: 'in', kind: 'audio' },
  { id: 'pulseout', label: 'PULSE OUT', section: 'mix', x: 319, y: 540, dir: 'out', kind: 'audio' },
  { id: 'in3', label: 'IN 3', section: 'mix', x: 351, y: 540, dir: 'in', kind: 'audio' },
  { id: 'noiseout', label: 'NOISE OUT', section: 'mix', x: 395, y: 540, dir: 'out', kind: 'audio' },
  { id: 'mixout', label: 'MIX OUT', section: 'mix', x: 411, y: 469, dir: 'out', kind: 'audio' },
  { id: 'attackcv', label: 'ATTACK CV', section: 'eg1', x: 621, y: 279, dir: 'in', kind: 'cv' },
  { id: 'releasecv', label: 'RELEASE CV', section: 'eg1', x: 780, y: 282, dir: 'in', kind: 'cv' },
  { id: 'gate1', label: 'GATE 1', section: 'eg1', x: 621, y: 351, dir: 'in', kind: 'gate' },
  { id: 'eg1out', label: 'EG1 OUT', section: 'eg1', x: 699, y: 353, dir: 'out', kind: 'cv' },
  { id: 'bpout', label: 'BP OUT', section: 'eg1', x: 759, y: 356, dir: 'out', kind: 'cv' },
  { id: 'gate2', label: 'GATE 2', section: 'eg2', x: 625, y: 458, dir: 'in', kind: 'gate' },
  { id: 'eg2out', label: 'EG2 OUT', section: 'eg2', x: 718, y: 459, dir: 'out', kind: 'cv' },
  { id: 'eg2bp', label: 'BP OUT', section: 'eg2', x: 768, y: 460, dir: 'out', kind: 'cv' },
  { id: 'shpulse', label: 'PULSE OUT', section: 'sh', x: 625, y: 564, dir: 'out', kind: 'gate' },
  { id: 'shcvin', label: 'S&H CV IN', section: 'sh', x: 714, y: 569, dir: 'in', kind: 'cv' },
  { id: 'shout', label: 'S&H OUT', section: 'sh', x: 772, y: 571, dir: 'out', kind: 'cv' },
];

export const SWITCHES = [
  { id: 'loop1', top: 'LOOP', bottom: 'FREE', x: 795, y: 318 },
  { id: 'loop2', top: 'LOOP', bottom: 'FREE', x: 795, y: 428 },
  { id: 'gated', top: 'GATED', bottom: 'FREE', x: 741, y: 517 },
];
export const BUTTONS = [{ id: 'manual', label: 'MANUAL GATE', x: 806, y: 527 }];
export const LEDS = [
  ...[177, 207, 237, 267].map((x, i) => ({ id: `div${2 ** (i + 1)}`, x: x + 12, y: 208 })),
  { id: 'eg1', x: 690, y: 283 }, { id: 'eg2', x: 690, y: 402 }, { id: 'sh', x: 690, y: 494 }, { id: 'gate', x: 776, y: 499 },
];

// The back, as seen from behind (photo 09), left to right, in its own row under the top panel.
export const BACK = [
  { id: 'config', label: 'CONFIG', kind: 'button' },
  { id: 'boot', label: 'BOOT', kind: 'button' },
  { id: 'usb', label: 'USB', kind: 'usb' },
  { id: 'midiin', label: 'MIDI IN', kind: 'din', dir: 'in' },
  { id: 'audioout', label: 'AUDIO OUT', kind: 'audio', dir: 'out', big: true },
  { id: 'phones', label: 'PHONES OUT', kind: 'audio', dir: 'out' },
  { id: 'cvin', label: 'CV IN', kind: 'cv', dir: 'in' },
  { id: 'gatein', label: 'GATE IN', kind: 'gate', dir: 'in' },
  { id: 'power', label: '12V DC', kind: 'power' },
];

/** Every jack a cable can go in, top and back, by id. */
export const PATCHABLE = new Map([
  ...JACKS.map((j) => [j.id, { ...j, where: 'top' }]),
  ...BACK.filter((b) => b.dir).filter((b) => b.kind !== 'din').map((b) => [b.id, { ...b, where: 'back' }]),
]);
