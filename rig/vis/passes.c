// passes.c: the Pi's runner of a pass list (demo/shell/pass-list.mjs), the C twin of demo/shell/passes.mjs.
// Headless GLES 3.1 through EGL: GBM on the render node (the real V3D, as v3dbench.c), or Mesa's surfaceless
// platform when there is no render node (llvmpipe in the container, rig/vis/Dockerfile).
//   gcc -O2 -o passes passes.c kms.c -I/usr/include/libdrm -lEGL -lGLESv2 -lgbm -ldrm -lm
//   node rig/vis/pass-feed.mjs figure 60 | ./passes > frames.rgba      raw RGBA, rows bottom first, one per frame
//   ./passes --caps                                                     renderer, and whether half float is drawn
//   node rig/vis/pass-feed.mjs cloud 600 | ./passes --kms [/dev/dri/card1]   on the screen instead, fitted, vsynced (kms.c)
// stdin: one line of JSON, the list with its programs' GLSL bodies (no #version line, this adds `310 es`); then per
// frame one line of JSON { u: [ {uniform: value} per step ], d: [[data name, bytes, row?]], n: {name: count}, off: [step] }
// followed by the data bytes in that order. A blank line or end of input ends the run. A `table` entry with a row index
// carries that one row; without one, the whole table. A `points` step draws its `n` points on an empty VAO.
// A step `{ program: 'slot', frag: body }` is a body somebody edits, over the list's `slot` vertex body. Between frames
// the line `program <step> <base64 body>` swaps it: compiled here, kept only if it compiles, answered on stderr with
// `PROGRAM-OK <step>` or `PROGRAM-REFUSED <step> <why>`; until one compiles that step draws nothing.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <fcntl.h>
#include <unistd.h>
#include <time.h>
#include <signal.h>
#include <gbm.h>
#include <EGL/egl.h>
#include <EGL/eglext.h>
#include <GLES3/gl31.h>
#include "kms.h"

static void die(const char *m) { fprintf(stderr, "passes: %s\n", m); exit(2); }
static double now_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }

// ── a small JSON reader: enough for the list and the frame headers ──
enum { JNULL, JBOOL, JNUM, JSTR, JARR, JOBJ };
typedef struct J { int t; double n; char *s; int len; struct J **v; char **k; } J;
static void ws(const char **p) { while (**p == ' ' || **p == '\n' || **p == '\r' || **p == '\t') (*p)++; }
static J *jnew(int t) { J *j = calloc(1, sizeof *j); j->t = t; return j; }
static char *jstr(const char **p) {
  size_t cap = 64, n = 0; char *o = malloc(cap);
  (*p)++;
  while (**p && **p != '"') {
    char c = *(*p)++;
    if (c == '\\') {
      c = *(*p)++;
      if (c == 'n') c = '\n'; else if (c == 't') c = '\t'; else if (c == 'r') c = '\r'; else if (c == 'b') c = '\b'; else if (c == 'f') c = '\f';
      else if (c == 'u') { char h[5] = { 0 }; memcpy(h, *p, 4); *p += 4; c = (char)strtol(h, NULL, 16); }
    }
    if (n + 2 > cap) o = realloc(o, cap *= 2);
    o[n++] = c;
  }
  if (**p == '"') (*p)++;
  o[n] = 0; return o;
}
static J *jparse(const char **p) {
  ws(p); J *j;
  if (**p == '{' || **p == '[') {
    int obj = **p == '{'; char end = obj ? '}' : ']'; (*p)++;
    j = jnew(obj ? JOBJ : JARR);
    int cap = 8; j->v = malloc(cap * sizeof *j->v); if (obj) j->k = malloc(cap * sizeof *j->k);
    for (ws(p); **p && **p != end; ws(p)) {
      if (j->len == cap) { cap *= 2; j->v = realloc(j->v, cap * sizeof *j->v); if (obj) j->k = realloc(j->k, cap * sizeof *j->k); }
      if (obj) { j->k[j->len] = jstr(p); ws(p); if (**p == ':') (*p)++; }
      j->v[j->len++] = jparse(p); ws(p);
      if (**p == ',') (*p)++;
    }
    if (**p) (*p)++;
  } else if (**p == '"') { j = jnew(JSTR); j->s = jstr(p); }
  else if (!strncmp(*p, "true", 4)) { j = jnew(JBOOL); j->n = 1; *p += 4; }
  else if (!strncmp(*p, "false", 5)) { j = jnew(JBOOL); *p += 5; }
  else if (!strncmp(*p, "null", 4)) { j = jnew(JNULL); *p += 4; }
  else { char *e; j = jnew(JNUM); j->n = strtod(*p, &e); if (e == *p) die("bad json"); *p = e; }
  return j;
}
static void jfree(J *j) {
  if (!j) return;
  for (int i = 0; i < j->len; i++) { jfree(j->v[i]); if (j->k) free(j->k[i]); }
  free(j->v); free(j->k); free(j->s); free(j);
}
static J *jget(J *j, const char *key) {
  if (!j || j->t != JOBJ) return NULL;
  for (int i = 0; i < j->len; i++) if (!strcmp(j->k[i], key)) return j->v[i];
  return NULL;
}
static double jnum(J *j, double d) { return j && (j->t == JNUM || j->t == JBOOL) ? j->n : d; }
static const char *jtext(J *j, const char *d) { return j && j->t == JSTR ? j->s : d; }

// ── GL ──
static int HALF = 0;   // RGBA16F is colour renderable here

// one stage, or 0 with the log in err; a leading #version line is dropped, since this adds its own
static GLuint compile(GLenum type, const char *body, char *err, int errn) {
  if (!strncmp(body, "#version", 8)) { const char *nl = strchr(body, '\n'); body = nl ? nl + 1 : ""; }
  const char *src[2] = { "#version 310 es\n", body };
  GLuint s = glCreateShader(type); glShaderSource(s, 2, src, NULL); glCompileShader(s);
  GLint ok = 0; glGetShaderiv(s, GL_COMPILE_STATUS, &ok);
  if (!ok) { glGetShaderInfoLog(s, errn, NULL, err); glDeleteShader(s); return 0; }
  return s;
}
static GLuint shader(GLenum type, const char *body, const char *name) {
  char log[4096]; GLuint s = compile(type, body, log, sizeof log);
  if (!s) { fprintf(stderr, "passes: %s %s: %s\n", name, type == GL_VERTEX_SHADER ? "vert" : "frag", log); exit(2); }
  return s;
}

typedef struct { GLuint tex[2], fbo[2]; int n, cur, w, h, mips, dirty; char *name; } Target;
typedef struct { char *name; int kind; GLuint tex, buf, vao; int n, w, h; } Data;   // kind 0 line, 1 block, 2 points, 3 table
typedef struct { GLuint p; int kind, clear, add, out, points, n, nin, slot; char **in_sampler, **in_ref; } Step;   // kind 0 full, 1 lines, 2 points

static Target T[32]; static int nT;
static Data D[16]; static int nD;
static Step S[32]; static int nS;
static GLuint screenTex, screenFbo, fullVao, emptyVao;
static int SW, SH;
// the slot's vertex body and attribute slots, kept for every later swap
static char *slotVert; static char *slotAttr[4]; static int slotAttrAt[4], nSlotAttr;

// a slot program from a fragment body, or 0 with why in err
static GLuint slotProgram(const char *frag, char *err, int errn) {
  char log[3072];   // smaller than err, so the prefix always fits
  GLuint v = compile(GL_VERTEX_SHADER, slotVert ? slotVert : "", log, sizeof log);
  if (!v) { snprintf(err, errn, "vert: %s", log); return 0; }
  GLuint f = compile(GL_FRAGMENT_SHADER, frag, log, sizeof log);
  if (!f) { glDeleteShader(v); snprintf(err, errn, "compile: %s", log); return 0; }
  GLuint p = glCreateProgram(); glAttachShader(p, v); glAttachShader(p, f);
  for (int a = 0; a < nSlotAttr; a++) glBindAttribLocation(p, (GLuint)slotAttrAt[a], slotAttr[a]);
  glLinkProgram(p); glDeleteShader(v); glDeleteShader(f);
  GLint ok = 0; glGetProgramiv(p, GL_LINK_STATUS, &ok);
  if (!ok) { glGetProgramInfoLog(p, sizeof log, NULL, log); glDeleteProgram(p); snprintf(err, errn, "link: %s", log); return 0; }
  return p;
}
// one line on stderr, the GL log's own newlines as spaces
static void say(const char *head, int step, const char *why) {
  fprintf(stderr, "%s %d", head, step);
  if (why) { fputc(' ', stderr); for (const char *c = why; *c; c++) fputc(*c == '\n' || *c == '\r' ? ' ' : *c, stderr); }
  fputc('\n', stderr);
}

static void params(GLenum minf) {
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, minf);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, minf == GL_LINEAR_MIPMAP_LINEAR ? GL_LINEAR : minf);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
}
static int mktarget(int w, int h, int half, int mips, GLuint *tex, GLuint *fbo) {
  glGenTextures(1, tex); glBindTexture(GL_TEXTURE_2D, *tex);
  params(mips ? GL_LINEAR_MIPMAP_LINEAR : GL_LINEAR);
  if (half) glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA16F, w, h, 0, GL_RGBA, GL_HALF_FLOAT, NULL);
  else glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, w, h, 0, GL_RGBA, GL_UNSIGNED_BYTE, NULL);
  glGenFramebuffers(1, fbo); glBindFramebuffer(GL_FRAMEBUFFER, *fbo);
  glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, *tex, 0);
  int ok = glCheckFramebufferStatus(GL_FRAMEBUFFER) == GL_FRAMEBUFFER_COMPLETE;
  glClearColor(0, 0, 0, 1); glClear(GL_COLOR_BUFFER_BIT);
  return ok;
}
static Target *target(const char *name) { for (int i = 0; i < nT; i++) if (!strcmp(T[i].name, name)) return &T[i]; return NULL; }
static Data *data(const char *name) { for (int i = 0; i < nD; i++) if (!strcmp(D[i].name, name)) return &D[i]; return NULL; }

// a ref: a data name, a target (the buffer written last) or `target^` (its other buffer)
static GLuint readref(const char *ref) {
  Data *d = data(ref); if (d) return d->tex;
  char nm[128]; snprintf(nm, sizeof nm, "%s", ref);
  size_t l = strlen(nm); int other = l && nm[l - 1] == '^'; if (other) nm[l - 1] = 0;
  Target *t = target(nm); if (!t) { fprintf(stderr, "passes: no target %s\n", ref); exit(2); }
  int b = other ? t->n - 1 - t->cur : t->cur;
  if (t->mips && t->dirty && !other) { glBindTexture(GL_TEXTURE_2D, t->tex[b]); glGenerateMipmap(GL_TEXTURE_2D); t->dirty = 0; }
  return t->tex[b];
}

static void setup(J *list) {
  J *scr = jget(list, "screen"); SW = (int)jnum(jget(scr, "w"), 640); SH = (int)jnum(jget(scr, "h"), 360);
  if (!mktarget(SW, SH, 0, 0, &screenTex, &screenFbo)) die("screen fbo incomplete");
  static const float quad[] = { -1, -1, 1, -1, -1, 1, 1, 1 };
  GLuint qb; glGenBuffers(1, &qb); glGenVertexArrays(1, &fullVao); glBindVertexArray(fullVao);
  glBindBuffer(GL_ARRAY_BUFFER, qb); glBufferData(GL_ARRAY_BUFFER, sizeof quad, quad, GL_STATIC_DRAW);
  glEnableVertexAttribArray(0); glVertexAttribPointer(0, 2, GL_FLOAT, GL_FALSE, 0, 0);
  glBindVertexArray(0);
  glGenVertexArrays(1, &emptyVao);

  J *ts = jget(list, "targets");
  for (int i = 0; ts && i < ts->len; i++) {
    J *t = ts->v[i]; Target *o = &T[nT++];
    o->name = strdup(jtext(jget(t, "name"), "?")); o->w = (int)jnum(jget(t, "w"), SW); o->h = (int)jnum(jget(t, "h"), SH);
    o->n = jnum(jget(t, "pingpong"), 0) ? 2 : 1; o->mips = (int)jnum(jget(t, "mips"), 0);
    int half = HALF && !strcmp(jtext(jget(t, "format"), "8"), "half");
    for (int b = 0; b < o->n; b++) if (!mktarget(o->w, o->h, half, o->mips, &o->tex[b], &o->fbo[b])) die("target fbo incomplete");
  }
  J *ds = jget(list, "data");
  for (int i = 0; ds && i < ds->len; i++) {
    J *d = ds->v[i]; Data *o = &D[nD++]; const char *kind = jtext(jget(d, "kind"), "line");
    o->name = strdup(jtext(jget(d, "name"), "?")); o->n = (int)jnum(jget(d, "n"), 0); o->w = (int)jnum(jget(d, "w"), 0); o->h = (int)jnum(jget(d, "h"), 0);
    if (!strcmp(kind, "points")) {
      static const float corner[] = { 0, -1, 1, -1, 0, 1, 0, 1, 1, -1, 1, 1 };
      o->kind = 2; GLuint cb; glGenVertexArrays(1, &o->vao); glBindVertexArray(o->vao);
      glGenBuffers(1, &cb); glBindBuffer(GL_ARRAY_BUFFER, cb); glBufferData(GL_ARRAY_BUFFER, sizeof corner, corner, GL_STATIC_DRAW);
      glEnableVertexAttribArray(0); glVertexAttribPointer(0, 2, GL_FLOAT, GL_FALSE, 0, 0);
      glGenBuffers(1, &o->buf); glBindBuffer(GL_ARRAY_BUFFER, o->buf); glBufferData(GL_ARRAY_BUFFER, o->n * 8, NULL, GL_DYNAMIC_DRAW);
      for (int a = 1; a <= 2; a++) { glEnableVertexAttribArray(a); glVertexAttribPointer(a, 2, GL_FLOAT, GL_FALSE, 8, (void *)(size_t)((a - 1) * 8)); glVertexAttribDivisor(a, 1); }
      glBindVertexArray(0);
    } else {
      glGenTextures(1, &o->tex); glBindTexture(GL_TEXTURE_2D, o->tex); params(GL_NEAREST);
      if (!strcmp(kind, "table")) { o->kind = 3; glTexImage2D(GL_TEXTURE_2D, 0, GL_R32F, o->w, o->h, 0, GL_RED, GL_FLOAT, NULL); }
      else if (!strcmp(kind, "block")) { o->kind = 1; glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, o->w, o->h, 0, GL_RGBA, GL_UNSIGNED_BYTE, NULL); }
      else { o->kind = 0; glTexImage2D(GL_TEXTURE_2D, 0, GL_R32F, o->n, 1, 0, GL_RED, GL_FLOAT, NULL); }
    }
  }
  J *progs = jget(list, "programs"), *ss = jget(list, "steps");
  for (int i = 0; ss && i < ss->len; i++) {
    J *s = ss->v[i]; Step *o = &S[nS++]; const char *pn = jtext(jget(s, "program"), "?");
    J *pr = jget(progs, pn); if (!pr) { fprintf(stderr, "passes: no program %s\n", pn); exit(2); }
    GLuint p;
    if (!strcmp(pn, "slot")) {
      if (!slotVert) {
        slotVert = strdup(jtext(jget(pr, "vert"), "")); J *at = jget(pr, "attrs");
        for (int a = 0; at && a < at->len && a < 4; a++) { slotAttr[a] = strdup(at->k[a]); slotAttrAt[a] = (int)at->v[a]->n; nSlotAttr++; }
      }
      char err[4096]; p = slotProgram(jtext(jget(s, "frag"), ""), err, sizeof err);
      if (!p) say("PROGRAM-REFUSED", i, err);
      o->slot = 1;
    } else {
      p = glCreateProgram();
      glAttachShader(p, shader(GL_VERTEX_SHADER, jtext(jget(pr, "vert"), ""), pn));
      glAttachShader(p, shader(GL_FRAGMENT_SHADER, jtext(jget(pr, "frag"), ""), pn));
      J *at = jget(pr, "attrs");
      for (int a = 0; at && a < at->len; a++) glBindAttribLocation(p, (GLuint)at->v[a]->n, at->k[a]);
      glLinkProgram(p); GLint ok = 0; glGetProgramiv(p, GL_LINK_STATUS, &ok);
      if (!ok) { char log[4096]; glGetProgramInfoLog(p, sizeof log, NULL, log); fprintf(stderr, "passes: link %s: %s\n", pn, log); exit(2); }
    }
    const char *sk = jtext(jget(s, "kind"), "full");
    o->p = p; o->kind = !strcmp(sk, "lines") ? 1 : !strcmp(sk, "points") ? 2 : 0; o->n = (int)jnum(jget(s, "n"), 0);
    o->clear = (int)jnum(jget(s, "clear"), 0); o->add = !strcmp(jtext(jget(s, "blend"), ""), "add");
    const char *out = jtext(jget(s, "output"), "screen");
    o->out = strcmp(out, "screen") ? (int)(target(out) - T) : -1;
    o->points = jget(s, "points") ? (int)(data(jtext(jget(s, "points"), "")) - D) : -1;
    J *in = jget(s, "inputs"); o->nin = in ? in->len : 0;
    o->in_sampler = malloc((o->nin + 1) * sizeof(char *)); o->in_ref = malloc((o->nin + 1) * sizeof(char *));
    for (int k = 0; k < o->nin; k++) { o->in_sampler[k] = strdup(in->k[k]); o->in_ref[k] = strdup(jtext(in->v[k], "")); }
  }
}

static void uniform(GLuint p, const char *name, J *v) {
  GLint l = glGetUniformLocation(p, name); if (l < 0) return;
  if (v->t == JNUM) { glUniform1f(l, (float)v->n); return; }
  float f[4] = { 0 }; for (int i = 0; i < v->len && i < 4; i++) f[i] = (float)v->v[i]->n;
  if (v->len == 2) glUniform2f(l, f[0], f[1]); else if (v->len == 3) glUniform3f(l, f[0], f[1], f[2]); else glUniform4f(l, f[0], f[1], f[2], f[3]);
}

static void frame(J *hdr, unsigned char **blobs) {
  J *ds = jget(hdr, "d");
  for (int i = 0; ds && i < ds->len; i++) {
    Data *d = data(jtext(ds->v[i]->v[0], "")); if (!d) die("frame names unknown data");
    if (d->kind == 2) { glBindBuffer(GL_ARRAY_BUFFER, d->buf); glBufferSubData(GL_ARRAY_BUFFER, 0, (GLsizeiptr)ds->v[i]->v[1]->n, blobs[i]); }
    else { glBindTexture(GL_TEXTURE_2D, d->tex);
      if (d->kind == 3) {
        J *row = ds->v[i]->len > 2 ? ds->v[i]->v[2] : NULL;
        if (row && row->t == JNUM) glTexSubImage2D(GL_TEXTURE_2D, 0, 0, (int)row->n, d->w, 1, GL_RED, GL_FLOAT, blobs[i]);
        else glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, d->w, d->h, GL_RED, GL_FLOAT, blobs[i]);
      } else if (d->kind == 1) glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, d->w, d->h, GL_RGBA, GL_UNSIGNED_BYTE, blobs[i]);
      else glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, d->n, 1, GL_RED, GL_FLOAT, blobs[i]); }
  }
  J *us = jget(hdr, "u"), *off = jget(hdr, "off"), *cnt = jget(hdr, "n");
  for (int i = 0; i < nS; i++) {
    Step *s = &S[i]; Target *t = s->out >= 0 ? &T[s->out] : NULL;
    int ob = t ? t->n - 1 - t->cur : 0;
    glBindFramebuffer(GL_FRAMEBUFFER, t ? t->fbo[ob] : screenFbo);
    glViewport(0, 0, t ? t->w : SW, t ? t->h : SH);
    int isoff = 0; for (int k = 0; off && k < off->len; k++) if ((int)off->v[k]->n == i) isoff = 1;
    if (!s->p) isoff = 1;   // a slot with no body that compiled
    if (s->clear || isoff) { glClearColor(0, 0, 0, 1); glClear(GL_COLOR_BUFFER_BIT); }
    if (!isoff) {
      glUseProgram(s->p);
      for (int k = 0; k < s->nin; k++) {
        GLuint tx = readref(s->in_ref[k]);
        glActiveTexture(GL_TEXTURE0 + k); glBindTexture(GL_TEXTURE_2D, tx);
        glUniform1i(glGetUniformLocation(s->p, s->in_sampler[k]), k);
      }
      J *u = us && i < us->len ? us->v[i] : NULL;
      for (int k = 0; u && k < u->len; k++) uniform(s->p, u->k[k], u->v[k]);
      if (s->add) { glEnable(GL_BLEND); glBlendFunc(GL_ONE, GL_ONE); }
      if (s->kind == 1) {
        Data *d = &D[s->points]; int n = (int)jnum(jget(cnt, d->name), d->n);
        glBindVertexArray(d->vao); glDrawArraysInstanced(GL_TRIANGLES, 0, 6, n - 1);
      } else if (s->kind == 2) { glBindVertexArray(emptyVao); glDrawArrays(GL_POINTS, 0, s->n);
      } else { glBindVertexArray(fullVao); glDrawArrays(GL_TRIANGLE_STRIP, 0, 4); }
      glBindVertexArray(0);
      if (s->add) glDisable(GL_BLEND);
    }
    if (t) { t->cur = ob; t->dirty = 1; }
  }
}

// base64 to bytes, 0 terminated; -1 on a character that is not base64
static int b64(const char *in, char **out) {
  size_t n = strcspn(in, " \r\n"); char *o = malloc(n * 3 / 4 + 4); int len = 0, acc = 0, bits = 0;
  for (size_t i = 0; i < n && in[i] != '='; i++) {
    const char c = in[i]; int v = c >= 'A' && c <= 'Z' ? c - 'A' : c >= 'a' && c <= 'z' ? c - 'a' + 26 : c >= '0' && c <= '9' ? c - '0' + 52
      : c == '+' ? 62 : c == '/' ? 63 : -1;
    if (v < 0) { free(o); return -1; }
    acc = (acc << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; o[len++] = (char)((acc >> bits) & 255); }
  }
  o[len] = 0; *out = o; return len;
}
// `program <step> <base64 body>`: compiled on this thread, where the context is current
static void program_line(const char *rest) {
  char *end; long i = strtol(rest, &end, 10);
  if (end == rest || i < 0 || i >= nS) { say("PROGRAM-REFUSED", (int)i, "no such step"); return; }
  if (!S[i].slot) { say("PROGRAM-REFUSED", (int)i, "not a slot"); return; }
  while (*end == ' ') end++;
  char *body; if (b64(end, &body) <= 0) { say("PROGRAM-REFUSED", (int)i, "base64"); return; }
  char err[4096]; GLuint p = slotProgram(body, err, sizeof err); free(body);
  if (!p) { say("PROGRAM-REFUSED", (int)i, err); return; }
  if (S[i].p) glDeleteProgram(S[i].p);
  S[i].p = p; say("PROGRAM-OK", (int)i, NULL);
}

static volatile sig_atomic_t stop;
static void on_sig(int sg) { (void)sg; stop = 1; }

// the screen target fitted into the KMS mode, black bars, linear
static void show(void) {
  float k = (float)kms_w / SW < (float)kms_h / SH ? (float)kms_w / SW : (float)kms_h / SH;
  int w = (int)(SW * k), h = (int)(SH * k), x = (kms_w - w) / 2, y = (kms_h - h) / 2;
  glBindFramebuffer(GL_DRAW_FRAMEBUFFER, 0); glViewport(0, 0, kms_w, kms_h);
  glClearColor(0, 0, 0, 1); glClear(GL_COLOR_BUFFER_BIT);
  glBindFramebuffer(GL_READ_FRAMEBUFFER, screenFbo);
  glBlitFramebuffer(0, 0, SW, SH, x, y, x + w, y + h, GL_COLOR_BUFFER_BIT, GL_LINEAR);
  kms_present();
}

static char *readline_all(void) {
  static char *buf = NULL; static size_t cap = 0;
  ssize_t n = getline(&buf, &cap, stdin);
  return n <= 0 ? NULL : buf;
}

int main(int argc, char **argv) {
  int caps = 0, quiet = 0; const char *kms = NULL;
  for (int i = 1; i < argc; i++) {
    if (!strcmp(argv[i], "--caps")) caps = 1;
    if (!strcmp(argv[i], "--quiet")) quiet = 1;
    if (!strcmp(argv[i], "--kms")) kms = i + 1 < argc && argv[i + 1][0] == '/' ? argv[++i] : "/dev/dri/card1";
  }
  const char *node = getenv("NODE") ? getenv("NODE") : "/dev/dri/renderD128";
  PFNEGLGETPLATFORMDISPLAYEXTPROC gpd = (PFNEGLGETPLATFORMDISPLAYEXTPROC)eglGetProcAddress("eglGetPlatformDisplayEXT");
  EGLDisplay dpy = EGL_NO_DISPLAY; const char *platform = "gbm";
  int fd = kms ? -1 : open(node, O_RDWR | O_CLOEXEC);
  EGLint maj, min;
  if (kms) {
    kms_open(kms); dpy = kms_egl(3, 1); platform = "kms";
    signal(SIGINT, on_sig); signal(SIGTERM, on_sig); signal(SIGPIPE, SIG_IGN);
  }
  if (fd >= 0) { struct gbm_device *g = gbm_create_device(fd); if (g) dpy = gpd(EGL_PLATFORM_GBM_KHR, g, NULL); }
  if (!kms && (dpy == EGL_NO_DISPLAY || !eglInitialize(dpy, &maj, &min))) {
    platform = "surfaceless";
    dpy = gpd(EGL_PLATFORM_SURFACELESS_MESA, EGL_DEFAULT_DISPLAY, NULL);
    if (dpy == EGL_NO_DISPLAY || !eglInitialize(dpy, &maj, &min)) { fprintf(stderr, "passes: eglInitialize failed 0x%x\n", eglGetError()); return 1; }
  }
  if (!kms) {
    eglBindAPI(EGL_OPENGL_ES_API);
    EGLint ca[] = { EGL_CONTEXT_MAJOR_VERSION, 3, EGL_CONTEXT_MINOR_VERSION, 1, EGL_NONE };
    EGLContext ctx = eglCreateContext(dpy, EGL_NO_CONFIG_KHR, EGL_NO_CONTEXT, ca);
    if (ctx == EGL_NO_CONTEXT) { fprintf(stderr, "passes: eglCreateContext(3.1) failed 0x%x\n", eglGetError()); return 1; }
    if (!eglMakeCurrent(dpy, EGL_NO_SURFACE, EGL_NO_SURFACE, ctx)) { fprintf(stderr, "passes: eglMakeCurrent(surfaceless) failed 0x%x\n", eglGetError()); return 1; }
  }

  { GLuint t, f; HALF = mktarget(4, 4, 1, 0, &t, &f); glDeleteFramebuffers(1, &f); glDeleteTextures(1, &t); while (glGetError()) {} }
  if (caps) {
    printf("{\"platform\":\"%s\",\"renderer\":\"%s\",\"version\":\"%s\",\"glsl\":\"%s\",\"half\":%s}\n", platform,
      glGetString(GL_RENDERER), glGetString(GL_VERSION), glGetString(GL_SHADING_LANGUAGE_VERSION), HALF ? "true" : "false");
    return 0;
  }
  if (!quiet) fprintf(stderr, "passes: %s on %s, %s, half float %s\n", glGetString(GL_RENDERER), platform, glGetString(GL_VERSION), HALF ? "drawn" : "NOT drawn, 8 bit");

  char *line = readline_all(); if (!line) die("no list on stdin");
  const char *p = line; J *list = jparse(&p);
  setup(list); jfree(list);
  glDisable(GL_DEPTH_TEST);

  unsigned char *px = malloc((size_t)SW * SH * 4);
  double tDraw = 0, tRead = 0; long frames = 0;
  while (!stop && (line = readline_all()) && line[0] != '\n') {
    if (!strncmp(line, "program ", 8)) { program_line(line + 8); continue; }
    p = line; J *hdr = jparse(&p);
    J *ds = jget(hdr, "d"); int nb = ds ? ds->len : 0;
    unsigned char *blobs[16];
    for (int i = 0; i < nb; i++) {
      size_t n = (size_t)ds->v[i]->v[1]->n; blobs[i] = malloc(n);
      if (fread(blobs[i], 1, n, stdin) != n) die("short data");
    }
    double t0 = now_ms();
    frame(hdr, blobs); glFinish();
    double t1 = now_ms();
    if (kms) show();
    else { glBindFramebuffer(GL_FRAMEBUFFER, screenFbo); glReadPixels(0, 0, SW, SH, GL_RGBA, GL_UNSIGNED_BYTE, px); }
    double t2 = now_ms();
    if (!kms) fwrite(px, 1, (size_t)SW * SH * 4, stdout);
    tDraw += t1 - t0; tRead += t2 - t1; frames++;
    for (int i = 0; i < nb; i++) free(blobs[i]);
    jfree(hdr);
    GLenum e = glGetError(); if (e) { fprintf(stderr, "passes: GL error 0x%x on frame %ld\n", e, frames); kms_restore(); return 3; }
  }
  fflush(stdout);
  kms_restore();
  if (frames) fprintf(stderr, "passes: %ld frames %dx%d, draw %.2f ms, %s %.2f ms a frame\n", frames, SW, SH, tDraw / frames, kms ? "show and flip" : "readback", tRead / frames);
  return 0;
}
