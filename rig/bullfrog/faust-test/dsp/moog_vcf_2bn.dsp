// ve.moog_vcf_2bn (two protected normalized ladder biquads). res 0..1, k = sqrt(2)*0.99999*res.
import("stdfaust.lib");
fc = hslider("fc", 632.46, 20, 10000, 0.01);
res = hslider("res", 0, 0, 1, 0.000001);
process = ve.moog_vcf_2bn(res, fc);
