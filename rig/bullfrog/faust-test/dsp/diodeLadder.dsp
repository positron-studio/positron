// ve.diodeLadder (Pirkle, Tarr). Q 0.707..25; cubicnl only on the input, the loop is linear.
import("stdfaust.lib");
nf = hslider("nf", 0.5, 0, 1, 0.000001);
res = hslider("res", 0.707, 0, 100, 0.000001);
process = ve.diodeLadder(nf, res);
