// ve.moog_vcf (Stilson and Smith, unit delay feedback). res 0..1, clamped at 0.999999 inside.
import("stdfaust.lib");
fc = hslider("fc", 632.46, 20, 10000, 0.01);
res = hslider("res", 0, 0, 1, 0.000001);
process = ve.moog_vcf(res, fc);
