// A strict Thumb-2 interpreter for the few instructions our hooks and the stock code around them use.
// Anything else throws, so a test can never pass by skipping an instruction it does not know.
// Stock functions are stubbed by address: a call records its arguments and returns.
// why: plans/plan-circuit-firmware.md section 4 (no Unicorn for JS; new scripts are .mjs)

const u32 = (x) => x >>> 0;
const BB = 0x22000000, BB_END = 0x24000000;   // Cortex-M3 SRAM bit-band alias: one word per bit of 0x20000000+

function expandImm(i, imm3, imm8) {   // ThumbExpandImm
  const imm12 = (i << 11) | (imm3 << 8) | imm8;
  if ((imm12 >> 10) === 0) {
    const t = (imm12 >> 8) & 3;
    if (t === 0) return imm8;
    if (t === 1) return (imm8 << 16) | imm8;
    if (t === 2) return u32((imm8 << 24) | (imm8 << 8));
    return u32((imm8 << 24) | (imm8 << 16) | (imm8 << 8) | imm8);
  }
  const v = 0x80 | (imm12 & 0x7F), rot = imm12 >> 7;
  return u32((v >>> rot) | (v << (32 - rot)));
}

export function createCpu({ image, base, ram = new Uint8Array(0x20000), ramBase = 0x20000000, stubs = {} }) {
  const r = new Array(16).fill(0);
  const f = { N: 0, Z: 0, C: 0, V: 0 };
  const calls = [];
  const inRam = (a) => a >= ramBase && a < ramBase + ram.length;
  const alias = (a) => { const off = (a - BB) >>> 2; return { at: ramBase + (off >>> 3), bit: off & 7 }; };
  const read8 = (a) => {
    if (a >= base && a < base + image.length) return image[a - base];
    if (inRam(a)) return ram[a - ramBase];
    if (a >= BB && a < BB_END) { const { at, bit } = alias(a); if (inRam(at)) return (ram[at - ramBase] >> bit) & 1; }
    throw new Error(`read outside memory at 0x${a.toString(16)}`);
  };
  const read16 = (a) => read8(a) | (read8(a + 1) << 8);
  const read32 = (a) => {
    if (a >= BB && a < BB_END) return read8(a);
    return u32(read16(a) | (read16(a + 2) << 16));
  };
  const write8 = (a, v) => {
    if (inRam(a)) { ram[a - ramBase] = v & 0xFF; return; }
    throw new Error(`write outside RAM at 0x${a.toString(16)}`);
  };
  const write32 = (a, v) => {
    if (a >= BB && a < BB_END) {
      const { at, bit } = alias(a);
      if (!inRam(at)) throw new Error(`bit-band write outside RAM at 0x${a.toString(16)}`);
      ram[at - ramBase] = (v & 1) ? ram[at - ramBase] | (1 << bit) : ram[at - ramBase] & ~(1 << bit);
      return;
    }
    for (let k = 0; k < 4; k++) write8(a + k, v >>> (8 * k));
  };
  const nz = (v) => { f.N = (v >>> 31) & 1; f.Z = u32(v) === 0 ? 1 : 0; };
  const subFlags = (a, b) => {
    const res = u32(a - b);
    nz(res); f.C = u32(a) >= u32(b) ? 1 : 0;
    f.V = (((a ^ b) & (a ^ res)) >>> 31) & 1;
    return res;
  };
  const addFlags = (a, b) => {
    const res = u32(a + b);
    nz(res); f.C = a + b > 0xFFFFFFFF ? 1 : 0;
    f.V = ((~(a ^ b) & (a ^ res)) >>> 31) & 1;
    return res;
  };
  const cond = (c) => [f.Z, !f.Z, f.C, !f.C, f.N, !f.N, f.V, !f.V, f.C && !f.Z, !f.C || f.Z,
    f.N === f.V, f.N !== f.V, !f.Z && f.N === f.V, f.Z || f.N !== f.V, 1][c];
  const branch32 = (h1, h2, pc) => {
    const S = (h1 >> 10) & 1, J1 = (h2 >> 13) & 1, J2 = (h2 >> 11) & 1;
    let imm = (S << 24) | ((1 - (J1 ^ S)) << 23) | ((1 - (J2 ^ S)) << 22) | ((h1 & 0x3FF) << 12) | ((h2 & 0x7FF) << 1);
    if (S) imm -= 1 << 25;
    return u32(pc + 4 + imm);
  };
  let itq = [];   // conditions still to apply from an IT instruction

  function step() {
    const pc = r[15];
    if (stubs[pc]) { calls.push({ at: pc, args: r.slice(0, 4) }); stubs[pc](r); r[15] = u32(r[14] & ~1); return; }
    const h1 = read16(pc);
    const wide = (h1 >>> 11) >= 0x1D;
    // inside an IT block a 16-bit data op does not set flags, and a false condition skips the instruction
    const inIt = itq.length > 0;
    if (inIt && !cond(itq.shift())) { r[15] = pc + (wide ? 4 : 2); return; }
    const setf = !inIt;
    if (wide) {   // 32-bit
      const h2 = read16(pc + 2);
      if ((h1 & 0xF800) === 0xF000 && (h2 & 0x8000)) {
        const to = branch32(h1, h2, pc);
        if ((h2 & 0xD000) === 0xD000) { r[14] = u32((pc + 4) | 1); r[15] = to; return; }
        if ((h2 & 0xD000) === 0x9000) { r[15] = to; return; }
        if ((h2 & 0xD000) === 0x8000 && ((h1 >> 6) & 15) < 14) {   // B<cond>.W (T3)
          const S = (h1 >> 10) & 1, J1 = (h2 >> 13) & 1, J2 = (h2 >> 11) & 1;
          let imm = (S << 20) | (J2 << 19) | (J1 << 18) | ((h1 & 0x3F) << 12) | ((h2 & 0x7FF) << 1);
          if (S) imm -= 1 << 21;
          r[15] = cond((h1 >> 6) & 15) ? u32(pc + 4 + imm) : pc + 4; return;
        }
      }
      const i = (h1 >> 10) & 1, rn = h1 & 15, rd = (h2 >> 8) & 15, imm3 = (h2 >> 12) & 7, imm8 = h2 & 0xFF;
      const rt = h2 >>> 12, imm12 = h2 & 0xFFF;
      if ((h1 & 0xFFF0) === 0xE8D0 && (h2 & 0xFFF0) === 0xF000) {   // tbb [rn, rm]
        if (rn !== 15) throw new Error('tbb: only [pc, rm] is supported');
        r[15] = u32(pc + 4 + 2 * read8(pc + 4 + r[h2 & 15])); return;
      }
      if ((h1 & 0xFBF0) === 0xF240 && !(h2 & 0x8000)) { r[rd] = ((h1 & 15) << 12) | (i << 11) | (imm3 << 8) | imm8; r[15] = pc + 4; return; }   // movw
      if ((h1 & 0xFBF0) === 0xF200 && !(h2 & 0x8000)) { r[rd] = u32(r[rn] + ((i << 11) | (imm3 << 8) | imm8)); r[15] = pc + 4; return; }   // addw
      if ((h1 & 0xFBE0) === 0xF1A0 && !(h2 & 0x8000)) {   // sub.w imm, cmp.w when rd is pc
        const v = expandImm(i, imm3, imm8);
        if (rd === 15) { if (!(h1 & 0x10)) throw new Error('sub.w into pc'); subFlags(r[rn], v); r[15] = pc + 4; return; }
        r[rd] = (h1 & 0x10) ? subFlags(r[rn], v) : u32(r[rn] - v); r[15] = pc + 4; return;
      }
      if ((h1 & 0xFBEF) === 0xF04F && !(h2 & 0x8000)) {   // mov.w imm
        r[rd] = expandImm(i, imm3, imm8); if (h1 & 0x10) nz(r[rd]); r[15] = pc + 4; return;
      }
      if ((h1 & 0xFBE0) === 0xF000 && !(h2 & 0x8000)) {   // and.w imm
        if (rd === 15) throw new Error('tst.w is not supported');
        r[rd] = u32(r[rn] & expandImm(i, imm3, imm8)); if (h1 & 0x10) nz(r[rd]); r[15] = pc + 4; return;
      }
      if ((h1 & 0xFFE0) === 0xEA40 && !(h2 & 0x8000)) {   // orr.w reg, shifted
        const rm = h2 & 15, type = (h2 >> 4) & 3, sh = (imm3 << 2) | ((h2 >> 6) & 3);
        if (type !== 0) throw new Error('orr.w: only lsl is supported');
        r[rd] = u32(r[rn] | (r[rm] << sh)); if (h1 & 0x10) nz(r[rd]); r[15] = pc + 4; return;
      }
      if ((h1 & 0xFFF0) === 0xEB00 && !(h2 & 0x8000)) {   // add.w reg, shifted, no flags
        const rm = h2 & 15, type = (h2 >> 4) & 3, sh = (imm3 << 2) | ((h2 >> 6) & 3);
        if (type !== 0 || rd === 15) throw new Error('add.w: only lsl into a low or high register is supported');
        r[rd] = u32(r[rn] + (r[rm] << sh)); r[15] = pc + 4; return;
      }
      if ((h1 & 0xFFF0) === 0xFBB0 && (h2 & 0xF0F0) === 0xF0F0) {   // udiv
        const d = r[h2 & 15]; r[rd] = d === 0 ? 0 : Math.floor(r[rn] / d) >>> 0; r[15] = pc + 4; return;
      }
      // loads and stores, imm12 and [rn, rm, lsl #n]
      const op = h1 & 0xFFF0, imm = (op & 0x0080) !== 0;   // F88x/F89x/F8Cx/F8Dx: imm12; F80x/F81x/F84x/F85x: register
      const reg = !imm && (h2 & 0x0FC0) === 0, ea = reg ? u32(r[rn] + (r[h2 & 15] << ((h2 >> 4) & 3))) : u32(r[rn] + imm12);
      if (rn === 15) throw new Error(`pc-relative wide load at 0x${pc.toString(16)} is not supported`);
      if ((op === 0xF890) || (op === 0xF810 && reg)) { r[rt] = read8(ea); r[15] = pc + 4; return; }   // ldrb.w
      if ((op === 0xF880) || (op === 0xF800 && reg)) { write8(ea, r[rt]); r[15] = pc + 4; return; }   // strb.w
      if ((op === 0xF8D0) || (op === 0xF850 && reg)) { r[rt] = read32(ea); r[15] = pc + 4; return; }   // ldr.w
      if ((op === 0xF8C0) || (op === 0xF840 && reg)) { write32(ea, r[rt]); r[15] = pc + 4; return; }   // str.w
      throw new Error(`unsupported 32-bit 0x${h1.toString(16)} 0x${h2.toString(16)} at 0x${pc.toString(16)}`);
    }
    const lo = (n) => (h1 >> n) & 7;
    if ((h1 & 0xF800) === 0x2800) { subFlags(r[lo(8)], h1 & 0xFF); r[15] = pc + 2; return; }   // cmp imm
    if ((h1 & 0xF800) === 0x2000) { r[lo(8)] = h1 & 0xFF; if (setf) nz(h1 & 0xFF); r[15] = pc + 2; return; }   // movs imm
    if ((h1 & 0xF800) === 0x3000) { const d = lo(8); r[d] = setf ? addFlags(r[d], h1 & 0xFF) : u32(r[d] + (h1 & 0xFF)); r[15] = pc + 2; return; }   // adds imm8
    if ((h1 & 0xF800) === 0x3800) { const d = lo(8); r[d] = setf ? subFlags(r[d], h1 & 0xFF) : u32(r[d] - (h1 & 0xFF)); r[15] = pc + 2; return; }   // subs imm8
    if ((h1 & 0xFE00) === 0x1C00) { const v = lo(6); r[h1 & 7] = setf ? addFlags(r[lo(3)], v) : u32(r[lo(3)] + v); r[15] = pc + 2; return; }   // adds imm3
    if ((h1 & 0xFFC0) === 0x4280) { subFlags(r[h1 & 7], r[lo(3)]); r[15] = pc + 2; return; }   // cmp reg
    if ((h1 & 0xFF00) === 0x4400 || (h1 & 0xFF00) === 0x4600) {   // add, mov with high registers
      const d = (h1 & 7) | ((h1 >> 4) & 8), m = (h1 >> 3) & 15;
      if (d === 15 || m === 15) throw new Error('add/mov with pc is not supported');
      r[d] = (h1 & 0x0200) ? r[m] : u32(r[d] + r[m]); r[15] = pc + 2; return;
    }
    if ((h1 & 0xF800) === 0x4800) { r[lo(8)] = read32(u32(((pc + 4) & ~3) + (h1 & 0xFF) * 4)); r[15] = pc + 2; return; }   // ldr literal
    if ((h1 & 0xF000) === 0x5000) {   // ldr, str, ldrb, strb [rn, rm]
      const ea = u32(r[lo(3)] + r[lo(6)]), t = h1 & 7, op = (h1 >> 9) & 7;
      if (op === 0) write32(ea, r[t]); else if (op === 2) write8(ea, r[t]);
      else if (op === 4) r[t] = read32(ea); else if (op === 6) r[t] = read8(ea);
      else throw new Error(`unsupported 16-bit 0x${h1.toString(16)} at 0x${pc.toString(16)}`);
      r[15] = pc + 2; return;
    }
    if ((h1 & 0xF800) === 0x6800) { r[h1 & 7] = read32(u32(r[lo(3)] + ((h1 >> 6) & 31) * 4)); r[15] = pc + 2; return; }   // ldr imm
    if ((h1 & 0xF800) === 0x6000) { write32(u32(r[lo(3)] + ((h1 >> 6) & 31) * 4), r[h1 & 7]); r[15] = pc + 2; return; }   // str imm
    if ((h1 & 0xF800) === 0x7800) { r[h1 & 7] = read8(u32(r[lo(3)] + ((h1 >> 6) & 31))); r[15] = pc + 2; return; }   // ldrb imm
    if ((h1 & 0xF800) === 0x7000) { write8(u32(r[lo(3)] + ((h1 >> 6) & 31)), r[h1 & 7]); r[15] = pc + 2; return; }   // strb imm
    if ((h1 & 0xF800) === 0x8800) { r[h1 & 7] = read16(u32(r[lo(3)] + ((h1 >> 6) & 31) * 2)); r[15] = pc + 2; return; }   // ldrh imm
    if ((h1 & 0xFFC0) === 0xB2C0) { r[h1 & 7] = r[lo(3)] & 0xFF; r[15] = pc + 2; return; }   // uxtb
    if ((h1 & 0xF500) === 0xB100) {   // cbz, cbnz
      const off = (((h1 >> 9) & 1) << 6) | (((h1 >> 3) & 31) << 1), zero = r[h1 & 7] === 0;
      r[15] = zero !== !!(h1 & 0x0800) ? pc + 4 + off : pc + 2; return;
    }
    if ((h1 & 0xFF00) === 0xBF00 && (h1 & 15)) {   // it
      const fc = (h1 >> 4) & 15, mask = h1 & 15, n = 4 - Math.log2(mask & -mask);
      itq = [fc];
      for (let k = 1; k < n; k++) itq.push(((mask >> (4 - k)) & 1) === (fc & 1) ? fc : fc ^ 1);
      r[15] = pc + 2; return;
    }
    if ((h1 & 0xF800) === 0x0000 && (h1 & 0x07C0)) {   // lsls imm
      const sh = (h1 >> 6) & 31, v = r[lo(3)];
      r[h1 & 7] = u32(v << sh); if (setf) { f.C = (v >>> (32 - sh)) & 1; nz(r[h1 & 7]); } r[15] = pc + 2; return;
    }
    if ((h1 & 0xF000) === 0xD000 && (h1 & 0x0F00) < 0x0E00) {   // b<cond>
      let off = (h1 & 0xFF) << 1; if (off & 0x100) off -= 0x200;
      r[15] = cond((h1 >> 8) & 15) ? u32(pc + 4 + off) : pc + 2; return;
    }
    if ((h1 & 0xF800) === 0xE000) { let off = (h1 & 0x7FF) << 1; if (off & 0x800) off -= 0x1000; r[15] = u32(pc + 4 + off); return; }   // b
    throw new Error(`unsupported 16-bit 0x${h1.toString(16)} at 0x${pc.toString(16)}`);
  }

  function run(from, stops, limit = 500) {
    r[15] = from; itq = [];
    for (let n = 0; n < limit; n++) { if (stops.includes(r[15]) && !itq.length) return r[15]; step(); }
    throw new Error(`no stop reached in ${limit} steps, pc 0x${r[15].toString(16)}`);
  }
  return { r, f, ram, calls, run };
}
