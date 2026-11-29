// node rig/m1/screen-rack-test.mjs: the Rack window frames of rig/m1/screen-rack.mjs against a fake capture, a fake
// clock and a fake timer (no Mac, no Rack, no relay). Seven of the checks are NEGATIVE CONTROLS: each names the bug
// that would pass a naive suite (frames that never stop, a queue behind a slow capture, wallpaper sent as a picture).
import { createScreen, SCREEN, NO_PERMISSION } from './screen-rack.mjs';

let ok = 0, bad = 0;
const check = (name, pass, detail = '') => { pass ? ok++ : bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`); };

let clock = 1_000_000;
const now = () => clock;
let tickFn = null, timerMs = null, stops = 0;
const every = (fn, ms) => { tickFn = fn; timerMs = ms; return 1; };
const stopEvery = () => { tickFn = null; stops++; };
// A capture that answers when told to, so "in flight" is a state the test holds open.
let pending = [], captures = 0, jpgSize = 40_000, answer = 'ok';
const capture = ({ quality }) => { captures++; return new Promise((r) => pending.push(() => r(answer === 'ok'
  ? { ok: true, jpg: Buffer.alloc(jpgSize, 7), w: 960, h: 705, quality } : { ok: false, why: answer }))); };
const finish = async () => { await new Promise((r) => setImmediate(r)); const p = pending; pending = []; for (const f of p) f(); await new Promise((r) => setImmediate(r)); };
const step = async (ms) => { clock += ms; const r = tickFn?.(); await r; };

const relay = [], direct = [];
const screen = createScreen({ capture, now, every, stopEvery });
const relayPath = (f) => { relay.push(f); return true; };

// ── nothing before a page asks ──────────────────────────────────────────────
check('no timer and no capture before any page asks', tickFn === null && captures === 0);

screen.ask('page-a', 'relay', relayPath);
check(`asking starts one timer at ${SCREEN.fps} frames a second`, typeof tickFn === 'function' && timerMs === Math.round(1000 / SCREEN.fps), `${timerMs} ms`);
let t = step(250); await finish(); await t;
check('one tick, one capture, one frame in the room', captures === 1 && relay.length === 1 && relay[0].type === 'screen.frame', `${relay.length} frames`);
const f0 = relay[0];
check('the frame is base64 JPEG with its size and number', f0.n === 1 && f0.bytes === jpgSize && Buffer.from(f0.jpg, 'base64').length === jpgSize && f0.w === 960);

// ── drop, never queue: a capture still running when the next tick comes ─────
t = step(250);                       // capture 2 starts and is held open
await step(250); await step(250); await step(250);   // three ticks while it runs
check('ticks during a running capture start no second capture (NEGATIVE CONTROL: a queue)', captures === 2, `${captures} captures`);
check('and are counted as dropped', screen.stats().dropped === 3, `${screen.stats().dropped} dropped`);
await finish(); await t;
check('when it lands, exactly one frame goes out, not four', relay.length === 2, `${relay.length} frames`);

// ── the rate: never more frames than ticks ──────────────────────────────────
relay.length = 0;
for (let i = 0; i < 8; i++) { const x = step(250); await finish(); await x; }
check(`8 ticks in 2 s give at most 8 frames, ${SCREEN.fps} a second (NEGATIVE CONTROL: a loop that captures as fast as it can)`, relay.length === 8, `${relay.length}`);

// ── the byte budget ────────────────────────────────────────────────────────
relay.length = 0;
jpgSize = 170_000;                   // 227 kB of base64 a frame, 907 kB/s at 4 a second: inside a 1 MB/s budget
for (let i = 0; i < 8; i++) { const x = step(250); await finish(); await x; }
const b64 = relay.reduce((s, f) => s + f.jpg.length, 0);
check('frames of 170 kB still fit the 1 MB/s budget', relay.length >= 7, `${relay.length} frames, ${b64} chars`);
const shrunk = relay.at(-1).q < SCREEN.quality;
relay.length = 0;
let tick2 = null;
const s2 = createScreen({ capture, now, every: (fn) => { tick2 = fn; return 2; }, stopEvery: () => { tick2 = null; }, bytesPerSec: 300_000 });
const r2 = [];
s2.ask('page-x', 'relay', (f) => { r2.push(f); return true; });
for (let i = 0; i < 20; i++) { clock += 250; const x = tick2?.(); await finish(); await x; }
clock -= 5000;   // the main screen's clock did not see those 5 s
const sent2 = r2.reduce((s, f) => s + f.jpg.length, 0);
check('a 300 kB/s budget holds 5 s of 227 kB frames to about 1.9 MB, not 4.5 MB (NEGATIVE CONTROL: no budget)', sent2 <= 300_000 * 5 + 227_000 * 2 && r2.length < 20, `${r2.length} frames, ${sent2} chars`);
s2.stop('test');

// ── the size cap ───────────────────────────────────────────────────────────
check('a frame over maxJpeg lowers the quality of the next', shrunk, `q ${SCREEN.quality} to lower`);
relay.length = 0;
const dropBefore = screen.stats().dropped;
jpgSize = 200_000;                   // 266,668 base64 chars, over the 240,000 cap
{ const x = step(250); await finish(); await x; }
check('a frame over the message cap is dropped, never sent (NEGATIVE CONTROL: the relay or ctl refuses it silently)', relay.length === 0 && screen.stats().dropped === dropBefore + 1);
jpgSize = 40_000;

// ── no permission: say so, do not send a picture ───────────────────────────
relay.length = 0;
answer = NO_PERMISSION;
for (let i = 0; i < 4; i++) { const x = step(250); await finish(); await x; }
check('no permission sends no frame (NEGATIVE CONTROL: wallpaper as a picture)', !relay.some((f) => f.type === 'screen.frame'));
check('and says `no permission` once, not every tick', relay.filter((f) => f.type === 'screen.state').length === 1 && relay[0].why === NO_PERMISSION, `${relay.length} said`);
clock += SCREEN.sayEveryMs;
{ const x = step(250); await finish(); await x; }
check('and again after a while, for a page that joined since', relay.filter((f) => f.why === NO_PERMISSION).length === 2);
answer = 'ok';

// ── two paths, one send each ───────────────────────────────────────────────
relay.length = 0;
screen.ask('page-b', 'relay', relayPath);
screen.ask('rtc-p1', 'direct:p1', (f) => { direct.push(f); return true; });
{ const x = step(250); await finish(); await x; }
check('two relay pages share one room send', relay.length === 1, `${relay.length}`);
check('a direct page gets its own copy on its own path', direct.length === 1 && direct[0].n === relay[0].n);
screen.leave('rtc-p1');
{ const x = step(250); await finish(); await x; }
check('a direct page that leaves gets nothing more', direct.length === 1 && relay.length === 2);

// ── stop on leave, and on silence ──────────────────────────────────────────
screen.leave('page-a'); screen.leave('page-b');
check('the last page leaving stops the timer', tickFn === null && screen.watching === 0);
const c0 = captures;
clock += 5000;
check('and nothing is captured after (NEGATIVE CONTROL: frames that never stop)', captures === c0);
screen.ask('page-c', 'relay', relayPath);
clock += SCREEN.idleMs - 1; screen.sweep();
check('a page silent for less than 20 s is still watched', screen.watching === 1);
clock += 2; screen.sweep();
check('a page silent for 20 s is dropped and the timer stops (NEGATIVE CONTROL: a closed tab keeps the Mac capturing)', screen.watching === 0 && tickFn === null);
screen.ask('page-d', 'relay', relayPath);
const before = relay.length, c1 = captures;
t = step(250);
await new Promise((r) => setImmediate(r));
screen.leave('page-d');
await finish(); await t;
check('a capture that lands after the page left is not sent', captures === c1 + 1 && relay.length === before, `${relay.length - before} sent`);

console.log(`\n${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
