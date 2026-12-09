// ve.oberheimLPF (SEM state variable, Tarr). cubicnl inside the loop on the band state. R = 1/(2Q).
import("stdfaust.lib");
nf = hslider("nf", 0.5, 0, 1, 0.000001);
res = hslider("res", 0.5, 0, 1000000, 0.000001);
process = ve.oberheimLPF(nf, res);
