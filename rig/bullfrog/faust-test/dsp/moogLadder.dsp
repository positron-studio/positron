// ve.moogLadder (Zavalishin TPT, linear). Q 0.707..25, Q 25 is k = 4, the documented threshold. No clamp, so Q may exceed 25.
// normFreq 0.5 is 2*10^2.5 = 632.46 Hz.
import("stdfaust.lib");
nf = hslider("nf", 0.5, 0, 1, 0.000001);
res = hslider("res", 0.707, 0, 100, 0.000001);
process = ve.moogLadder(nf, res);
