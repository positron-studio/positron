// demo/devices/bullfrog/traced.mjs: where each part of the Bullfrog sits, traced from Erica Synths' blank patch sheet
// (v2in research/studio/manuals/bullfrog-blank-patch-notes.png, 1754 by 1241, a flat drawing of this panel), in that
// image's pixels. Positions only, by the ids in bullfrog.mjs. Photo 08 was traced first and was off by its perspective.

export const TRACED = {
  box: { x: 150, y: 232, w: 1455, h: 776 },
  // a section's heading, from its box's top edge
  pill: { top: 3, h: 16 },
  // A section is one or more boxes of one ground: the VCO is an L around the mixer.
  sections: {
    div: [{ x: 175, y: 260, w: 340, h: 103 }],
    vco: [{ x: 175, y: 370, w: 340, h: 420 }],
    vcofm: [{ x: 175, y: 786, w: 190, h: 198 }],
    vcf: [{ x: 520, y: 370, w: 305, h: 417 }],
    mix: [{ x: 370, y: 791, w: 455, h: 193 }],
    vca: [{ x: 830, y: 370, w: 310, h: 614 }],
    eg1: [{ x: 1145, y: 370, w: 432, h: 222 }],
    eg2: [{ x: 1145, y: 597, w: 432, h: 191 }],
    sh: [{ x: 1145, y: 793, w: 432, h: 191 }],
  },
  // Sizes of the drawn parts in the same pixels: a knob's skirt (r, the cap is 0.77 of it), a jack's nut, a light.
  ink: { label: 11.5, main: 13, jackLabel: 10, pill: 12, jack: 13, led: 9, dots: 1.27 },
  at: {
    divin: { x: 207, y: 341 }, div2: { x: 284, y: 341 }, div4: { x: 343, y: 341 }, div8: { x: 403, y: 341 }, div16: { x: 463, y: 341 },
    div2led: { x: 284, y: 300 }, div4led: { x: 343, y: 300 }, div8led: { x: 403, y: 300 }, div16led: { x: 463, y: 300 },
    tune: { x: 338, y: 490, r: 65 }, voct: { x: 440, y: 588 },
    shape: { x: 266, y: 690, r: 38 }, shapecv: { x: 410, y: 690, r: 38 }, shcv: { x: 370, y: 768 }, pwmcv: { x: 453, y: 768 },
    fmamt: { x: 266, y: 888, r: 38 }, fmin: { x: 325, y: 965 },
    cutoff: { x: 670, y: 490, r: 65 }, vcfin: { x: 568, y: 583 }, vcfcv2: { x: 772, y: 583 },
    cv1lvl: { x: 600, y: 690, r: 38 }, reso: { x: 742, y: 690, r: 38 }, vcfcv1: { x: 568, y: 768 }, vcfout: { x: 710, y: 768 },
    sinelvl: { x: 458, y: 888, r: 38 }, pulselvl: { x: 598, y: 888, r: 38 }, noiselvl: { x: 738, y: 888, r: 38 },
    mixout: { x: 790, y: 824 },
    in1: { x: 418, y: 965 }, sineout: { x: 502, y: 965 }, in2: { x: 557, y: 965 }, pulseout: { x: 641, y: 965 },
    in3: { x: 697, y: 965 }, noiseout: { x: 781, y: 965 },
    vcaoffset: { x: 990, y: 490, r: 65 }, vcain: { x: 885, y: 583 }, vcacv2: { x: 1090, y: 583 },
    vcacv1lvl: { x: 916, y: 690, r: 38 }, drywet: { x: 1060, y: 690, r: 38 }, vcacv1: { x: 885, y: 768 }, dryout: { x: 1030, y: 768 },
    time: { x: 916, y: 888, r: 38 }, feedback: { x: 1060, y: 888, r: 38 }, wetout: { x: 975, y: 965 },
    attackcv: { x: 1188, y: 430 }, attack1: { x: 1246, y: 500, r: 38 }, eg1led: { x: 1303, y: 446 },
    release1: { x: 1390, y: 500, r: 38 }, releasecv: { x: 1446, y: 430 }, loop1: { x: 1510, y: 500 },
    gate1: { x: 1188, y: 575 }, eg1out: { x: 1333, y: 575 }, bpout: { x: 1446, y: 575 },
    attack2: { x: 1246, y: 690, r: 38 }, eg2led: { x: 1303, y: 636 }, release2: { x: 1390, y: 690, r: 38 }, loop2: { x: 1510, y: 690 },
    gate2: { x: 1188, y: 768 }, eg2out: { x: 1333, y: 768 }, eg2bp: { x: 1446, y: 768 },
    rate: { x: 1246, y: 888, r: 38 }, rateled: { x: 1303, y: 836 }, gated: { x: 1390, y: 890 }, gateled: { x: 1446, y: 836 },
    manual: { x: 1512, y: 893 }, shpulse: { x: 1188, y: 965 }, shcvin: { x: 1333, y: 965 }, shout: { x: 1446, y: 965 },
    volume: { x: 1192, y: 318, r: 30 },
  },
  // Switch and button bodies, from the sheet.
  sizes: { switch: { w: 52, h: 76 }, button: { w: 70, h: 60 } },
  // furniture with no id in the description: the voice card slot (from photo 08, the sheet leaves it out)
  slot: { x: 717, y: 282, w: 320, h: 22 },
  // the back's three jacks, on the top row right of VOL as the VCV module has them; the back is not drawn
  backJacks: { audioout: { x: 1330, y: 290 }, cvin: { x: 1420, y: 290 }, gatein: { x: 1510, y: 290 } },
  // between the RX module and the panel
  gap: 24,
};

// The patch in photo 08 (2026-12-08): where each knob pointed (0 is fully left, 1 fully right) and the three cables.
export const PHOTO = {
  knobs: { tune: 0.3, shape: 0.45, shapecv: 0.5, fmamt: 0.45, cutoff: 0.7, cv1lvl: 0.4, reso: 0.55, vcaoffset: 0.6, vcacv1lvl: 0.45,
    drywet: 0.55, time: 0.5, feedback: 0.65, sinelvl: 0.55, pulselvl: 0.4, noiselvl: 0.6, attack1: 0.35, release1: 0.25,
    attack2: 0.4, release2: 0.3, rate: 0.5, volume: 0.4 },
  cables: [{ from: 'mixout', to: 'shcv' }, { from: 'vcfout', to: 'vcain' }, { from: 'eg2out', to: 'vcacv2' }],
};
