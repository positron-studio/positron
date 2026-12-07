// node live-setup.mjs [instrument] [track]: ready Live for remote play over OSC. LIVE_HOST=<ip> from another machine.
// Live's audio output device has no LOM API; the studio agent's tap captures whatever device Live plays to.
// why: lessons/rig-m1.md#live-setup
import { ask, whyNoAnswer } from './live-osc.mjs';

const INSTRUMENT = process.argv[2] || 'Drift';
const TRACK = Number(process.argv[3] || 0);
const show = (label, v) => console.log(`  ${label.padEnd(12)} ${JSON.stringify(v)}`);

const names = await ask('/live/song/get/track_names');
if (!names) { console.log(await whyNoAnswer()); process.exit(1); }

// An instrument first: a track with no device makes no sound however well the
// MIDI arrives, and every other step here would still read as "configured".
const loaded = await ask('/live/browser/load', [TRACK, INSTRUMENT]);
show('instrument', loaded);

await ask('/live/track/set/input_routing_type', [TRACK, 'IAC Driver (Bus 1)']);
await ask('/live/track/set/arm', [TRACK, 1]);
await ask('/live/track/set/current_monitoring_state', [TRACK, 0]);   // 0 = In

// Read back rather than trusting the setters, which do not reply at all.
show('input', await ask('/live/track/get/input_routing_type', [TRACK]));
show('armed', await ask('/live/track/get/arm', [TRACK]));
show('monitoring', await ask('/live/track/get/current_monitoring_state', [TRACK]));
show('devices', await ask('/live/track/get/devices/name', [TRACK]));
console.log('\nThen: node rig/m1/live-check.mjs plays a chord and reads it back through the tap.');
process.exit(0);
