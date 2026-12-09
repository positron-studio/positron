// demo/devices/formant/traced.mjs: where each part of the Formant sits. SHEETS are traced from the panel drawings in
// Elektor's book 1 (each page rendered at 100 dpi, 827 by 1170, `pdftoppm -r 100`), in that page's pixels, one sheet
// per kind of module; RACK puts the twelve panels side by side and TRACED is the result in rack units.
// A label's (lx, ly) is the centre of its printed name on the sheet; `hide` names switch states the panel leaves unprinted.

export const SHEETS = {
  vco: { src: 'p.39 figure 3', box: { x: 351, y: 63, w: 268, h: 1000 }, r: 35,
    title: [{ text: 'VCO', x: 485, y: 134 }],
    at: {
      fm: { x: 423, y: 223, ly: 299 }, ecv: { x: 485, y: 222, ly: 260 }, pwm: { x: 545, y: 222, ly: 299 },
      ecvkov: { x: 485, y: 297 }, fmamt: { x: 423, y: 391 }, pwmamt: { x: 545, y: 390 },
      fine: { x: 423, y: 544, ly: 616 }, pw: { x: 544, y: 544, ly: 616 }, coarse: { x: 423, y: 693, ly: 769 },
      lvl: { x: 544, y: 693, ly: 769 }, saw: { x: 423, y: 861 }, spaced: { x: 485, y: 861 },
      square: { x: 545, y: 861 }, tri: { x: 423, y: 937 }, sine: { x: 485, y: 937 },
      out: { x: 544, y: 937, ly: 961 },
    },
    legends: [{ text: 'OCTAVES', x: 422, y: 470 }],
  },
  vcf: { src: 'p.49 figure 7', box: { x: 369, y: 59, w: 265, h: 996 }, r: 37,
    title: [{ text: 'VCF', x: 501, y: 133 }],
    at: {
      tm: { x: 441, y: 217, lx: 444, ly: 289 }, ecv: { x: 503, y: 217, ly: 258 }, es: { x: 563, y: 217, lx: 564, ly: 289 },
      ecvkov: { x: 503, y: 292 }, tmamt: { x: 441, y: 385 }, esamt: { x: 563, y: 385 },
      env: { x: 441, y: 538, ly: 611 }, q: { x: 563, y: 538, ly: 611 }, octaves: { x: 440, y: 693, lx: 439, ly: 764 },
      lvl: { x: 561, y: 693, lx: 560, ly: 765 }, hp: { x: 439, y: 855 }, bp: { x: 500, y: 855 },
      lp: { x: 561, y: 855 }, out: { x: 500, y: 929, lx: 499, ly: 958 },
    },
    legends: [{ text: 'N', x: 501, y: 800 }, { text: 'OFF', x: 500, y: 893 }],
  },
  vcf24: { src: 'p.56 figure 10', box: { x: 381, y: 64, w: 285, h: 1040 }, r: 37,
    title: [{ text: 'VCF', x: 514, y: 133 }, { text: '24dB', x: 514, y: 174 }],
    at: {
      tm: { x: 455, y: 228, lx: 457, ly: 301 }, ecv: { x: 519, y: 228, ly: 269 }, es: { x: 583, y: 228, ly: 301 },
      ecvkov: { x: 519, y: 305 }, tmamt: { x: 455, y: 400 }, esamt: { x: 583, y: 400 },
      env: { x: 455, y: 565, lx: 456, ly: 639 }, q: { x: 583, y: 565, ly: 639 }, octaves: { x: 455, y: 725, lx: 454, ly: 801 },
      lvl: { x: 583, y: 725, lx: 582, ly: 802 }, slope: { x: 519, y: 895 }, hplp: { x: 455, y: 974 },
      vcoses: { x: 519, y: 974 }, out: { x: 583, y: 974, lx: 582, ly: 1003 },
    },
  },
  rfm: { src: 'p.62 figure 6', box: { x: 381, y: 65, w: 278, h: 1046 }, r: 30,
    title: [{ text: 'RFM', x: 526, y: 140 }],
    at: {
      es: { x: 438, y: 230, lx: 520, ly: 233 }, esamt: { x: 604, y: 230 }, f1: { x: 436, y: 409, ly: 483 },
      q1: { x: 520, y: 409, ly: 483 }, a1: { x: 603, y: 409, ly: 483 }, f2: { x: 436, y: 568, ly: 644 },
      q2: { x: 520, y: 568, ly: 644 }, a2: { x: 603, y: 568, ly: 644 }, f3: { x: 436, y: 729, ly: 805 },
      q3: { x: 520, y: 729, ly: 805 }, a3: { x: 603, y: 729, ly: 805 }, bypass: { x: 517, y: 899 },
      out: { x: 515, y: 979, ly: 1008 },
    },
  },
  adsr: { src: 'p.69 figure 9', box: { x: 380, y: 102, w: 267, h: 525 }, r: 41,
    title: [{ text: 'ADSR', x: 513, y: 143 }],
    at: {
      a: { x: 453, y: 219, ly: 283 }, d: { x: 582, y: 219, ly: 283 }, s: { x: 453, y: 357, lx: 451, ly: 422 },
      r: { x: 582, y: 357, ly: 422 }, led: { x: 517, y: 435 }, mode: { x: 451, y: 497 },
      out: { x: 580, y: 497, ly: 523 },
    },
    legends: [{ text: 'ENV INDICATOR', x: 525, y: 467 }],
  },
  noise: { src: 'p.82 figure 7', box: { x: 403, y: 100, w: 267, h: 510 }, r: 41,
    title: [{ text: 'NOISE', x: 527, y: 140 }],
    at: {
      rate: { x: 595, y: 212, ly: 277 }, led: { x: 595, y: 351 }, white: { x: 467, y: 489, ly: 515 },
      coloured: { x: 528, y: 489, ly: 515 }, random: { x: 593, y: 489, ly: 515 },
    },
    legends: [{ text: 'NOISE', x: 490, y: 530 }, { text: 'VOLTAGE', x: 617, y: 530 }],
  },
  com: { src: 'p.85 figure 3', box: { x: 401, y: 100, w: 267, h: 510 }, r: 41,
    title: [{ text: 'COM', x: 533, y: 140 }],
    at: {
      bass: { x: 463, y: 213, lx: 465, ly: 262 }, treble: { x: 592, y: 213, ly: 262 }, gateled: { x: 527, y: 281, ly: 310 },
      mid: { x: 463, y: 351, lx: 465, ly: 401 }, vol: { x: 592, y: 351, lx: 600, ly: 401 }, m15: { x: 463, y: 431, ly: 461 },
      p5: { x: 527, y: 431, ly: 461 }, p15: { x: 592, y: 431, ly: 461 }, out1: { x: 463, y: 490, ly: 517 },
      out2: { x: 592, y: 490, ly: 517 },
    },
  },
  vca: { src: 'p.75 figure 7', box: { x: 385, y: 545, w: 280, h: 528 }, r: 39,
    title: [{ text: 'DUAL', x: 525, y: 573 }, { text: 'VCA', x: 525, y: 633 }],
    at: {
      am: { x: 460, y: 670, lx: 463, ly: 707 }, es: { x: 589, y: 670, ly: 707 }, envoff: { x: 525, y: 710 },
      amamt: { x: 460, y: 808 }, esamt: { x: 589, y: 808 }, led: { x: 524, y: 888 },
      gain: { x: 460, y: 948, lx: 459, ly: 1004 }, out: { x: 589, y: 948, ly: 973 },
    },
    legends: [{ text: 'INPUT VOLUME', x: 585, y: 886 }],
  },
  lfo: { src: 'p.80 figure 4', box: { x: 153, y: 110, w: 273, h: 528 }, r: 39,
    title: [{ text: 'LFOs', x: 285, y: 148 }],
    at: {
      '1rate': { x: 223, y: 225, lx: 225, ly: 289 }, '1led': { x: 343, y: 188 }, '1a': { x: 295, y: 223, lx: 298, ly: 253 },
      '1b': { x: 390, y: 223, ly: 253 }, '1tri': { x: 343, y: 260, lx: 370, ly: 284 }, '2rate': { x: 223, y: 363, lx: 225, ly: 426 },
      '2led': { x: 343, y: 325 }, '2a': { x: 295, y: 360, lx: 298, ly: 390 }, '2b': { x: 390, y: 360, ly: 390 },
      '2tri': { x: 343, y: 398, lx: 370, ly: 422 }, '3rate': { x: 223, y: 500, lx: 225, ly: 564 }, '3led': { x: 343, y: 463 },
      '3a': { x: 295, y: 498, lx: 298, ly: 528 }, '3b': { x: 390, y: 498, ly: 528 }, '3tri': { x: 343, y: 535, lx: 370, ly: 559 },
    },
    legends: [{ text: '1', x: 285, y: 189 }, { text: '2', x: 285, y: 327 }, { text: '3', x: 285, y: 464 }],
  },
};
// The VCA sheet's top edge is cut by the page break in the scan; its box top and DUAL are placed by the 3U proportion.
SHEETS.vca.boxSrc = 'INFERRED';
// The ECV jack's name stands for the switch's ECV position, as printed.
for (const k of ['vco', 'vcf', 'vcf24']) SHEETS[k].at.ecvkov.hide = [0];
// COM's M and VOL sit 4 px lower than printed (397): the book prints them inside the scale's open arc, the drawn skirt is solid.

// Two rows as the book's system drawing has them (p.90 figure 1, p.29 figure 15): small (3U) panels over large (6U).
// The studio's unit shows at least eight panels in one row (photo 10), so its order is not known; this one is the book's.
export const RACK = {
  w: 270, gap: 6, rowGap: 14,
  rows: [
    [['com', 'com'], ['adsr1', 'adsr'], ['adsr2', 'adsr'], ['vca', 'vca'], ['lfo', 'lfo'], ['noise', 'noise']],
    [['vco1', 'vco'], ['vco2', 'vco'], ['vco3', 'vco'], ['vcf', 'vcf'], ['vcf24', 'vcf24'], ['rfm', 'rfm']],
  ],
};

// Each sheet scaled so its panel is RACK.w wide, placed in its row, part ids prefixed with the module's id.
function assemble() {
  const sections = {}, at = {}, titles = {}, legends = [];
  let y = 0, width = 0;
  for (const row of RACK.rows) {
    // One height per row, as the panels are cut: the book's drawings of one size differ by a few per cent.
    const h = Math.max(...row.map(([, kind]) => SHEETS[kind].box.h * RACK.w / SHEETS[kind].box.w));
    row.forEach(([id, kind], col) => {
      const sh = SHEETS[kind], k = RACK.w / sh.box.w, ky = h / sh.box.h, ox = col * (RACK.w + RACK.gap);
      const X = (x) => Math.round((ox + (x - sh.box.x) * k) * 10) / 10, Y = (v) => Math.round((y + (v - sh.box.y) * ky) * 10) / 10;
      const ph = h;
      sections[id] = [{ x: ox, y, w: RACK.w, h: Math.round(ph) }];
      titles[id] = sh.title.map((t) => ({ text: t.text, x: X(t.x), y: Y(t.y) }));
      for (const [local, p] of Object.entries(sh.at)) {
        const q = { x: X(p.x), y: Y(p.y), r: Math.round(sh.r * k * 10) / 10 };
        if (p.ly !== undefined) { q.lx = X(p.lx ?? p.x); q.ly = Y(p.ly); }
        if (p.hide) q.hide = p.hide;
        at[id + local] = q;
      }
      for (const l of sh.legends || []) legends.push({ text: l.text, x: X(l.x), y: Y(l.y), section: id });
      width = Math.max(width, ox + RACK.w);
    });
    y += Math.round(h) + RACK.rowGap;
  }
  return { sections, at, titles, legends, w: width, h: y - RACK.rowGap };
}

const A = assemble();

export const TRACED = {
  box: { x: 0, y: 0, w: A.w, h: A.h },
  sections: A.sections, at: A.at, titles: A.titles, legends: A.legends,
  // Sizes in rack units (a panel is 270 wide, 71 mm on the instrument, so about 3.8 a millimetre).
  ink: { label: 12, main: 12, jackLabel: 11, title: 34, jack: 11, led: 6, dots: 1.27 },
  sizes: { switch: { w: 12, h: 24 } },
  // The ELEKTOR FORMANT strip along each panel's foot, as the system drawing prints it (p.90).
  logo: { h: 16, inset: 18 },
};

// The patch a page opens with when its address has none. Not the studio's: photo 10 shows only the panels' lower
// edges. The book's tremolo, an LFO into the VCA's AM input (p.76); every knob at mid.
export const START = { knobs: {}, cables: [{ from: 'lfo1tri', to: 'vcaam' }], src: 'p.76' };
