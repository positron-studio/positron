// demo/devices/bullfrog/engine/presets.mjs: the manual's own patches as addresses the engine reads (parseAddress).
// The cables are the manual's words; its knob settings are pictures on the page, so every knob value here is read
// off those pictures by eye and is a GUESS, as are the engine's laws they go through (sections.mjs GUESSES).
// Knobs are 0 to 1 of travel: 0 is fully counterclockwise, 0.5 is 12 o'clock, 0.6 is 1 PM, 0.8 is 3 PM.

const MIX_VCF_VCA = 'mixout-vcfin,vcfout-vcain';

export const PRESETS = [
  { id: 'filter', name: 'Pulse through the filter', page: 'p.38',
    address: `#patch=${MIX_VCF_VCA}&knobs=sinelvl:0.5,pulselvl:0.8,cutoff:0.55,reso:0,vcaoffset:1,volume:0.7` },
  { id: 'resonance', name: 'Filter with resonance', page: 'p.39',
    address: `#patch=${MIX_VCF_VCA}&knobs=sinelvl:0.5,pulselvl:0.8,cutoff:0.5,reso:0.6,vcaoffset:1,volume:0.7` },
  { id: 'singing', name: 'Filter singing alone', page: 'p.39',
    address: '#patch=vcfout-vcain&knobs=cutoff:0.5,reso:0.85,vcaoffset:1,volume:0.7' },
  { id: 'loudness', name: 'Loudness by VCA OFFSET', page: 'p.43',
    address: `#patch=${MIX_VCF_VCA}&knobs=sinelvl:0.5,pulselvl:0.8,cutoff:0.7,reso:0,vcaoffset:0.75,volume:0.7` },
  { id: 'clocked', name: 'S&H clock plays EG 1', page: 'p.53',
    address: `#patch=${MIX_VCF_VCA},eg1out-vcacv1,shpulse-gate1,eg2bp-releasecv`
      + '&knobs=sinelvl:0.5,pulselvl:0.8,cutoff:0.55,reso:0.3,vcaoffset:0,vcacv1lvl:1,rate:0.45,attack1:0.1,release1:0.45,attack2:0.75,release2:0.75,volume:0.7'
      + '&switches=loop1:FREE,loop2:LOOP' },
  // OURS, not the manual's: no page shows it. The 'clocked' voice with its clock unplugged, so GATE 1 is on its normal
  // (MANUAL GATE, GATE IN and MIDI) and the back panel's GATE IN plays EG 1 into the VCA; a short release, so a
  // gate that drops for 50 ms between notes is heard as a new note. The page picks it when voltergeist starts.
  { id: 'played', name: 'GATE IN plays EG 1', page: null, ours: true,
    address: `#patch=${MIX_VCF_VCA},eg1out-vcacv1`
      + '&knobs=sinelvl:0.5,pulselvl:0.8,cutoff:0.5,reso:0.3,vcaoffset:0,vcacv1lvl:1,attack1:0.1,release1:0.35,volume:0.7'
      + '&switches=loop1:FREE' },
];
