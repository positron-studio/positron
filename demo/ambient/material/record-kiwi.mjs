// node demo/ambient/material/record-kiwi.mjs <khz> <mode> <seconds> <out.wav>: one signal from Seaside's public KiwiSDR
// receiver (Lynnwood, kiwisdr.com proxy 21762) through the site's /kiwi/ relay, written as 16-bit mono WAV at the
// receiver's rate, with the Morse decoded on the way so a dead frequency shows. One listener slot, closed on every way
// out. Recorded once so the ambient blocks never open the receiver again (plans/plan-building-blocks.md section 11.2).
import { writeFileSync } from 'node:fs';
import { createMorse } from '../../seaside/morse.mjs';

const [khzArg, mode = 'usb', secs = '120', out] = process.argv.slice(2);
const khz = Number(khzArg), RX = '21762';
if (!khz || !out) { console.error('usage: record-kiwi.mjs <khz> <usb|am> <seconds> <out.wav>'); process.exit(2); }
const ws = new WebSocket(`wss://positron.studio/kiwi/${RX}/${Date.now()}/SND`);
ws.binaryType = 'arraybuffer';
const chunks = [];
let rate = 12000, acked = false, alive = 0, n = 0, sum = 0, morse = null;
const send = (s) => { if (ws.readyState === 1) ws.send(s); };
const done = () => {
  clearInterval(alive); try { ws.close(); } catch { /* gone */ }
  const pcm = Buffer.concat(chunks), h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  writeFileSync(out, Buffer.concat([h, pcm]));
  const rms = n ? Math.sqrt(sum / n) : 0;
  console.log(JSON.stringify({ khz, mode, seconds: +(n / rate).toFixed(1), rate, rmsDb: rms ? +(20 * Math.log10(rms)).toFixed(1) : null, wpm: morse?.wpm() ?? 0, text: (morse?.text() ?? '').slice(-160) }));
  process.exit(0);
};
ws.onopen = () => {
  send('SET auth t=kiwi p=#'); send('SET ident_user=positron'); send('SET compression=0');
  send('SET agc=1 hang=0 thresh=-100 slope=6 decay=1000 manGain=50'); send('SET squelch=0 max=0');
  send(mode === 'usb' ? `SET mod=usb low_cut=300 high_cut=2700 freq=${(khz - 1).toFixed(3)}` : `SET mod=am low_cut=-4500 high_cut=4500 freq=${khz.toFixed(3)}`);
  alive = setInterval(() => send('SET keepalive'), 5000);
  setTimeout(done, Number(secs) * 1000 + 1500);
};
ws.onmessage = (e) => {
  const b = new Uint8Array(e.data), tag = String.fromCharCode(b[0], b[1], b[2]);
  if (tag === 'MSG') {
    const s = new TextDecoder().decode(b.subarray(4)), r = /(?:audio_rate|sample_rate)=([\d.]+)/.exec(s);
    if (r && !acked) { acked = true; rate = Math.round(+r[1]); send(`SET AR OK in=${rate} out=48000`); }
    if (/(too_busy|badp|down)=[1-9]/.test(s)) { console.error(`receiver: ${s.slice(0, 80)}`); done(); }
    return;
  }
  if (tag !== 'SND' || b.length <= 10) return;
  const dv = new DataView(e.data, 10), m = (b.length - 10) >> 1, f = new Float32Array(m), le = Buffer.alloc(m * 2);
  for (let i = 0; i < m; i++) { const v = dv.getInt16(2 * i, false); le.writeInt16LE(v, 2 * i); f[i] = v / 32768; sum += f[i] * f[i]; }
  n += m; chunks.push(le);
  (morse ||= createMorse({ rate })).push(f);
};
ws.onerror = () => { console.error('no connection to the relay'); done(); };
process.on('SIGINT', done);
