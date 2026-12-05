// demo/shell/wheels.mjs: a keyboard's pitch and mod wheels as two of the kit's faders (fader.mjs). Both roll from
// where they are; pitch springs back to the middle when let go, mod stays where it is left. Values are MIDI's own:
// pitch -8192 to 8191, mod 0 to 127. bend(v) and mod(v) move them from outside (a hardware keyboard's own wheels)
// without calling back.
// why: lessons/kit-wheels.md

import { createFader } from './fader.mjs';

/**
 * @param {{ onBend?: (v:number)=>void, onMod?: (v:number)=>void, mod?: number }} [o]
 *   onBend gets -1 to 1 on every move, the spring home included; onMod 0 to 1; mod is where the mod wheel starts, 0 to 1
 * @returns {{ el: HTMLElement, pitch, modFader, bend: (v:number)=>void, mod: (v:number)=>void }}
 */
export function createWheels({ onBend = () => {}, onMod = () => {}, mod = 0 } = {}) {
  const el = document.createElement('div');
  el.className = 'pos-whl';
  const pitch = createFader({ label: 'pitch', min: -8192, max: 8191, value: 0, spring: 0, relative: true,
    title: 'pitch wheel: springs back to the middle', onInput: (v) => onBend(v / 8192) });
  const modFader = createFader({ label: 'mod', min: 0, max: 127, value: Math.round(mod * 127), relative: true,
    title: 'mod wheel: stays where it is left', onInput: (v) => onMod(v / 127) });
  el.append(pitch.el, modFader.el);
  return {
    el, pitch, modFader,
    bend: (v) => pitch.set(Math.round(v * 8192), { from: 'hardware', quiet: true }),
    mod: (v) => modFader.set(Math.round(v * 127), { from: 'hardware', quiet: true }),
  };
}
