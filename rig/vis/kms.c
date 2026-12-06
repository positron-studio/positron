// kms.c: see kms.h. Same code path as rig/hdmi/hdmi-scan.c, asked for a GLES 3.x context instead of 2.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <fcntl.h>
#include <unistd.h>
#include <poll.h>
#include <errno.h>
#include <xf86drm.h>
#include <xf86drmMode.h>
#include <drm_fourcc.h>
#include <gbm.h>
#include <EGL/egl.h>
#include <EGL/eglext.h>
#include "kms.h"

int kms_w, kms_h;
static int drm;
static uint32_t conn_id, crtc_id;
static drmModeModeInfo mode;
static drmModeCrtc *saved;
static struct gbm_device *gbm;
static struct gbm_surface *gsurf;
static struct gbm_bo *shown;
static int flip_pending, crtc_set;
static EGLDisplay dpy; static EGLSurface esurf;

static void die(const char *m) { fprintf(stderr, "passes: kms: %s (%s)\n", m, strerror(errno)); exit(1); }

void kms_open(const char *path) {
  drm = open(path, O_RDWR | O_CLOEXEC);
  if (drm < 0) die("open card");
  drmModeRes *res = drmModeGetResources(drm);
  if (!res) die("not a KMS device");
  drmModeConnector *c = NULL;
  for (int i = 0; i < res->count_connectors; i++) {
    c = drmModeGetConnector(drm, res->connectors[i]);
    if (c && c->connection == DRM_MODE_CONNECTED && c->count_modes) break;
    drmModeFreeConnector(c); c = NULL;
  }
  if (!c) { fprintf(stderr, "passes: kms: no connected screen\n"); exit(1); }
  conn_id = c->connector_id;
  drmModeEncoder *e = c->encoder_id ? drmModeGetEncoder(drm, c->encoder_id) : NULL;
  if (e && e->crtc_id) crtc_id = e->crtc_id;
  else for (int i = 0; i < res->count_crtcs; i++)
    if (!e || (e->possible_crtcs & (1u << i))) { crtc_id = res->crtcs[i]; break; }
  saved = drmModeGetCrtc(drm, crtc_id);
  if (saved && saved->mode_valid) mode = saved->mode;
  else { mode = c->modes[0]; for (int i = 0; i < c->count_modes; i++) if (c->modes[i].type & DRM_MODE_TYPE_PREFERRED) { mode = c->modes[i]; break; } }
  fprintf(stderr, "passes: kms: connector %u crtc %u mode %s %ux%u@%u\n", conn_id, crtc_id, mode.name, mode.hdisplay, mode.vdisplay, mode.vrefresh);
  drmModeFreeEncoder(e); drmModeFreeConnector(c); drmModeFreeResources(res);
  kms_w = mode.hdisplay; kms_h = mode.vdisplay;
  gbm = gbm_create_device(drm);
  gsurf = gbm_surface_create(gbm, kms_w, kms_h, GBM_FORMAT_XRGB8888, GBM_BO_USE_SCANOUT | GBM_BO_USE_RENDERING);
  if (!gsurf) die("gbm_surface_create");
}

static void fb_destroy(struct gbm_bo *bo, void *data) { (void)bo; uint32_t id = (uint32_t)(uintptr_t)data; if (id) drmModeRmFB(drm, id); }
static uint32_t fb_for(struct gbm_bo *bo) {
  uint32_t id = (uint32_t)(uintptr_t)gbm_bo_get_user_data(bo);
  if (id) return id;
  uint32_t h[4] = { gbm_bo_get_handle(bo).u32 }, p[4] = { gbm_bo_get_stride(bo) }, o[4] = { 0 };
  if (drmModeAddFB2(drm, gbm_bo_get_width(bo), gbm_bo_get_height(bo), DRM_FORMAT_XRGB8888, h, p, o, &id, 0)) die("AddFB2");
  gbm_bo_set_user_data(bo, (void *)(uintptr_t)id, fb_destroy);
  return id;
}
static void on_flip(int fd, unsigned f, unsigned s, unsigned us, void *d) { (void)fd; (void)f; (void)s; (void)us; (void)d; flip_pending = 0; }
static void wait_flip(void) {
  drmEventContext ev = { .version = 2, .page_flip_handler = on_flip };
  while (flip_pending) {
    struct pollfd p = { drm, POLLIN, 0 };
    if (poll(&p, 1, 1000) <= 0) { fprintf(stderr, "passes: kms: flip event late\n"); flip_pending = 0; break; }
    drmHandleEvent(drm, &ev);
  }
}

EGLDisplay kms_egl(int major, int minor) {
  PFNEGLGETPLATFORMDISPLAYEXTPROC gpd = (void *)eglGetProcAddress("eglGetPlatformDisplayEXT");
  dpy = gpd ? gpd(EGL_PLATFORM_GBM_KHR, gbm, NULL) : eglGetDisplay((EGLNativeDisplayType)gbm);
  if (!eglInitialize(dpy, NULL, NULL)) die("eglInitialize");
  eglBindAPI(EGL_OPENGL_ES_API);
  EGLint want[] = { EGL_SURFACE_TYPE, EGL_WINDOW_BIT, EGL_RED_SIZE, 8, EGL_GREEN_SIZE, 8, EGL_BLUE_SIZE, 8,
                    EGL_RENDERABLE_TYPE, EGL_OPENGL_ES3_BIT_KHR, EGL_NONE };
  EGLConfig cfgs[64]; EGLint n = 0, pick = -1;
  eglChooseConfig(dpy, want, cfgs, 64, &n);
  for (int i = 0; i < n; i++) { EGLint id; eglGetConfigAttrib(dpy, cfgs[i], EGL_NATIVE_VISUAL_ID, &id);
    if (id == GBM_FORMAT_XRGB8888) { pick = i; break; } }
  if (pick < 0) die("no XRGB8888 EGL config");
  EGLint ca[] = { EGL_CONTEXT_MAJOR_VERSION, major, EGL_CONTEXT_MINOR_VERSION, minor, EGL_NONE };
  EGLContext ctx = eglCreateContext(dpy, cfgs[pick], EGL_NO_CONTEXT, ca);
  esurf = eglCreateWindowSurface(dpy, cfgs[pick], (EGLNativeWindowType)gsurf, NULL);
  if (ctx == EGL_NO_CONTEXT || esurf == EGL_NO_SURFACE) die("EGL context or surface");
  eglMakeCurrent(dpy, esurf, esurf, ctx);
  eglSwapInterval(dpy, 0);
  return dpy;
}

void kms_present(void) {
  eglSwapBuffers(dpy, esurf);
  struct gbm_bo *bo = gbm_surface_lock_front_buffer(gsurf);
  if (!bo) die("lock_front_buffer");
  uint32_t fb = fb_for(bo);
  if (!crtc_set) {
    if (drmModeSetCrtc(drm, crtc_id, fb, 0, 0, &conn_id, 1, &mode)) die("SetCrtc (is something else DRM master?)");
    crtc_set = 1;
  } else {
    if (drmModePageFlip(drm, crtc_id, fb, DRM_MODE_PAGE_FLIP_EVENT, NULL)) die("PageFlip");
    flip_pending = 1; wait_flip();
  }
  if (shown) gbm_surface_release_buffer(gsurf, shown);
  shown = bo;
}

void kms_restore(void) {
  if (!drm) return;
  wait_flip();
  if (saved && saved->buffer_id) drmModeSetCrtc(drm, saved->crtc_id, saved->buffer_id, saved->x, saved->y, &conn_id, 1, &saved->mode);
  else drmModeSetCrtc(drm, crtc_id, 0, 0, 0, NULL, 0, NULL);
}
