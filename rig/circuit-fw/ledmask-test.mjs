// node rig/circuit-fw/ledmask-test.mjs: patch ledmask in emulation, against stock as the control.
// Runs the real compositor loop (0x08009E7C to its DMA call) and the SysEx handler from byte 6, on RAM laid out as at
// reset (.data copied, .bss zero). Also checks, on the stock image, the facts the mask's RAM rests on.
// why: research/circuit-firmware-2026-11-25.md section 12
import { readFileSync } from 'node:fs';
import { readFirmware } from '../../demo/shell/circuit-firmware.mjs';
import { build } from './build.mjs';
import { createCpu } from './emu.mjs';
import { decodeBranch, decodeCondBranch } from './thumb.mjs';

const BASE = 0x08008000, RAM = 0x20000000;
const COMP = 0x08009E7C, COMP_END = 0x08009F14;           // compositor entry, and the call after its loop
const SYSEX_B6 = 0x0801E4B2, TBB = 0x0801E4BC, EXIT = 0x0801E722;
const DATA_SRC = 0x08035F50, DATA_END = 0x20000C1C, BSS_END = 0x20003B34;
const OVERLAY = 0x200021E4, TARGET = 0x20001846, OUT = 0x20000E5C, FLAGS = 0x2000070C;
const CHANMAP = 0x08025A12, CHANNELS = 0x08025832, MASK = 0x20001924;

const stock = readFirmware(new Uint8Array(readFileSync(new URL('../../purchased/circuit-firmware/circuit-firmware-3592.syx', import.meta.url)))).image;
const alone = await build(['ledmask']);
const both = await build(['bend', 'ledmask']);
const patched = readFirmware(alone.out).image, combined = readFirmware(both.out).image;

let pass = 0, fail = 0;
const ok = (name, cond, got) => { cond ? pass++ : fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${cond ? '' : `  (got ${got})`}`); };
const at = (img, a) => img[a - BASE];
const w32 = (img, a) => (at(img, a) | (at(img, a + 1) << 8) | (at(img, a + 2) << 16) | (at(img, a + 3) << 24)) >>> 0;
const chans = (led) => { const s = at(stock, CHANMAP + led); return [0, 1, 2].map((k) => at(stock, CHANNELS + s + k)); };   // R G B

function boot(image) {
  const cpu = createCpu({ image, base: BASE });
  cpu.ram.set(image.subarray(DATA_SRC - BASE, DATA_SRC - BASE + (DATA_END - RAM)), 0);
  return cpu;
}
// One frame: ui and ours are {led: 0xRRGGBB}; ours goes into the target layer raw, as the setter leaves it.
function frame(image, { ui = {}, ours = {}, mask = [], cpu = boot(image) } = {}) {
  const dv = new DataView(cpu.ram.buffer);
  for (const [led, c] of Object.entries(ui)) dv.setUint32(OVERLAY - RAM + 4 * led, c, true);
  for (const [led, c] of Object.entries(ours)) chans(+led).forEach((ch, k) => { cpu.ram[TARGET - RAM + ch] = (c >> (16 - 8 * k)) & 0xFF; });
  for (const led of mask) cpu.ram[MASK - RAM + ((led - 37) >> 3)] |= 1 << ((led - 37) & 7);
  cpu.ram[FLAGS - RAM + 94] = 1; cpu.ram[FLAGS - RAM + 95] = 0;   // a frame is due and the last one went out
  const end = cpu.run(COMP, [COMP_END], 5000);
  const out = cpu.ram.slice(OUT - RAM, OUT - RAM + 224);
  return { end, out, led: (n) => chans(n).reduce((v, ch) => (v << 8) | out[ch], 0) >>> 0 };
}
function sysex(image, bytes, cpu = boot(image)) {
  cpu.ram.set(bytes, 0x10000);
  cpu.r[4] = RAM + 0x10000;
  const before = cpu.ram.slice();
  const end = cpu.run(SYSEX_B6, [TBB, EXIT]);
  const changed = [];
  for (let i = 0; i < before.length; i++) if (before[i] !== cpu.ram[i]) changed.push(RAM + i);
  return { end, r3: cpu.r[3], changed, cpu };
}
const msg = (b6, ...rest) => [0xF0, 0x00, 0x20, 0x29, 0x01, 0x60, b6, ...rest, 0xF7];
const hx = (n) => `0x${(n >>> 0).toString(16)}`;
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// The ground the mask stands on, read from stock.
const used = new Set(); for (let led = 0; led < 69; led++) chans(led).forEach((c) => used.add(c));
let reach = 0; for (let i = 0; i < 256; i++) reach = Math.max(reach, at(stock, CHANNELS + i));
ok('PROOF the 69 LEDs use 207 channels and never 222 or 223', used.size === 207 && !used.has(222) && !used.has(223), used.size);
ok('PROOF no slot of the channel table, 0 to 255 (what command 70 can index), names a channel above 221', reach === 221, reach);
ok('PROOF the mask word 0x20001924 is .bss, so zero at reset', w32(stock, 0x080244E8) === DATA_END && w32(stock, 0x080244EC) === BSS_END && MASK >= DATA_END && MASK + 4 <= BSS_END, hx(w32(stock, 0x080244EC)));
ok('PROOF the target layer is target + 222 and 223, then 2 bytes of padding before the next object at 0x20001928', TARGET + 222 === MASK && w32(stock, 0x0800A0F4) === 0x20001928, hx(TARGET + 222));
let lits = 0;
for (let i = 0; i + 4 <= stock.length; i += 4) { const v = w32(stock, BASE + i); if ((v >= MASK && v < MASK + 4) || (v >= 0x22032480 && v < 0x22032500)) lits++; }
ok('PROOF no word in the image is the mask address or its bit-band alias', lits === 0, lits);
const hookMids = [0x08009EC4, 0x0801E4BA];
let into = 0;
for (let i = 0; i + 4 <= stock.length; i += 2) {
  const a = BASE + i, h = at(stock, a) | (at(stock, a + 1) << 8), b = stock.subarray(i, i + 4);
  const d = decodeBranch(b, a) || decodeCondBranch(b, a);
  if (d && hookMids.includes(d.to)) into++;
  let to = null;
  if ((h & 0xF000) === 0xD000 && (h & 0x0F00) < 0x0E00) { let o = (h & 0xFF) << 1; if (o & 0x100) o -= 0x200; to = a + 4 + o; }
  if ((h & 0xF800) === 0xE000) { let o = (h & 0x7FF) << 1; if (o & 0x800) o -= 0x1000; to = a + 4 + o; }
  if ((h & 0xF500) === 0xB100) to = a + 4 + ((((h >> 9) & 1) << 6) | (((h >> 3) & 31) << 1));
  if (to !== null && hookMids.includes(to)) into++;
}
ok('PROOF no stock branch lands inside either hook', into === 0, into);
let mapMax = 0; for (let led = 0; led < 69; led++) mapMax = Math.max(mapMax, at(stock, CHANMAP + led));
ok('PROOF the dropped uxtb never changed r7: the LED slot is at most 204, so slot + 1 fits a byte', mapMax + 1 < 256, mapMax);
ok('PROOF the stock hook bytes are bhi.w 0x0801E722', decodeCondBranch(stock.subarray(0x0801E4B8 - BASE), 0x0801E4B8)?.to === EXIT, '');

// The compositor, stock as the control.
let s = frame(stock, { ui: { 40: 0xFF00FF } });
ok('CONTROL stock: the loop runs all 69 LEDs to the DMA call', s.end === COMP_END, hx(s.end));
ok('CONTROL stock: UI ff00ff plus ours 0 is ff00ff', s.led(40) === 0xFF00FF, hx(s.led(40)));
s = frame(stock, { ui: { 40: 0xFF00FF }, ours: { 40: 0x00FF00 } });
ok('CONTROL stock: UI ff00ff plus ours 00ff00 is ffffff, the colour cannot be ours', s.led(40) === 0xFFFFFF, hx(s.led(40)));
s = frame(stock, { ui: { 40: 0x80FF10 }, ours: { 40: 0x9001F0 } });
ok('CONTROL stock: each channel is min(255, ui + ours)', s.led(40) === 0xFFFFFF && frame(stock, { ui: { 40: 0x402010 }, ours: { 40: 0x103040 } }).led(40) === 0x505050, hx(s.led(40)));

// Random layers: mask off is byte for byte stock, over all 224 channels.
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) >>> 8;
const ui = {}, ours = {};
for (let led = 0; led < 69; led++) { ui[led] = rnd() & 0xFFFFFF; ours[led] = rnd() & 0xFFFFFF; }
const ctl = frame(stock, { ui, ours });
let p = frame(patched, { ui, ours });
ok('mask off: all 224 output channels equal stock, random UI and target layers', p.end === COMP_END && same(p.out, ctl.out), '');
p = frame(combined, { ui, ours });
ok('mask off, bend and ledmask built together: equal stock', same(p.out, ctl.out), '');

p = frame(patched, { ui: { 40: 0xFFFFFF }, mask: [40] });
ok('mask on, ours black over a fully lit UI LED gives 000000', p.led(40) === 0, hx(p.led(40)));
p = frame(patched, { ui: { 40: 0xFF00FF }, ours: { 40: 0x10FF80 }, mask: [40] });
ok('mask on, ours 10ff80 over UI ff00ff gives exactly 10ff80', p.led(40) === 0x10FF80, hx(p.led(40)));
for (const led of [37, 68]) {
  p = frame(patched, { ui: { [led]: 0xFFFFFF }, ours: { [led]: 0x204060 }, mask: [led] });
  ok(`mask on the edge pad ${led}: exactly ours`, p.led(led) === 0x204060, hx(p.led(led)));
}
p = frame(patched, { ui, ours, mask: [40, 55] });
const others = [...Array(69).keys()].filter((n) => n !== 40 && n !== 55);
ok('mask on 40 and 55 changes those two and no other LED', others.every((n) => p.led(n) === ctl.led(n)) && p.led(40) === ours[40] && p.led(55) === ours[55], '');
const off = new Set([...chans(40), ...chans(55)]);
ok('and no other output channel, of all 224', [...p.out].every((v, ch) => off.has(ch) || v === ctl.out[ch]), '');

// The mask message.
let x = sysex(stock, msg(0x75, 40, 1));
ok('CONTROL stock: 75 goes to the exit and changes no RAM', x.end === EXIT && x.changed.length === 0, `${hx(x.end)} ${x.changed.length}`);
x = sysex(stock, msg(0x74, 40, 63, 0, 0));
ok('CONTROL stock: 74 reaches the tbb with r3 = 4', x.end === TBB && x.r3 === 4, `${hx(x.end)} ${x.r3}`);
for (const b6 of [0x70, 0x71, 0x72, 0x73, 0x74]) {
  x = sysex(patched, msg(b6, 40, 63, 0, 0));
  ok(`patched: ${b6.toString(16)} still reaches the stock tbb with r3 = ${b6 - 0x70}`, x.end === TBB && x.r3 === b6 - 0x70 && x.changed.length === 0, `${hx(x.end)} ${x.r3}`);
}
x = sysex(patched, msg(0x75, 40, 1));
ok('patched: 75 40 1 sets bit 3 of the mask and nothing else in RAM', x.end === EXIT && x.cpu.ram[MASK - RAM] === 0x08 && same(x.changed, [MASK]), `${x.changed.map(hx)} ${x.cpu.ram[MASK - RAM]}`);
x = sysex(patched, msg(0x75, 68, 1), x.cpu);
ok('patched: then 75 68 1 sets bit 31', x.cpu.ram[MASK - RAM + 3] === 0x80 && x.cpu.ram[MASK - RAM] === 0x08, x.cpu.ram[MASK - RAM + 3]);
x = sysex(patched, msg(0x75, 40, 0), x.cpu);
ok('patched: then 75 40 0 clears bit 3 and leaves bit 31', x.cpu.ram[MASK - RAM] === 0 && x.cpu.ram[MASK - RAM + 3] === 0x80, x.cpu.ram[MASK - RAM]);
for (const [led, why] of [[69, 'led 69, past the last'], [127, 'led 127'], [36, 'led 36, a button and not a pad'], [0, 'led 0, Macro 1']]) {
  x = sysex(patched, msg(0x75, led, 1));
  ok(`patched: 75 refuses ${why}, no RAM changed`, x.end === EXIT && x.changed.length === 0, x.changed.map(hx));
}
for (const b6 of [0x76, 0x7F, 0x00, 0x6F]) {
  x = sysex(patched, msg(b6, 40, 1));
  ok(`patched: ${b6.toString(16)} goes to the exit as stock, no RAM changed`, x.end === EXIT && x.changed.length === 0, x.changed.map(hx));
}

// End to end: the mask set by our message, then a frame.
let cpu = boot(patched);
sysex(patched, msg(0x75, 50, 1), cpu);
p = frame(patched, { ui: { 50: 0xFF00FF, 51: 0xFF00FF }, cpu });
ok('end to end: 75 50 1 then a frame shows pad 50 black over the UI and pad 51 as the UI', p.led(50) === 0 && p.led(51) === 0xFF00FF, `${hx(p.led(50))} ${hx(p.led(51))}`);

// Space, and bend still working beside it.
const span = (r) => [r.at, r.at + r.bytes];
const [bA, bB] = both.report.map(span);
ok(`bend [${hx(bA[0])}, ${hx(bA[1])}) and ledmask [${hx(bB[0])}, ${hx(bB[1])}) do not overlap and end by main at 0x08008258`, bA[1] <= bB[0] && bB[1] <= 0x08008258, '');
ok(`ledmask is ${alone.report[0].bytes} B, within the 54 B bend leaves`, alone.report[0].bytes <= 54, alone.report[0].bytes);
let refused = '';
try { await build(['ledmask', 'ledmask']); } catch (e) { refused = e.message; }
ok('the builder refuses ledmask twice in one image', /already used by another patch/.test(refused), refused);
const bendCpu = createCpu({ image: combined, base: BASE, stubs: { 0x0801633C: () => {} } });
bendCpu.ram.set([0, 0, 0, 0, 0, 1], 0x100); bendCpu.ram.set([0xE0, 0x00, 0x40], 0x200);
Object.assign(bendCpu.r, { 3: 0xE0, 4: 0x20000100, 5: 0x20000200, 6: 0 });
bendCpu.run(0x08020508, [0x08020516, 0x0802052A, 0x08020582]);
ok('bend in the combined image: E0 00 40 on Synth 1 writes DSP 727', bendCpu.calls.length === 1 && bendCpu.calls[0].args[1] === 727, JSON.stringify(bendCpu.calls));

console.log(`\nchanged (ledmask alone): ${alone.changed.map(([a, n]) => `${hx(a)}+${n}`).join(' ')}`);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
