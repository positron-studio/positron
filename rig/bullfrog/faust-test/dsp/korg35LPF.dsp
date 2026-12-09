// ve.korg35LPF (Pirkle, Tarr). Q 0.707..10, Q 10 is K = 2, the threshold. Linear.
import("stdfaust.lib");
nf = hslider("nf", 0.5, 0, 1, 0.000001);
res = hslider("res", 0.707, 0, 100, 0.000001);
process = ve.korg35LPF(nf, res);
