// demo/shell/keys-midi.mjs: a page's on-screen keys with MIDI: every plugged MIDI input becomes a device node
// (midi-devices.mjs) linked to the in-ports named in `to`, usually the engine's midi-in and keys:midi-in for the lights.
// A page that rebuilds its bay calls bind(bay) again; the browser's access is kept, so its prompt shows once.
// A MIDI note is not a gesture the browser counts, so the page's sound still starts from a press on the page.

import { createMidiDevices } from './midi-devices.mjs';

// `message` and `emits` go to createMidiDevices unchanged, for a page that reads more than notes (a wheel, a CC).
export function createKeysMidi({ site = 'web', to, log = () => {}, onChange = () => {}, message = null, emits } = {}) {
  let access = null, dev = null;
  return {
    /** Put the devices on this bay (again, after a rebuild). */
    bind(bay) { dev = createMidiDevices({ bay, site, to, onChange, log, ...(message ? { message } : {}), ...(emits ? { emits } : {}) }); if (access) dev.attach(access); return dev; },
    /** Ask once; nothing is said when refused or absent. */
    ask() {
      if (!navigator.requestMIDIAccess) return Promise.resolve(null);
      return navigator.requestMIDIAccess({ sysex: false }).then((a) => { access = a; dev?.attach(a); return a; }, () => null);
    },
    /** A device node that was unplugged stays in the bay (it cannot forget one); the picture hides it. */
    shown: (id) => !id.startsWith(`${site}:midi`) || !!dev?.plugged.has(id.split(':').slice(0, 2).join(':')),
  };
}
