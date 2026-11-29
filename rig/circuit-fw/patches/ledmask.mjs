// Patch C2: our SysEx colour replaces the UI's on chosen pads. Stock adds the two layers, so a lit pad cannot change.
// `F0 00 20 29 01 60 75 <led 37..68> <bit 0: 1 replace, 0 add> F7` sets one bit of a 32 bit mask; where it is set,
// the compositor (0x08009E7C) drops the UI overlay and sends the target layer as it is, black included.
// why: research/circuit-firmware-2026-11-25.md section 12

// The mask is the word at 0x20001924: target channels 222 and 223 (no LED, no table reaches them) and the 2 byte
// pad before 0x20001928. It is .bss, so zero at reset. Read and written through its bit-band alias, one word per led.
const MASK_BB = 0x22000000 + (0x20001924 - 0x20000000) * 32 - 37 * 4;

export default {
  name: 'ledmask',
  hooks: [
    // the SysEx handler's `bhi.w 0x0801E722` (byte 6 above 0x74) now comes to us first
    { at: 0x0801E4B8, expect: '00f23381', branchTo: 'entry', cond: 'hi' },
    // in the compositor's per-LED loop, after the overlay's R, G, B are loaded: `adds r7, r2, #1; uxtb r7, r7`
    { at: 0x08009EC2, expect: '571cffb2', branchTo: 'cmask' },
  ],
  code: {
    // the dead newlib `_start` after bend's 62 bytes, to main at 0x08008258; fits alone or beside bend
    at: 0x08008222,
    reuse: { len: 54, sha: 'b3f77370d272299bb75d39fd4f1c8cd3493444bc14fd6fc22412f5fece5a1a3b' },
    asm: `
entry:                        @ r3 = byte 6 - 0x70, above 4; r4 = the message
    cmp   r3, #5
    bne   done
    ldrb  r2, [r4, #7]
    cmp   r2, #68
    bhi   done
    cmp   r2, #37
    blo   done                @ pads only: the mask has 32 bits
    ldrb  r1, [r4, #8]
    ldr   r0, =0x${MASK_BB.toString(16)}
    str.w r1, [r0, r2, lsl #2]   @ a bit-band store writes bit 0
done:
    b.w   0x0801E722          @ the handler's exit, as stock for anything above 0x74
.thumb_func
cmask:                        @ r1 = led, r8 lr r6 = the UI's R G B; r7 is free until the replayed adds
    cmp   r1, #37
    blo   1f
    ldr   r7, =0x${MASK_BB.toString(16)}
    ldr.w r7, [r7, r1, lsl #2]
    cbz   r7, 1f
    movs  r6, #0
    mov   r8, r6
    mov   lr, r6
1:  adds  r7, r2, #1          @ stock; its uxtb is dropped, r2 <= 207 so it never changed anything
    b.w   0x08009EC6
.ltorg
`,
  },
};
