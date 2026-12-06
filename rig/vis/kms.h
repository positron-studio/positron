// kms.h: full screen on a connected screen through KMS and GBM, for rig/vis/passes.c --kms. Borrowed from
// rig/hdmi/hdmi-scan.c (its connector pick, SetCrtc then vsynced PageFlip, and restore on exit).
#pragma once
#include <EGL/egl.h>
extern int kms_w, kms_h;
void kms_open(const char *card);                    // the first connected connector at its current mode
EGLDisplay kms_egl(int major, int minor);           // a GLES context with a window surface on it, made current
void kms_present(void);                             // swap, then SetCrtc the first time and a vsynced page flip after
void kms_restore(void);                             // the previous CRTC back
