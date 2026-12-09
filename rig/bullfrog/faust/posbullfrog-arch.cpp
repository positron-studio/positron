// rig/bullfrog/faust/posbullfrog-arch.cpp: a Faust architecture file for the board, shaped like posplaits.cc.
// `faust -a posbullfrog-arch.cpp -cn bullfrog -ftz 2 bullfrog.dsp -o posbullfrog.cpp` fills the marker below with
// the generated class. One JACK client, two outputs, control as one text line per command on stdin:
//   set <id> <value>      a control of bullfrog.dsp by its id (a cable is `set vcfin 15`), as bullfrog-faust.mjs sends
//   net <n> <volts>       NET n (1 to 8), the program's inputs, held from the next period on (voltergeist on the board)
//   quit
// `posbullfrog --render <seconds> [id=value ...] [netN=volts ...]` renders offline at 48 kHz with no JACK and prints one
// `render {...}` line: level, peak, the count of non-finite samples and the CPU it took (a build check, no sound).
// Replies are one line each on stdout: `ready {...}`, `fail {...}`, `refused {...}`, `gone {...}`.

#include <jack/jack.h>
#include <algorithm>
#include <atomic>
#include <cerrno>
#include <cmath>
#include <csignal>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <chrono>
#include <map>
#include <string>
#include <poll.h>
#include <unistd.h>

#ifndef FAUSTFLOAT
#define FAUSTFLOAT float
#endif

// What the generated class needs of Faust's headers, and no more, so the board needs no faust headers to build.
struct Meta { void declare(const char*, const char*) {} };
struct Soundfile;
struct UI {
  std::map<std::string, FAUSTFLOAT*> zones;
  void openTabBox(const char*) {}
  void openHorizontalBox(const char*) {}
  void openVerticalBox(const char*) {}
  void closeBox() {}
  void declare(FAUSTFLOAT*, const char*, const char*) {}
  void add(const char* l, FAUSTFLOAT* z) { zones[l] = z; }
  void addButton(const char* l, FAUSTFLOAT* z) { add(l, z); }
  void addCheckButton(const char* l, FAUSTFLOAT* z) { add(l, z); }
  void addVerticalSlider(const char* l, FAUSTFLOAT* z, FAUSTFLOAT, FAUSTFLOAT, FAUSTFLOAT, FAUSTFLOAT) { add(l, z); }
  void addHorizontalSlider(const char* l, FAUSTFLOAT* z, FAUSTFLOAT, FAUSTFLOAT, FAUSTFLOAT, FAUSTFLOAT) { add(l, z); }
  void addNumEntry(const char* l, FAUSTFLOAT* z, FAUSTFLOAT, FAUSTFLOAT, FAUSTFLOAT, FAUSTFLOAT) { add(l, z); }
  void addHorizontalBargraph(const char*, FAUSTFLOAT*, FAUSTFLOAT, FAUSTFLOAT) {}
  void addVerticalBargraph(const char*, FAUSTFLOAT*, FAUSTFLOAT, FAUSTFLOAT) {}
  void addSoundfile(const char*, const char*, Soundfile**) {}
};
struct dsp { virtual ~dsp() {} };

<<includeIntrinsic>>
<<includeclass>>

static const char* kClient = "posbullfrog";
static jack_client_t* client = nullptr;
static jack_port_t* out_port[2] = {nullptr, nullptr};
static bullfrog engine;
static UI controls;
static std::atomic<bool> quitting{false};
static std::atomic<bool> jack_gone{false};
// NET 1 to 8: one held voltage each, written through the same queue as a control, so a value lands at a period start.
static FAUSTFLOAT net_volts[8] = {0};

// One producer (the stdin loop) and one consumer (the process callback), no lock: a control is written at the
// start of a period, never while compute() reads it.
struct Set { FAUSTFLOAT* zone; FAUSTFLOAT value; };
static const unsigned kQueue = 1024;
static Set queue[kQueue];
static std::atomic<unsigned> head{0}, tail{0};

// -ffast-math lets g++ fold std::isfinite to true, so finiteness is read off the exponent bits.
static bool finite(float v) { uint32_t u; std::memcpy(&u, &v, 4); return (u & 0x7f800000u) != 0x7f800000u; }

static void say(const char* what, const char* json) { std::printf("%s %s\n", what, json); std::fflush(stdout); }

static int process(jack_nframes_t n, void*) {
  for (unsigned t = tail.load(std::memory_order_relaxed); t != head.load(std::memory_order_acquire); t = (t + 1) % kQueue) {
    *queue[t].zone = queue[t].value;
    tail.store((t + 1) % kQueue, std::memory_order_release);
  }
  FAUSTFLOAT* outs[2] = {static_cast<FAUSTFLOAT*>(jack_port_get_buffer(out_port[0], n)),
                         static_cast<FAUSTFLOAT*>(jack_port_get_buffer(out_port[1], n))};
  // NET 1 to 8 are the program's inputs and compute() reads them: each held at its last `net` value for the period.
  static FAUSTFLOAT net_buf[8][16384];
  if (n > 16384) { std::fill(outs[0], outs[0] + n, 0.f); std::fill(outs[1], outs[1] + n, 0.f); return 0; }
  FAUSTFLOAT* ins[8];
  for (int i = 0; i < 8; i++) { std::fill(net_buf[i], net_buf[i] + n, net_volts[i]); ins[i] = net_buf[i]; }
  engine.compute(static_cast<int>(n), ins, outs);
  return 0;
}
static void on_shutdown(void*) { jack_gone.store(true); }
static void on_signal(int) { quitting.store(true); }

static bool line(char* s) {
  char word[16] = {0}, id[64] = {0};
  float v = 0;
  const int got = std::sscanf(s, "%15s %63s %f", word, id, &v);
  if (got >= 1 && !std::strcmp(word, "quit")) return false;
  const bool net = got == 3 && !std::strcmp(word, "net");
  if ((net || (got == 3 && !std::strcmp(word, "set"))) && finite(v)) {
    FAUSTFLOAT* zone = nullptr;
    if (net) {
      const int i = std::atoi(id);
      if (i < 1 || i > 8 || std::strlen(id) > 1) { say("refused", "{\"reason\":\"no such NET, they are 1 to 8\"}"); return true; }
      zone = &net_volts[i - 1];
    } else {
      auto z = controls.zones.find(id);
      if (z == controls.zones.end()) { say("refused", "{\"reason\":\"no such control\"}"); return true; }
      zone = z->second;
    }
    const unsigned h = head.load(std::memory_order_relaxed), next = (h + 1) % kQueue;
    if (next == tail.load(std::memory_order_acquire)) { say("refused", "{\"reason\":\"queue full\"}"); return true; }
    queue[h] = {zone, static_cast<FAUSTFLOAT>(v)};
    head.store(next, std::memory_order_release);
    return true;
  }
  say("refused", "{\"reason\":\"not set <id> <value>, net <n> <volts> or quit\"}");
  return true;
}

static int render(int argc, char** argv) {
  const double seconds = std::atof(argv[2]);
  const int rate = 48000, block = 256;
  engine.init(rate);
  engine.buildUserInterface(&controls);
  static FAUSTFLOAT netv[8][block] = {}, l[block], r[block];
  for (int i = 3; i < argc; i++) {
    char id[64] = {0};
    float v = 0;
    int k = 0;
    if (std::sscanf(argv[i], "%63[^=]=%f", id, &v) == 2 && std::sscanf(id, "net%d", &k) == 1 && k >= 1 && k <= 8 && std::strlen(id) == 4) {
      std::fill(netv[k - 1], netv[k - 1] + block, v);
      continue;
    }
    if (std::sscanf(argv[i], "%63[^=]=%f", id, &v) != 2 || !controls.zones.count(id)) { say("refused", "{\"reason\":\"not id=value of a control or netN=volts\"}"); return 2; }
    *controls.zones[id] = v;
  }
  FAUSTFLOAT* ins[8] = {netv[0], netv[1], netv[2], netv[3], netv[4], netv[5], netv[6], netv[7]};
  FAUSTFLOAT* outs[2] = {l, r};
  const long frames = static_cast<long>(seconds * rate);
  double sum = 0, peak = 0, first_bad = -1;
  long bad = 0;
  const auto t0 = std::chrono::steady_clock::now();
  for (long done = 0; done < frames; done += block) {
    engine.compute(block, ins, outs);
    for (int i = 0; i < block; i++) {
      if (!finite(l[i])) { if (first_bad < 0) first_bad = double(done + i) / rate; bad++; continue; }
      const double v = l[i];
      sum += v * v;
      peak = std::max(peak, std::fabs(v));
    }
  }
  const double took = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
  char b[240];
  std::snprintf(b, sizeof b, "{\"seconds\":%.1f,\"rms_db\":%.1f,\"peak\":%.4f,\"nonfinite\":%ld,\"first_nonfinite_s\":%.3f,\"cpu_pct\":%.2f}",
    seconds, 10 * std::log10(sum / std::max(1L, frames) + 1e-20), peak, bad, first_bad, 100 * took / seconds);
  say("render", b);
  return bad ? 1 : 0;
}

int main(int argc, char** argv) {
  if (argc >= 3 && !std::strcmp(argv[1], "--render")) return render(argc, argv);
  std::signal(SIGPIPE, SIG_IGN);
  std::signal(SIGTERM, on_signal);
  std::signal(SIGINT, on_signal);
  jack_status_t status;
  client = jack_client_open(kClient, static_cast<jack_options_t>(JackNoStartServer | JackUseExactName), &status);
  if (!client) { say("fail", "{\"reason\":\"jack_client_open failed: jackd down or the name taken\"}"); return 2; }
  const jack_nframes_t rate = jack_get_sample_rate(client);
  engine.init(static_cast<int>(rate));
  engine.buildUserInterface(&controls);
  out_port[0] = jack_port_register(client, "out_1", JACK_DEFAULT_AUDIO_TYPE, JackPortIsOutput | JackPortIsTerminal, 0);
  out_port[1] = jack_port_register(client, "out_2", JACK_DEFAULT_AUDIO_TYPE, JackPortIsOutput | JackPortIsTerminal, 0);
  if (!out_port[0] || !out_port[1]) { say("fail", "{\"reason\":\"could not register the outputs\"}"); jack_client_close(client); return 2; }
  jack_set_process_callback(client, process, nullptr);
  jack_on_shutdown(client, on_shutdown, nullptr);
  if (jack_activate(client)) { say("fail", "{\"reason\":\"jack_activate failed\"}"); jack_client_close(client); return 2; }
  char b[200];
  std::snprintf(b, sizeof b, "{\"client\":\"%s\",\"ports\":[\"%s:out_1\",\"%s:out_2\"],\"rate\":%u,\"controls\":%zu,\"pid\":%d}",
    kClient, kClient, kClient, static_cast<unsigned>(rate), controls.zones.size(), static_cast<int>(getpid()));
  say("ready", b);

  // Lines are split by hand: stdio's buffer would hide a second line from poll().
  char buf[1024];
  size_t have = 0;
  bool running = true;
  while (running && !quitting.load() && !jack_gone.load()) {
    pollfd p = {STDIN_FILENO, POLLIN, 0};
    const int r = poll(&p, 1, 200);
    if (r < 0) { if (errno == EINTR) continue; break; }
    if (r == 0) continue;
    const ssize_t n = read(STDIN_FILENO, buf + have, sizeof buf - 1 - have);
    if (n <= 0) break;  // the board went away, and with it every reason to sound
    have += static_cast<size_t>(n);
    size_t start = 0;
    for (size_t i = 0; i < have; i++) {
      if (buf[i] != '\n') continue;
      buf[i] = 0;
      if (!line(buf + start)) { running = false; break; }
      start = i + 1;
    }
    if (!running) break;
    std::memmove(buf, buf + start, have - start);
    have -= start;
    if (have >= sizeof buf - 1) { say("refused", "{\"reason\":\"a line longer than 1023 bytes\"}"); have = 0; }
  }
  if (jack_gone.load()) say("gone", "{\"reason\":\"jackd shut the client down\"}");
  jack_client_close(client);
  return 0;
}
