// WAV reader: PCM 16, 24, 32 bit and float 32, any channel count, plain or WAVE_FORMAT_EXTENSIBLE.

import { readFileSync } from 'node:fs';

export function parseWav(buf) {
  const b = Buffer.from(buf);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a RIFF WAVE file');
  let fmt = null, data = null;
  for (let p = 12; p + 8 <= b.length;) {
    const id = b.toString('ascii', p, p + 4), body = p + 8;
    const size = Math.min(b.readUInt32LE(p + 4), b.length - body); // a recorder cut off mid write
    if (id === 'fmt ') {
      let format = b.readUInt16LE(body);
      if (format === 0xFFFE) format = b.readUInt16LE(body + 24); // first two bytes of the sub format GUID
      fmt = { format, nch: b.readUInt16LE(body + 2), fs: b.readUInt32LE(body + 4), align: b.readUInt16LE(body + 12), bits: b.readUInt16LE(body + 14) };
    } else if (id === 'data') data = { at: body, size };
    p = body + size + (size & 1);
  }
  if (!fmt || !data) throw new Error('WAV has no fmt or no data chunk');
  const { format, nch, fs, align, bits } = fmt;
  const read = format === 3 && bits === 32 ? (o) => b.readFloatLE(o)
    : format === 1 && bits === 16 ? (o) => b.readInt16LE(o) / 32768
    : format === 1 && bits === 24 ? (o) => b.readIntLE(o, 3) / 8388608
    : format === 1 && bits === 32 ? (o) => b.readInt32LE(o) / 2147483648 : null;
  if (!read) throw new Error(`WAV format ${format} at ${bits} bits is not handled`);
  const frames = Math.floor(data.size / align);
  const channels = Array.from({ length: nch }, (_, c) => Float64Array.from({ length: frames }, (_, i) => read(data.at + i * align + c * bits / 8)));
  return { fs, channels };
}

export function readChannel(path, ch = 0) {
  const w = parseWav(readFileSync(path));
  if (ch >= w.channels.length) throw new Error(`${path} has ${w.channels.length} channels, asked for channel ${ch}`);
  return { x: w.channels[ch], fs: w.fs };
}
