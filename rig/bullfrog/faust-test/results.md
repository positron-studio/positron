# Faust filters: self oscillation and input pull (2026-12-09)

Faust 2.89.2 (the vendored libfaust wasm), vaeffects.lib 1.6.0, flags `-ftz 2`, float32, 48 kHz, 3 s offline renders
in Node (`node rig/bullfrog/faust-test/run.mjs`, then `sweep.mjs`). Cutoff 632.46 Hz (normFreq 0.5 for the Pirkle and
Tarr filters, since their cutoff is 2*10^(3n+1)). Silent input is one sample of 1e-6 at t = 0, and the same again with
0.1, so a filter that only keeps whatever it was given can be told from one that finds its own level. Level is RMS over
the last second; drift is max minus min of 100 ms RMS windows over the last 2 s. Raw numbers: `results.json`, `sweep.txt`.

## Self oscillation, silent input, resonance at the maximum

| filter | in the library | seed 1e-6 | seed 0.1 | verdict |
| --- | --- | --- | --- | --- |
| ve.moog_vcf (res 1, clamped 0.999999) | yes | decays to 0 | decays to 0 | no |
| ve.moog_vcf_2bn (res 1) | yes | -160.5 dBFS, 632.5 Hz | -60.5 dBFS, 632.5 Hz | no: rings at the seed's level, linear |
| ve.moogLadder (Q 25, k 4) | yes | -159.7 dBFS, 632.5 Hz, drift 0.02 dB | -59.7 dBFS | no: marginal, keeps the seed's level |
| ve.moogLadder (Q 26, k 4.17) | | NaN | NaN | blows up |
| ve.diodeLadder (Q 25) | yes | decays | decays | no |
| ve.diodeLadder (Q 30) | | +670 dB, growing | | blows up (Q 40 and up: NaN) |
| ve.korg35LPF (Q 10, K 2) | yes | -144.7 dBFS, 632.5 Hz | -44.7 dBFS | no: marginal, keeps the seed's level |
| ve.korg35LPF (Q 10.5) | | NaN | NaN | blows up |
| ve.oberheimLPF (Q 10) | yes | decays | decays | no |
| ve.oberheimLPF (Q 1e6, R about 0) | | -144.7 dBFS | -49.5 dBFS, drift 2.65 dB | no: keeps the seed's level |
| nlLadder (here, k 4.5) | no, 20 lines | **-18.9 dBFS, 632.4 Hz, 0 cents, drift 0.02 dB** | **-18.9 dBFS** | **yes** |
| nlLadder (k 4.05) | | -28.2 dBFS (still settling, drift 18 dB) | -28.2 dBFS, drift 0.02 dB | yes |
| nlLadder (k 3.9) | | decays | decays | no, as it should |

Every library ladder is linear in its loop, so at the threshold it holds any amplitude it is given and above it grows
without limit. None has a level of its own. `nlLadder.dsp` is `ve.moogLadder`'s TPT structure with `ma.tanh` on the
ladder input; above k 4 it finds the same level from either seed.

nlLadder at k 4.5 tracks the cutoff: 99.99, 249.98, 632.41, 999.92, 1999.86, 4999.92 Hz for 100 Hz to 5 kHz, every
one within 0.1 cents, level -18.9 to -19.0 dBFS. Level by k at 632.46 Hz: 4.02 -42.7 (still growing at 3 s), 4.1 -25.2,
4.5 -18.9, 5 -16.6, 6 -14.9 dBFS; pitch moves from 632.46 to 631.91 Hz (-1.5 cents) between k 4.1 and 6.

## Input pull, 220 Hz bipolar pulse (50 per cent), resonance at the maximum

Component within 15 Hz of the silent oscillation frequency (Hann, 1 s, 0.73 Hz bins, interpolated). The pulse has a
third harmonic at 660 Hz, 74 cents above the cutoff, so it is listed apart.

| filter | -40 dBFS in | -20 dBFS in | -6 dBFS in | reading |
| --- | --- | --- | --- | --- |
| nlLadder k 4.5 (silent: -15.8 dB at 632.4 Hz) | 632.5 Hz, -15.8 dB; 660 Hz -50.0 | **637.2 Hz (+13 cents), -22.6 dB**; 660 Hz -21.7 | **gone: no peak, -48.8 dB in the window**; 660 Hz -14.4 | untouched, then pulled sharp and ducked 7 dB, then suppressed 33 dB and the output follows the input |
| ve.moogLadder Q 25 | 632.5 Hz -41.3 | -21.3 | -7.3 | linear ringing excited by the pulse, exactly 20 dB per 20 dB, no pull |
| ve.moog_vcf_2bn res 1 | -42.1 | -22.1 | -8.1 | the same, linear |
| ve.korg35LPF Q 10 | -26.3 | -6.3 | **+7.7 dB (output +7.8 dBFS RMS)** | linear, unbounded gain, clips the bus |
| ve.diodeLadder Q 25 | no peak (-69.6) | no peak | no peak | input is clipped by cubicnl(1,0) first, so all three levels give -24.2 dBFS |
| ve.oberheimLPF Q 10 | no peak | no peak | no peak | resonant, not ringing |
| ve.moog_vcf res 1 | no peak | no peak | no peak | |

Negative control, every filter at resonance zero with silent input: output exactly 0 (-inf dBFS) for both seeds.
With the pulse at resonance zero, nothing at the cutoff: the window holds -56 to -96 dB, the pulse's own skirt.

## Cost, one voice, this laptop (M-series, Node 25.9.0)

| filter | compile | wasm | render CPU (median) |
| --- | --- | --- | --- |
| compiler boot, once | 43 ms | 3,598,106 B module, 2,407,445 B libraries | |
| ve.moog_vcf | 50 ms (first compile) | 3,388 B | 0.117 % |
| ve.moog_vcf_2bn | 32 ms | 4,587 B | 0.066 % |
| ve.moogLadder | 15 ms | 3,208 B | 0.117 % |
| ve.diodeLadder | 15 ms | 3,980 B | 0.162 % |
| ve.korg35LPF | 10 ms | 2,957 B | 0.088 % |
| ve.oberheimLPF | 10 ms | 3,110 B | 0.141 % |
| nlLadder | 8 ms | 2,918 B | 0.299 % |

Render CPU is render time over audio time, 128 sample blocks, including the JS copy in and out of the wasm heap.
