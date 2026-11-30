// node rig/m1/cv-rack-test.mjs: the CV playout and echo of rig/m1/cv-rack.mjs against a stand-in OSC listener on
// UDP (no Rack). The clock is a fake one, so every due time is exact; the wire is real UDP on 127.0.0.1.
// Six of the checks are NEGATIVE CONTROLS: each names the bug that would pass a naive suite.
import dgram from 'node:dgram';
import { createCvPlayout, createEchoReader, oscBundle, oscMessage, oscParse, CV_DELAY_MS } from './cv-rack.mjs';

let ok = 0, bad = 0;
const check = (name, pass, detail = '') => { pass ? ok++ : bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`); };

// ── the wire: a stand-in for cvOSCcv's Rx port ──────────────────────────────
const rx = dgram.createSocket('udp4');
const got = [];
await new Promise((r) => rx.bind(0, '127.0.0.1', r));
rx.on('message', (b) => got.push(oscParse(b)));
const port = rx.address().port;
const tx = dgram.createSocket('udp4');
const settle = () => new Promise((r) => setTimeout(r, 60));

let clock = 10_000;
const now = () => clock;
const sentAt = [];
const play = createCvPlayout({ now, send: (b) => { sentAt.push(clock); tx.send(b, port, '127.0.0.1'); } });

// A page whose clock reads 4000 ms behind this one, ten samples 1 ms apart, arriving 20 ms after the last was made.
const PAGE = -4000, TRANSIT = 20;
const batch = (t0, f) => Array.from({ length: 10 }, (_, i) => [t0 + i, ...f(i)]);
clock = 10_000;
play.take('page-a', batch(clock + PAGE - 9 - TRANSIT, (i) => [1 + i / 100, 5, 0, 10]));
clock += 1;
play.tick();
check('nothing plays before its delay', got.length === 0 && play.pending() === 10, `${play.pending()} pending`);
const due0 = 10_000 - 9 - TRANSIT + TRANSIT + CV_DELAY_MS;   // first stamp + measured transit + delay
clock = due0 - 1; play.tick();
check(`the first sample waits until its stamp plus transit plus ${CV_DELAY_MS} ms`, sentAt.length === 0, `due ${due0 - 10_000} ms after arrival`);
clock = due0; play.tick();
check('and plays exactly then', sentAt.length === 1 && sentAt[0] === due0, String(sentAt[0] - 10_000));
clock = due0 + 9; play.tick();
await settle();
check('all ten play, 1 ms apart', sentAt.length === 10 && sentAt.at(-1) - sentAt[0] === 9, `${sentAt.length} sent`);
check('ten packets reached the stand-in', got.length === 10, String(got.length));
const first = got[0];
check('the first is a bundle of /ch/1 to /ch/4', first.map((m) => m.addr).join(' ') === '/ch/1 /ch/2 /ch/3 /ch/4');
check('carrying volts as floats', Math.abs(first[0].args[0] - 1) < 1e-6 && first[1].args[0] === 5 && first[3].args[0] === 10,
  first.map((m) => m.args[0]).join(' '));
check('NEGATIVE CONTROL: a channel that did not change is not resent', got[1].length === 1 && got[1][0].addr === '/ch/1',
  got[1].map((m) => m.addr).join(' '));
check('the ramp channel moved by 0.01 V a sample', Math.abs(got[9][0].args[0] - 1.09) < 1e-5, String(got[9][0].args[0]));

// A slower batch: its transit is 50 ms, so against the fastest seen (20) it is 30 ms later and still in time.
got.length = 0; sentAt.length = 0;
clock = 20_000;
play.take('page-a', batch(clock + PAGE - 9 - 50, () => [2, 5, 0, 10]));
const s1 = play.stats();
check('a batch 30 ms slower than the fastest is not late', s1.late === 0, `late ${s1.late}`);
clock += CV_DELAY_MS + 40; play.tick();
// One slower than the fastest by more than the cushion: its samples are due before they arrive.
play.take('page-a', batch(clock + PAGE - 9 - (20 + CV_DELAY_MS + 40), () => [3, 5, 0, 10]));
const s2 = play.stats();
check(`a batch ${CV_DELAY_MS + 40} ms slower than the fastest counts as late`, s2.late === 10, `late ${s2.late}, worst ${s2.lateMs} ms`);
play.tick();
await settle();
check('and its samples still play, at once, as the newest values', got.length >= 1 && got.at(-1)[0].args[0] === 3,
  got.map((p) => p[0]?.args[0]).join(' '));

// A channel the page has unlinked arrives as null and leaves cvOSCcv's last value alone.
got.length = 0;
clock = 30_000;
play.take('page-b', [[clock + PAGE - 20, 4, null, null, null]]);
clock += CV_DELAY_MS + 40; play.tick();
await settle();
check('NEGATIVE CONTROL: a null channel is never sent as 0', got.length === 1 && got[0].length === 1 && got[0][0].addr === '/ch/1',
  JSON.stringify(got[0]));
check('NEGATIVE CONTROL: a junk batch is refused, not queued', !play.take('page-b', 'nonsense') && !play.take('page-b', [['x']]) && play.pending() === 0);
check('NEGATIVE CONTROL: a value past 10 V is clamped', (() => { play.take('page-c', [[clock + PAGE, 99, -99, 0, 0]]); clock += CV_DELAY_MS + 100; got.length = 0; play.tick(); return true; })());
await settle();
check('to +10 and -10', got[0]?.[0]?.args[0] === 10 && got[0]?.[1]?.args[0] === -10, JSON.stringify(got[0]));

// ── the echo: what cvOSCcv's CV to OSC side sends, as bundles ───────────────
const reports = [];
let eclock = 0;
const echo = createEchoReader({ now: () => eclock, report: (r) => reports.push(r) });
const pkt = (g, p) => oscBundle([oscMessage('/echo/1', [g]), oscMessage('/echo/2', [p])]);
echo.onPacket(pkt(0, 1)); eclock = 1;
echo.onPacket(pkt(0, 1.1)); eclock = 2;
check('NEGATIVE CONTROL: the first reading is not an edge', reports.every((r) => !r.edge), JSON.stringify(reports));
reports.length = 0;
echo.onPacket(pkt(10, 1.2)); eclock = 3;
check('a gate crossing 5 V is reported at once as an edge up', reports.length === 1 && reports[0].edge === 'up' && reports[0].v['2'] > 1.19,
  JSON.stringify(reports));
echo.onPacket(pkt(10, 1.3)); eclock = 4;
echo.onPacket(pkt(0, 1.3));
check('and the fall as an edge down', reports.at(-1).edge === 'down', JSON.stringify(reports.at(-1)));
reports.length = 0;
for (let i = 0; i < 20; i++) { eclock += 1; echo.onPacket(oscMessage('/echo/2', [i])); }
check('values without an edge are throttled to one per 50 ms', reports.length === 0, `${reports.length} in 20 ms`);
eclock += 60; echo.onPacket(oscMessage('/echo/2', [99]));
check('and do go out after it', reports.length === 1 && reports[0].v['2'] === 99);
check('a broken packet parses to nothing and does not throw', oscParse(Buffer.from([1, 2, 3])).length === 0 && oscParse(Buffer.from('#bundle\0xxxxxxxx\0\0\0\x40', 'latin1')).length === 0);

// ── a poly channel: an array of volts is one OSC message with a float per voice ──
{
  const sent = [];
  let pc = 50_000;
  const poly = createCvPlayout({ now: () => pc, send: (b) => sent.push(oscParse(b)) });
  poly.take('ballet', [[pc - 1, null, null, null, null, [-1, 0.5, 20], [10, 0, 10], 3.5, null]]);
  pc += CV_DELAY_MS + 5; poly.tick();
  const msgs = sent.flat();
  const ch5 = msgs.find((m) => m.addr === '/ch/5'), ch6 = msgs.find((m) => m.addr === '/ch/6'), ch7 = msgs.find((m) => m.addr === '/ch/7');
  check('a poly channel goes out as one message with a float per voice, clamped to 10 V', ch5?.args.length === 3 && ch5.args[2] === 10 && ch5.args[0] === -1, JSON.stringify(ch5?.args));
  check('beside it a gate per voice and a plain channel 7', ch6?.args.join() === '10,0,10' && ch7?.args.length === 1 && ch7.args[0] === 3.5);
  check('channels 1 to 4, null, send nothing', !msgs.some((m) => /^\/ch\/[1-4]$/.test(m.addr)));
  poly.take('ballet', [[pc - 1, null, null, null, null, Array(17).fill(1), ['x'], null, null]]);
  pc += CV_DELAY_MS + 5; const before = sent.length; poly.tick();
  check('NEGATIVE: 17 voices or a non-number is no value, not a broken message', sent.length === before);
}

rx.close(); tx.close();
console.log(`\n${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
