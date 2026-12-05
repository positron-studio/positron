// node demo/shell/cloud-history-test.mjs: the cloud's spectrum rows, no browser.
import { createCloudHistory } from './cloud-history.mjs';

let fails = 0, n = 0;
const ok = (c, what) => { n++; if (!c) { fails++; console.log('FAIL', what); } };
const h = createCloudHistory({ cols: 64, rows: 8 });
const quiet = new Uint8Array(1024);
h.push(quiet);
ok(h.level() === 0 && h.head === 1, 'NEGATIVE CONTROL: silence is a flat row');
const tone = new Uint8Array(1024); for (let i = 20; i < 30; i++) tone[i] = 230;
h.push(tone);
const row = h.data.subarray(64, 128);
ok(row.some((v) => v > 0.9) && row.filter((v) => v > 0.5).length < 32, 'a tone lights a few cells, not the row');
const lit = row.findIndex((v) => v > 0.9);
h.push(quiet);
ok(h.data[128 + lit] > 0.6 && h.data[128 + lit] < row[lit], 'a cell falls slowly after the tone stops');
for (let i = 0; i < 10; i++) h.push(quiet);
ok(h.head === (13 % 8), 'the rows wrap round');
console.log(`${n - fails} of ${n} pass`);
process.exit(fails ? 1 : 0);
