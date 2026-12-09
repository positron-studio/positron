# Bullfrog sound: the minimum check

Does the emulation sound like the unit? Steps 1 and 2 of `plans/plan-bullfrog-sound.md`, cut to the
minimum. Node only, no dependencies, nothing here plays sound or opens a MIDI port.

```sh
node rig/bullfrog/sound/analyse-test.mjs   # 34 checks
node rig/bullfrog/sound/score-test.mjs     # 13 checks
node rig/bullfrog/sound/dryrun-test.mjs    # 36 checks, about 100 s: a short visit end to end, then 7 sabotages
node rig/bullfrog/sound/dryrun.mjs --out <scratch dir>   # the whole visit, about 3 min, 0.5 GB of WAVs
node rig/bullfrog/sound/make-mid.mjs --out ~/bullfrog-visit --date=20261215
node rig/bullfrog/sound/analyse.mjs f0 take.wav --ch=1 --note=60   # also: harmonics, bands, lufs
```

Each test prints `ok` or `FAIL` per check and exits 1 on any failure. Every measurement has a
`NEGATIVE CONTROL` that must read red.

`make-mid.mjs` writes one `bf-<yyyymmdd>-t<nnn>-<block>-<variant>.mid` per take with its score as `.json`,
and a `take-sheet-<date>.csv` to print: 18 takes, about 17 minutes of MIDI, about an hour at the panel with
the knob settings and photos. Each `.mid` has three tracks: markers, the Bullfrog on channel 1, and a click on
channel 10 (note 37) for the L-12's input 6. Every take opens with clicks at 0, 200 and 400 ms.

## The dry run (plan 7 step 2), offline

`dryrun.mjs` writes the visit's `.mid` files exactly as `make-mid.mjs` does, reads them back and plays them through
the Faust Bullfrog in node (`player.mjs`, events on a 16 frame grid) as if it were the unit. A stand-in L-12
(`standin.mjs`) records each take as a folder `PRJnnn/TRACK0n.WAV` (24 bit mono, a gain per input, AC coupling, a
-110 dBFS floor, a random pre-roll) with the click on input 6 arriving 6 ms late and the MIDI 2 +- 0.5 ms late, and
the take sheet comes back with the L-12 folder column filled. The model renders the same scores with no room. Then
`takes.mjs` finds each take's clicks, aligns it to its score, and the measures read both sides in volts through
`l12-calibration.json` (dBFS for 1 V RMS per input). `--keep-unit` reuses the unit's folders; `--sabotage=` breaks
one thing (`stretch shape noise cutoff volume calibration clicks`) and the run must go red on its measure.
Nothing is played and no device or port is opened; WAVs go to `--out`, never into the repository.

The unit side is four instances of the program running the whole visit in order (audio, SINE, PULSE and NOISE OUT,
each sent to the speaker by a cable into VCA IN), one seeded instrument heard at four jacks, so drift carries from the
first repeat take to the last. The live sink for the visit (MIDI out to the unit and the click as audio to the L-12)
is not built: `player.mjs` has the schedule and the click, not a port.

Visit order: repeat at the start, tuning (9 notes an octave apart), SHAPE at 3 marks, 60 s of noise, the
noise with the filter bypassed, then through it at 3 cutoff by 2 resonance marks, 4 reference patches (a
phrase and 5 notes short and long), repeat at the end.

| measure | function | threshold, model against unit |
| --- | --- | --- |
| tuning | `measureF0`, `centsFromNote`, `anchoredCents` | 5 cents per note after anchoring note 60 (TUNE is a knob) |
| waveshape | `harmonics`, `compareHarmonics` | 1 dB within 30 dB of the fundamental, 3 dB below, both under -60 dB agree; read in 100 ms frames, harmonics under 20 kHz |
| noise, and noise through the filter | `thirdOctaveBands`, `compareBands`, `responseDb`, `compareResponse` | 1 dB in every third octave band (the spread per band); the filter as its bands less the bypass take's, down to -30 dB |
| loudness | `integratedLoudness` (BS.1770-4), `matchGainDb` | A and B matched to 0.1 LU before listening |
| listening | `abx.mjs` | one listener hears a difference at 12 of 16; a patch passes at 100 or more pooled trials with 58 or fewer right |

Every limit is the larger of the number above and twice the unit's own spread between the two repeat
takes (`judge` in `analyse.mjs`).

Files: `dsp.mjs` (FFT, spectra, filter, noise), `wav.mjs` (reader), `analyse.mjs`, `loudness.mjs`,
`abx.mjs`, `score.mjs` (format, take names, `.mid` write and read), `scores.mjs` (the visit), `visit.mjs` (writes it,
reads the take sheet), `make-mid.mjs`, `player.mjs`, `standin.mjs`, `takes.mjs`, `dryrun.mjs`. `wav.mjs` writes too.
