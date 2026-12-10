# plan-daw-plugins: DAW plug-ins (VST3, AU, CLAP, LV2) for positron and voltergeist

**Written 2026-12-10.** Read from documentation, release pages and search results only. Nothing was installed,
compiled or run. Every version below was read on 2026-12-10 unless a date is given; where a fetched page showed a year
that cannot be right, the line says so.

## 0. Verdict

- **positron, fastest first experiment:** build `demo/devices/bullfrog/faust/bullfrog.dsp` (184 lines, already one
  Faust program, with eight audio inputs NET 1 to 8 meant for voltergeist) as a VST3 and AU with `faust2juce`, in
  GitHub Actions (Faust's own `faust-actions`), and load it in Ableton Live 11 on the M1. About **5 hours**. No new
  DSP, no UI work: the host's generic parameter view is the UI.
- **voltergeist, the right route:** a **CLAP plug-in in C++ around the existing Rack-free receiver core**
  (`plugins/vcv/src/core/`, no `rack::` in it, already built around `voltergeist.h` and lock-free rings), wrapped to
  VST3 and AUv2 with **clap-wrapper**. CV arrives as DC audio on output ports and as sample-timed notes/gates. JUCE is
  the fallback if a web UI is wanted early. First step about **8 hours**, a usable RX about 20.

## 1. The constraints

- **The work laptop is managed** (ThreatLocker, Defender passive). A binary built or downloaded anywhere under `$HOME`
  is SIGKILLed with exit 137 (measured 2026-09-28; `memory/managed-machine-ask-first.md`). So nothing is compiled on
  it, and every toolchain install is asked first. Building happens **on the M1** or, better, **in CI** (GitHub
  Actions), and the plug-in is tested in a DAW on the M1. Whether a plug-in dylib loaded by a DAW on the work laptop
  is also blocked is not known (section 9).
- The VCV plugin already cross-compiles mac-arm64, lin-x64 and win-x64 in a Linux container
  (`plugins/vcv/build.sh`: clang, lld, a mounted MacOSX.sdk, mingw). A plain C/C++ CLAP plug-in has the same shape
  and could use the same container. JUCE has not been cross-compiled that way here and probably wants Xcode.
- New scripts are `.mjs`, never Python.
- R&D, not a product: licences are footnotes (section 8). The judges are effort, RAM/CPU, latency, and reuse of code
  that exists (JS, Faust, C, the web kit).

## 2. The formats, and which hosts load them

| format | who loads it | note |
| --- | --- | --- |
| VST3 | every DAW except Logic; Live 11 and 12 | SDK 3.8 is **MIT** since 2025-10 (VSTGUI and mda files BSD-like) |
| AUv2 | Logic, Live on macOS, GarageBand | macOS only, validated with `auval` |
| AUv3 | Logic, iOS hosts | an app extension inside an app; sandboxed, so network needs an entitlement. Later, if ever |
| CLAP | Bitwig, Reaper, Studio One, FL Studio (per a May 2026 blog, unverified) | **not Ableton Live and not Logic**, no public roadmap. SDK 1.2.10, 2026-07-13, MIT |
| LV2 | Ardour, Carla, MOD, Linux hosts | relevant only for a Pi as a plug-in host |

So for the owner's Ableton Live 11 (tested with voltergeist over IAC) a plug-in must be **VST3 or AU**. CLAP alone
is not enough; CLAP plus clap-wrapper is.

## 3. C++ frameworks

| framework | version, date | licence | formats | web UI | fit here |
| --- | --- | --- | --- | --- | --- |
| **JUCE 9** | 9.0.0 2026-07-21; 9.0.x patches since (9.0.4 by 2026-10; the release page showed 9.0.7, 7 Dec, year rendered wrongly) | AGPLv3 or JUCE licence (Starter free to US$20k revenue) | VST3, AU, AUv3, LV2, AAX, standalone. **No native CLAP**, despite the roadmap; `clap-juce-extensions` (MIT) adds it | `WebBrowserComponent` since JUCE 8; TypeScript interop package on npm since 9.0.1 | the hub: faust2juce, Cmajor, RNBO, PluginCollider all emit JUCE projects. Heavy, wants Xcode |
| **iPlug2** | no releases, tracks master; CMake since 2025-12 | zlib-like | CLAP, VST3, AUv2, AUv3, AAX, WAM, standalone | WebView UI option, examples | lighter than JUCE, native CLAP; smaller community |
| **DPF** | git | ISC | LV2, VST3, CLAP, VST2, LADSPA, DSSI; AU limited (embed-only UI) | an NLnet grant for Web UIs from 2026-06; the `hiphop` fork already embeds web views | best for Linux and the Pi; weakest on AU |
| **CLAP SDK + clap-wrapper** | CLAP 1.2.10 (2026-07-13); clap-wrapper needs 1.2.8+ | MIT | CLAP natively; wrapper projects it to VST3, AUv2, standalone | none; add CHOC | a C ABI, no framework; fits `voltergeist.h` and the Rack-free core exactly |
| **VST3 SDK** | 3.8.0, 2025-10 | MIT | VST3 | VSTGUI | only through a framework or the wrapper |
| **nih-plug** (Rust) | **maintenance mode** since about 2026-05; community fork `nice-plug` 0.4.2, 2026-09 | ISC (VST3 bindings GPLv3) | CLAP, VST3, no AU | egui, iced, VIZIA, no web view | no Rust code to reuse; skip |
| Sonore SDK | 1.0.0, 2026-10 | Apache-2.0 | claims CLAP, VST3, AUv2, AUv3, AAX, LV2, header-only | not checked | read only on the vendor's own blog. Watch, do not build on |
| CHOC (Tracktion) | git | ISC | (a library) | one-header WebView: WKWebView, WebView2 without the loader DLL, WebKitGTK; also QuickJS, Duktape | the web view to add to a bare CLAP plug-in |

## 4. A web UI inside a plug-in, and how much of the kit could run there

Three proven ways:

- **JUCE `WebBrowserComponent`.** `withResourceProvider()` serves files from inside the plug-in with no network
  (macOS, iOS, Linux, WebView2); `withNativeIntegrationEnabled()` puts a backend under `window.__JUCE__.backend`;
  `withNativeFunction()` and `withEventListener()` carry calls each way; relays bind parameters to sliders. On Windows,
  `withUserDataFolder()` matters for a plug-in (the default folder may not be writable).
- **CHOC WebView** in a bare CLAP or iPlug2 plug-in: the same idea, one header, a bound C++ callback per message.
- **iPlug2's WebView** UI, the same model again.

Frond Grid's STIPPLE (`research/ref-frondgrid-stipple-2026-12-10.md`) ships AU and VST3 with this design and asks for
the WebView2 runtime on Windows. Its monochrome cells look close to positron's kit.

Frond Grid's FIELD shows the whole pattern from outside (`research/ref-frondgrid-field-2026-12-10.md`, read
2026-12-10): one page, `field.js`, is the plug-in's UI and talks to the native host (`Main.mm`) only through
`window.webkit.messageHandlers.field.postMessage` and a few `window.set*` calls. Its browser demo runs that same file
unchanged, with a 26 kB `demo.js` standing in for the host and the engine as a 94 kB `engine.wasm` in an AudioWorklet.
So one UI and one DSP core serve both the plug-in and a web page, which is the shape positron would want.

**What of positron's kit would run, as a reading of the code, not a test.** The kit is plain ES modules and
`shell.css` with no build step, so a resource provider that serves `demo/shell/` at `/shell/` loads it as it is.
`demo/export-kit.mjs` already copies the modules a page needs, their imports, `shell.css` and the fonts into another
site, and is the natural packer. What would not carry over:

- the DSP. Faust wasm, scsynth wasm and Csound in an AudioWorklet make sound in the web view's own audio context,
  which never reaches the DAW. The DSP must be native and the page only draws and sends parameter changes.
- `shell.mjs`'s page mount, `window.__demo`, the harness and anything that fetches `positron.studio` or a relay.
- WebMIDI, camera, `getUserMedia`: the host owns those.

So the controls (knob, slider, keys, readouts, the patchbay picture) are plausible; a plug-in mount of about 100 lines
replaces `shell.mjs`. Estimate 1 to 2 days for the first page on JUCE, after the native plug-in works.

**SVG or HTML: both, as on the site** (asked 2026-12-10, *"plugins: ui? our svg stuff? or html?"*). The web view is
WebKit on macOS and WebView2 on Windows, so the plug-in window renders what a page renders: HTML for the page, SVG for
the instrument. Read from the code on 2026-12-10, not tested in a plug-in:

| module | what it draws | why it should carry over |
| --- | --- | --- |
| `demo/shell/panel-svg.mjs` | the Bullfrog and Formant panels, from a description plus traced geometry | 253 lines, no imports, one `document.` call; two inks, `hardware` and `positron` |
| `demo/shell/knob.mjs` | the rotary control, dragged vertically | `movementY` and pointer capture, standard pointer events |
| `demo/shell/cables.mjs` | hanging patch cables (Verlet rope) | plain SVG, settled offline |
| `demo/shell/bay-svg.mjs` | the patchbay picture as an SVG string, no DOM | could even feed a UI with no web view, through a native SVG renderer (resvg, nanosvg), as a static picture |
| HTML kit (slider, readouts, `table.mjs`, `shell.css`) | the page around the instrument | plain ES modules; `demo/export-kit.mjs` packs them |

So the first UI step is the Bullfrog panel as it is on https://positron.studio/devices/bullfrog/ (`panel-svg` plus
knobs plus cables), loaded in the web view and wired to the native Faust engine through the bridge. Nothing is redrawn.

The bridge has FIELD's shape (`research/ref-frondgrid-field-2026-12-10.md`): the page posts `param`, `play`, `seek`
and the like through the web view's message handler, and the host calls `window.set...` back. A browser stand-in for
the host (FIELD's `demo.js`, 26 kB) lets the same page run on the site with the wasm engine, so a page and its plug-in
stay one file.

Plug-in specific, to check on the M1 before building on it:
- **Keys.** Hosts often take keystrokes before the plug-in window sees them; a keyboard on the page may need the host
  to forward them.
- **Size.** The host sets the window size, often fixed or stepped, so a layout that reflows by viewport needs a set of
  fixed sizes instead.
- **Pointer capture** inside a plug-in window, which the knob's drag depends on.

**Elementary Audio** inverts this: JS describes a DSP graph and a C++ runtime renders it natively (srvb is the
example, JUCE plus CHOC web view). MIT. But `@elemaudio/core` 4.0.1 dates from 2024-12 and npm was last touched
2025-09, the plugin-renderer was dropped in v2, and positron has no Elementary code. Not a route here.

## 5. DSP from code positron already has

| source | route | status read | effort for positron |
| --- | --- | --- | --- |
| **Faust** (`demo/devices/bullfrog/faust/bullfrog.dsp`, `formant.dsp`, `/fau/`, `/code/faust/`) | `faust2juce` (VST3, AU, standalone; `-midi`, `-nvoices`, `-osc`, presets as host programs, CMake build, JUCE 9 compatible), `faust2clap` (now builds with MSVC and MinGW), `faust2lv2`, `faust2cmajor`, `faust2rnbo`; `faust-actions` builds in GitHub workflows; the IDE's remote service (`faustservicecloud.grame.fr`) returns binaries | Faust 2.95.5; the release page showed 28 Nov with the year rendered as 2024, which the version number contradicts | **lowest**: the .dsp is the plug-in, unchanged |
| **Csound** (`demo/csound/`) | **Cabbage 3**: Csound 7, UI in HTML, CSS and JS, export VST3, CLAP or AU from a VS Code extension | 3.0.81-beta, 2026-12-04; announced on csound.com 2026-11-16 | low; Cabbage 2 exported by copying a prebuilt plug-in shell next to the .csd, so no compile. Whether 3 does the same was not checked |
| **SuperCollider** (`demo/shell/scsynth.mjs`, vendored SuperSonic wasm) | **PluginCollider**: JUCE, embeds scsynth as a library, VST3 (CLAP planned), loads `.scsyndef` saved in the plug-in state, GPLv3; host buffer must be a power of two, no sc3-plugins, multi-instance issues. **Sonic Pi Plugin**: VST3 and AU, US$99, built on SuperSonic, the same engine positron vendors; source not stated | PluginCollider 0.5.2 in development; SuperCollider 3.14.1 2025-11-23 | medium: positron's synthdefs could load into PluginCollider as they are; no UI |
| **Cmajor** | `cmaj` generates a static CLAP project or a JUCE project | "near-stable 1.0" in 2026 | only via `faust2cmajor`; no reason to add a language |
| **RNBO / Max** | exports `.vst3` and `.component` directly, or C++ source for a JUCE template | owner has Max 9.2.1 (voltergeist OSC test); an RNBO licence is not known | only if RNBO is already paid for |
| **Pure Data** | plugdata 0.9.3 (2026-02, patch 0.9.3-2 2026-03-06) is itself VST3, AU, CLAP, LV2; a VST3/CLAP exporter is announced "soon"; Camomile is the older route | positron has no Pd | skip |

## 6. Timestamps, MIDI 2.0 and automation, for voltergeist

- **CLAP** stamps every event with `time`, a sample offset inside the block. It has note on/off/choke/end, seven
  per-note expressions (volume, pan, tuning, vibrato, expression, brightness, pressure, each an absolute value),
  `PARAM_VALUE` plus `PARAM_MOD` (heard value is value plus mod, so modulation never overwrites automation), raw
  MIDI 2.0 (`clap_event_midi2_t`, four `uint32`) and a transport event (tempo, beats, signature). This is the closest
  match to voltergeist's SAMPLES and EVENTS.
- **VST3** gives sample offsets for parameter points and events, and note expression. **AU** has sample-timed
  parameter events. Both reach a CLAP plug-in through clap-wrapper.
- **JUCE** has none of the CLAP extras yet: "AudioProcessor v2", for sample-accurate automation, CLAP features and UMP
  MIDI, is in progress and not released.

What a voltergeist RX plug-in can put into a DAW, in order of how widely it works:

1. **CV as audio.** Each channel is a DC-coupled audio output, played out on the voltergeist clock, sample exact.
   Works in every host; feeds Bitwig's CV tools, a sidechain, or a DC-coupled interface into hardware. Cost: an audio
   bus per few channels.
2. **Notes and gates** as sample-timed note events (CLAP note out, VST3 event bus). Whether Live routes a plug-in's
   MIDI out to another track was not checked.
3. **Automation.** A plug-in cannot write another plug-in's parameters. It can move its own parameters and tell the
   host (CLAP output param events with gesture begin/end, VST3 output parameter changes), which the host may record as
   automation. Bitwig's modulators and Live's Max for Live are the in-host ways to fan that out.

A TX plug-in reads its audio or sidechain input (and its own automated parameters) and sends SAMPLES and EVENTS,
stamping each block from the host's sample position tied to a monotonic clock.

Two traps that cost sessions if missed:

- **Offline render.** A bounce runs faster or slower than real time. RX must hold or refuse (CLAP's render extension,
  VST3 `processMode == kOffline`), and TX must stop sending, or the stream's clock lies.
- **Block jitter.** `process()` arrives in bursts of a block, not on the wall clock. The playout clock must be a
  smoothed map from wall time to sample index; the VCV RX already does this inside Rack's engine (`SampleClock` in
  `core.hpp`) and is the model.

## 7. Testing, CI and signing

- **Validators:** `pluginval` (Tracktion; 1.0.4 seen pinned in CI, strictness 5 to 10, VST3 and AU),
  `clap-validator` (0.4.1 seen pinned), `auval` (ships with macOS), Steinberg's VST3 validator in the SDK. Projects
  pin each with a SHA-256. Validators have caught real defects (JUCE VST3 programs with empty names). Versions are from
  third-party CI files found by search, not from the tools' own pages.
- **CI:** GitHub Actions with a macOS arm64 runner (universal binary via `CMAKE_OSX_ARCHITECTURES=arm64;x86_64`) and a
  Windows runner, validators as a job after the build. Free minutes on a public repository, which both are. This keeps
  every compile off the managed laptop.
- **Signing on the owner's own machines:** none needed beyond an ad hoc signature (arm64 code must carry one; lld adds
  it) and `xattr -d com.apple.quarantine`, as the VCV README already says.
- **Signing for other people:** Apple Developer Program US$99 a year for Developer ID and notarization. Windows: Azure
  Artifact Signing (renamed from Trusted Signing in 2026) is US$9.99 a month, but **individuals only in the USA and
  Canada**; an Estonian individual would need an organisation account or an OV certificate (from about US$129 a year),
  or ship unsigned with the SmartScreen warning.

## 8. Licences, as footnotes

JUCE is AGPLv3 for open source; VST3 is MIT since 3.8; CLAP and clap-wrapper MIT; iPlug2 zlib-like; DPF and CHOC ISC;
PluginCollider GPLv3; RNBO generated code is its own licence or GPLv3. voltergeist is MIT; an AGPL JUCE plug-in in it
would be the only copyleft part, which is another reason to prefer bare CLAP there.

## 9. Recommendation per project, costed

**positron.** Bullfrog as a plug-in, no new code:

1. Add a workflow (`.github/workflows/plugins.yml`) using `faust-actions` or `faust2juce` on a macOS runner, output
   VST3 and AU for `bullfrog.dsp`, upload as an artifact. 2 h.
2. On the M1: copy to `~/Library/Audio/Plug-Ins/`, clear quarantine, `auval -a`, open in Live 11, play the eight NET
   inputs from a voltergeist stream through Live's audio routing. 2 h.
3. Write down CPU per instance and latency against `/devices/bullfrog/` in the browser. 1 h.

Total about 5 h. The jack-select controls in `bullfrog.dsp` become integer host parameters, which is ugly but works.
Second experiment, if the first holds: the kit's Bullfrog panel in a JUCE web view (section 4), 1 to 2 days. A cheaper
detour with no CI at all is the Faust IDE's remote export (minutes), but its macOS targets read as `osx/vst` and may
be VST2 only; not checked.

**voltergeist.** `plugins/clap/` beside `plugins/vcv/`:

- Core: link `plugins/vcv/src/core/` (Receiver, SpscRing, SampleClock, TxEngine) unchanged; it has no Rack
  dependency.
- Plug-in: CLAP, C++, one RX with an 8-channel CV-as-audio output and a note output; settings as CLAP parameters and
  state; no UI at first (host generic). clap-wrapper for VST3 and AUv2.
- Build: in CI, and optionally in the existing cross-compile container.
- First step, **about 8 h**: RX only, one stereo pair of CV out, built in CI for mac arm64, validated with
  clap-validator and auval, `node tools/send.mjs --gate` heard in Reaper or Bitwig as CLAP and in Live 11 as VST3.
  A usable RX plus TX with offline-render handling: about 20 h more. A web UI reusing `web/` pages through CHOC: later.

## 10. What was read and what was not tested

- **Read:** JUCE release pages and licence page, the JUCE 9 news via search, `juce_WebBrowserComponent.h`, iPlug2 and
  nih-plug READMEs, CHOC README, CLAP `events.h`, Faust tools docs and release notes, Elementary README and npm
  registry, PluginCollider README, the Sonic Pi plugin page, search summaries for Cabbage 3, plugdata, RNBO, Cmajor,
  DPF, clap-wrapper, VST3 3.8, signing prices and CI validators. Local: voltergeist README, PROTOCOL, VCV README,
  build.sh and core headers; positron's Faust, scsynth and Csound files.
- **Not tested, anything:** no framework built, no plug-in loaded, no validator run. Host CLAP support and Live's
  plug-in MIDI-out routing are from secondary sources. Two release dates (Faust 2.95.5, JUCE 9.0.7) were shown with a
  2024 year by the fetch tool and are surely 2026. Sonore SDK and the TT Lab blog are vendor or low-quality sources.
  Whether Cabbage 3 exports without compiling, and whether Sonic Pi Plugin's SuperSonic is open, are open.

## 11. Open questions for the owner

1. Which DAWs are on the M1: Live 11 only, or also Bitwig or Reaper (CLAP hosts)? Logic?
2. May GitHub Actions build plug-ins for positron and voltergeist (public repos, free minutes), so nothing compiles
   locally?
3. Should a plug-in ever load on the work laptop? A DAW loading a dylib under `~/Library/Audio/Plug-Ins/` may meet
   ThreatLocker exactly like a binary; reading its log after one try would answer it.
4. Is there an RNBO licence? If yes, Max patches become a third route.
5. Is Windows wanted at all, and is an Apple Developer account (US$99 a year) wanted for sharing builds?
6. voltergeist plug-in: CLAP plus wrapper with no UI first, or JUCE with a web UI from day one?
