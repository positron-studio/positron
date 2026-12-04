// What an app's windows say and which buttons they offer, read through System Events, and one press of a named
// button. It works only from the agent itself, whose node holds the Accessibility grant (given 2026-12-04); a command
// over ssh does not carry the grant. The agent presses only answers named in ANSWERS, matched on the dialog's own text,
// so an unknown dialog is logged and left for a person.

import { execFile } from 'node:child_process';

const osa = (script) => new Promise((ok) => execFile('/usr/bin/osascript', ['-e', script], { timeout: 8000 }, (e, out, err) => ok(e ? { error: String(err || e.message).trim() } : { out: String(out) })));
const q = (s) => JSON.stringify(String(s));

/** Every window of a process: its name, its texts and its buttons. */
export async function peek(proc) {
  const r = await osa(`tell application "System Events"
  if not (exists process ${q(proc)}) then return ""
  set out to ""
  repeat with w in windows of process ${q(proc)}
    set out to out & "W|" & (name of w as text) & linefeed
    try
      repeat with t in static texts of w
        set out to out & "T|" & (value of t as text) & linefeed
      end repeat
    end try
    try
      repeat with b in buttons of w
        set out to out & "B|" & (name of b as text) & linefeed
      end repeat
    end try
  end repeat
  return out
end tell`);
  if (r.error) return { error: r.error };
  const windows = [];
  for (const line of r.out.split('\n')) {
    const [k, ...rest] = line.split('|'); const v = rest.join('|');
    if (k === 'W') windows.push({ name: v, texts: [], buttons: [] });
    else if (k === 'T' && windows.length) windows.at(-1).texts.push(v);
    else if (k === 'B' && windows.length) windows.at(-1).buttons.push(v);
  }
  return { windows };
}

/** Press a button by name in the first window of the process that has it. */
export async function press(proc, button) {
  const r = await osa(`tell application "System Events" to tell process ${q(proc)}
  repeat with w in windows
    if exists button ${q(button)} of w then
      click button ${q(button)} of w
      return "pressed"
    end if
  end repeat
  return "none"
end tell`);
  return r.error ? { error: r.error } : { result: r.out.trim() };
}

/**
 * The only answers the agent gives on its own, each the one that keeps the work: Rack's crash question is answered No
 * (keep the patch). Live's recovery question is not answered yet: which answer is right was never settled.
 */
export const ANSWERS = [
  { proc: 'Rack', text: /clear your patch/i, button: 'No', why: 'Rack asked to clear the patch after a crash; No keeps it' },
  // after a crash OBS asks whether to start in Safe Mode, which leaves out plugins, obs-websocket among them
  { proc: 'OBS', text: /safe mode|crash|did not shut down/i, button: /normal mode/i, why: 'OBS asked about Safe Mode after a crash; normal mode keeps obs-websocket' },
];

/** The answer for what a process shows, or null. */
export function answerFor(proc, windows = []) {
  for (const a of ANSWERS) if (a.proc === proc) {
    for (const w of windows) {
      if (!w.texts.some((t) => a.text.test(t))) continue;
      const b = typeof a.button === 'string' ? (w.buttons.includes(a.button) ? a.button : null) : w.buttons.find((x) => a.button.test(x));
      if (b) return { ...a, button: b };
    }
  }
  return null;
}
