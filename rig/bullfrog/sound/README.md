# Bullfrog sound: the minimum check

Does the emulation sound like the unit? Steps 1 and 2 of `plans/plan-bullfrog-sound.md`, cut to the
minimum. Node only, no dependencies, nothing here plays sound or opens a MIDI port.

```sh
node rig/bullfrog/sound/analyse-test.mjs   # 34 checks
node rig/bullfrog/sound/score-test.mjs     # 13 checks
node rig/bullfrog/sound/make-mid.mjs --out ~/bullfrog-visit --date=20261215
node rig/bullfrog/sound/analyse.mjs f0 take.wav --ch=1 --note=60   # also: harmonics, bands, lufs
```

Each test prints `ok` or `FAIL` per check and exits 1 on any failure. Every measurement has a
`NEGATIVE CONTROL` that must read red.

`make-mid.mjs` writes one `bf-<yyyymmdd>-t<nnn>-<block>-<variant>.mid` per take with its score as `.json`,
and a `take-sheet-<date>.csv` to print: 18 takes, about 17 minutes of MIDI, about an hour at the panel with
the knob settings and photos. Each `.mid` has three tracks: markers, the Bullfrog on channel 1, and a click on
channel 10 (note 37) for the L-12's input 6. Every take opens with clicks at 0, 200 and 400 ms.

Visit order: repeat at the start, tuning (9 notes an octave apart), SHAPE at 3 marks, 60 s of noise, the
noise with the filter bypassed, then through it at 3 cutoff by 2 resonance marks, 4 reference patches (a
phrase and 5 notes short and long), repeat at the end.

| measure | function | threshold, model against unit |
| --- | --- | --- |
| tuning | `measureF0`, `centsFromNote` | 5 cents per note (the tool reads to 0.05) |
| waveshape | `harmonics`, `compareHarmonics` | 1 dB within 30 dB of the fundamental, 3 dB below |
| noise, and noise through the filter | `thirdOctaveBands`, `compareBands` | 1 dB in every third octave band |
| loudness | `integratedLoudness` (BS.1770-4), `matchGainDb` | A and B matched to 0.1 LU before listening |
| listening | `abx.mjs` | one listener hears a difference at 12 of 16; a patch passes at 100 or more pooled trials with 58 or fewer right |

Every limit is the larger of the number above and twice the unit's own spread between the two repeat
takes (`judge` in `analyse.mjs`).

Files: `dsp.mjs` (FFT, spectra, filter, noise), `wav.mjs` (reader), `analyse.mjs`, `loudness.mjs`,
`abx.mjs`, `score.mjs` (format, take names, `.mid` write and read), `scores.mjs` (the visit), `make-mid.mjs`.
