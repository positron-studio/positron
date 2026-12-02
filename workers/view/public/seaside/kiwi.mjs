// One AM voice from a public KiwiSDR receiver: a websocket of 16-bit PCM, played through a short jitter buffer.
// Each voice is one listener slot on somebody's receiver, so it opens only when asked and closes on every way out.
// Protocol as kiwiclient (github.com/jks-prv/kiwiclient): SET lines out, "MSG" and "SND" frames in.
import { createMorse } from './morse.mjs';

/**
 * @param {AudioContext} ctx
 * @param {AudioNode} out           where the voice plays
 * @param {object} o
 * @param {string} o.id             the receiver's number on the kiwisdr.com proxy, `21088`
 * @param {number} o.khz            the frequency to tune, in kHz
 * @param {string} [o.mode]         `am`, or `usb` for a carrier heard as a tone
 * @param {(s:string, cls?:string)=>void} [o.log]
 * @param {(text:string)=>void} [o.onText]   given, the raw samples are also decoded as Morse and the text so far handed here
 */
export function kiwiVoice(ctx, out, { id, khz, mode = 'am', log = () => {}, onText = null }) {
  // the receivers speak plain ws on :8073 only, so every page goes through the site's relay; a local page uses the
  // deployed one, so the two take the same path (a direct ws from this desk was refused, 2026-12-02)
  const host = `${id}.proxy2.kiwisdr.com:8073`;   // named in the log lines
  const relay = location.protocol === 'https:' ? location.host : 'positron.studio';
  const ws = new WebSocket(`wss://${relay}/kiwi/${id}/${Date.now()}/SND`);
  ws.binaryType = 'arraybuffer';
  const gain = ctx.createGain(); gain.gain.value = 1; gain.connect(out);
  let rate = 12000, morse = null, acked = false, at = 0, alive = 0, closed = false, frames = 0, tuned = khz;
  const send = (s) => { if (ws.readyState === 1) ws.send(s); };
  // am for a station with its own audio (WWV); usb tuned 1 kHz low for a bare carrier or keying, heard as a 1 kHz tone
  const tune = (k) => { tuned = k; send(mode === 'usb' ? `SET mod=usb low_cut=300 high_cut=2700 freq=${(k - 1).toFixed(3)}` : `SET mod=am low_cut=-4500 high_cut=4500 freq=${k.toFixed(3)}`); };
  ws.onopen = () => {
    send('SET auth t=kiwi p=#');
    send('SET ident_user=positron');
    send('SET compression=0');
    send('SET agc=1 hang=0 thresh=-100 slope=6 decay=1000 manGain=50');
    send('SET squelch=0 max=0');
    tune(khz);
    alive = setInterval(() => send('SET keepalive'), 5000);
    log(`radio ${host} ${khz} kHz open`);
  };
  ws.onmessage = (e) => {
    const b = new Uint8Array(e.data), tag = String.fromCharCode(b[0], b[1], b[2]);
    if (tag === 'MSG') {
      const s = new TextDecoder().decode(b.subarray(4));
      // newer firmware says sample_rate=11998.97, older audio_rate=12000
      const r = /(?:audio_rate|sample_rate)=([\d.]+)/.exec(s);
      if (r && !acked) { acked = true; rate = Math.round(+r[1]); send(`SET AR OK in=${rate} out=${ctx.sampleRate}`); }
      if (/(too_busy|badp|down)=[1-9]/.test(s)) log(`radio ${host}: ${s.slice(0, 80)}`, 'bad');
      return;
    }
    if (tag !== 'SND') return;
    // "SND", flags (1), sequence (4), S-meter (2), then big-endian 16-bit samples
    const n = (b.length - 10) >> 1;
    if (n <= 0) return;
    const dv = new DataView(e.data, 10), buf = ctx.createBuffer(1, n, rate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = dv.getInt16(2 * i, false) / 32768;
    if (onText) { morse ||= createMorse({ rate, onChar: (_, t) => onText(t) }); morse.push(ch); }
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(gain);
    const now = ctx.currentTime;
    if (at < now + 0.05) at = now + 0.3;   // a 300 ms cushion, rebuilt after any gap
    src.start(at); at += buf.duration;
    frames++;
  };
  ws.onerror = () => log(`radio ${host}: no connection`, 'bad');
  ws.onclose = () => { clearInterval(alive); if (!closed) log(`radio ${host} closed`); closed = true; };
  return {
    gain, tune, tuned: () => tuned, frames: () => frames, host, khz, text: () => morse?.text() ?? '', wpm: () => morse?.wpm() ?? 0,
    close() { if (closed) return; closed = true; clearInterval(alive); try { ws.close(); } catch { /* gone */ } gain.disconnect(); },
  };
}
