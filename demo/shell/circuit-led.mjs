// demo/shell/circuit-led.mjs: one LED on a stock Circuit (firmware 3592), as SysEx command 74. One definition,
// read by the board's gate (rig/board/inputs.mjs) and by pages that light the pads over Web MIDI.
// why: lessons/rig-board.md#pad-light

// Stock firmware 3592 lights one LED: F0 00 20 29 01 60 74 <led> <r> <g> <b> F7, colours 0 to 63, held in a layer
// the UI adds to and never clears. The Circuit does not bound <led>; above 68 it writes past a RAM array.
export const PAD_LIGHT_HEAD = Object.freeze([0xF0, 0x00, 0x20, 0x29, 0x01, 0x60, 0x74]);
export const PAD_LIGHT_LEDS = 69;
export function isPadLight(bytes) {
  if (!Array.isArray(bytes) || bytes.length !== 12) return false;
  if (!PAD_LIGHT_HEAD.every((b, i) => bytes[i] === b) || bytes[11] !== 0xF7) return false;
  return bytes[7] < PAD_LIGHT_LEDS && bytes.slice(8, 11).every((c) => c <= 63);
}
export function padLightBytes(led, r, g, b) {
  return [...PAD_LIGHT_HEAD, led, r, g, b, 0xF7];
}

// The 32 pads, MEASURED 2026-11-29 from a white sweep: row r (0 top), column c (0 left) is LED 37 + 8r + c.
// research/circuit-firmware-2026-11-25.md section 11.
export const PAD_LED_BASE = 37;
export const padLed = (r, c) => {
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r > 3 || c < 0 || c > 7) throw new Error(`a pad is row 0..3 and column 0..7, not ${r}, ${c}`);
  return PAD_LED_BASE + 8 * r + c;
};
