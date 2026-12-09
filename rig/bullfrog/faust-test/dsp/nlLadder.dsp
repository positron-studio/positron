// Not a library filter: ve.moogLadder's TPT structure with tanh on the ladder input, written here (about 20 lines).
// k is the raw feedback, 4 is the linear threshold; above it the small signal grows and tanh holds the level.
import("stdfaust.lib");
fc = hslider("fc", 632.46, 20, 10000, 0.01);
k = hslider("res", 0, 0, 6, 0.000001);
nl(x) = loop ~ si.bus(4) : (!,!,!,!,_)
with {
  loop(s1, s2, s3, s4) = v1 + lp1, v2 + lp2, v3 + lp3, v4 + lp4, lp4
  with {
    w = tan(ma.PI * fc / ma.SR);
    g = w / (1.0 + w);
    G = g * g * g * g;
    S = g*g*g*(s1*(1-g)) + g*g*(s2*(1-g)) + g*(s3*(1-g)) + (s4*(1-g));
    u = ma.tanh((x - k * S) / (1.0 + k * G));
    v1 = g * (u - s1);  lp1 = v1 + s1;
    v2 = g * (lp1 - s2); lp2 = v2 + s2;
    v3 = g * (lp2 - s3); lp3 = v3 + s3;
    v4 = g * (lp3 - s4); lp4 = v4 + s4;
  };
};
process = nl;
