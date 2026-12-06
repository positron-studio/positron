# trowaSoft cvOSCcv: why it crashed VCV Rack (2026-12-06)

Asked: *"is this VCV OSC plugin source available somewhere, so we can validate what crashed it and what was a design
error, or can we prevent it?"*. The crashes: four on the M1 on 2026-12-01, SIGBUS in the plugin's receive thread,
under load (about 1,000 bundles a second) and on packets arriving while Rack started (`plans/plan-m1-rig.md`,
`plans/plan-rack-agent.md` section 2.5).

Source: https://github.com/j4s0n-c/trowaSoft-VCV, MIT, read at commit `1aa238ed` (2026-08-13), the files under `src/`
named below. **READ, not reproduced**: nothing here was run against Rack, and the M1's crash reports
(`~/Library/Logs/DiagnosticReports`) have not been read, so which defect fired each time is INFERRED.

## How it is built

An oscpack listener runs on its own thread (`Module_oscCV.hpp:172`, `oscListenerThread`). For every OSC message it walks
a list of cvOSCcv modules (`TSOSCBaseListener.hpp:35`, `std::vector<T*> modules`), finds the channel whose address
matches, and pushes a message object onto that module's `std::queue` under `rxMsgMutex`
(`Module_oscCV.cpp:952-958`, `addRxMsgToQueue`). The audio thread, in `oscCV::process()`, drains the queue
(`Module_oscCV.cpp:780-816`). Message objects come from a static pool of 50 per module, reused round robin
(`TSOSCCV_Common.hpp:39-40`, `USE_MODULE_STATIC_RX 1`, `OSC_RX_MSG_BUFFER_SIZE 50`, commented *"Debug MAC OS issues"*).

## Defects, most likely crash cause first

1. **The audio thread reads the queue without the lock.** `Module_oscCV.cpp:780` and `Module_oscCVExpander.cpp:570`:
   `while (rxMsgQueue.size() > 0)` runs unlocked while the listener thread pushes under the lock. `std::queue` is a
   `std::deque`, and a push can reallocate its block map under a concurrent `size()` or `front()`. That is a data race
   (undefined behaviour), and a bad pointer read from a reallocated deque map is a typical SIGBUS on macOS. At 1,000
   bundles a second of 8 channels the window is open thousands of times a second. **Bug.**
2. **The listener walks the module list without its lock.** `addModule` and `removeModule` take `mutModule`
   (`TSOSCBaseListener.hpp:53-72`), but `ProcessMessage` iterates `modules[i]` with no lock (`TSOSCCV_RxConnector.cpp:98-99`).
   When Rack loads a patch or starts, modules are added while packets already arrive: the vector can reallocate under
   the loop, or a module can be destroyed while the listener holds its pointer. That matches *"packets arriving at
   start"*. **Bug.**
3. **The listener walks the expander chain from the network thread** (`TSOSCCV_RxConnector.cpp:236-243`,
   `oscModule->rightExpander`, `dynamic_cast`). Expander links belong to the engine and change on patch edits. Same
   class as 2. **Bug.**
4. **A pool of 50 objects behind an unbounded queue.** If more than 50 messages queue up before the audio thread drains
   them (a stalled engine at start, a patch load, a burst), `getRxMsgObj()` hands out objects still in the queue and
   overwrites them. Wrong values, not a crash. **Design error.**
5. **The audio thread takes a mutex the network thread also holds**, every sample. Priority inversion: a network burst
   can make the audio thread wait, which is an xrun, not a crash. **Design error** for real-time code.

## Could we have prevented it, and can we now

- **On our side, yes, partly**: send at most a few hundred bundles a second, and never before Rack's patch is loaded.
  That narrows windows 1, 2 and 4 but cannot close them; 1 and 2 are races that can fire at any rate.
- **The fix in the plugin is small**, and could go upstream as a pull request (MIT): take the lock around the whole drain
  (or swap the queue out under the lock and process the copy), hold `mutModule` while `ProcessMessage` walks the list,
  bound the queue to the pool size and drop the oldest, and never touch expander links from the listener. Better still
  a single-producer single-consumer lock-free ring per module, the standard pattern for network to audio thread.
- **What we did**: MIDI over IAC into VCV's own MIDI to CV (`cv-erica-midi.vcv`), so no third-party network code runs
  in Rack's engine.
- **For a voltergeist Rack module of our own**: these five are the checklist. Lock-free SPSC ring from the network
  thread to `process()`, bounded, no allocation and no lock on the audio thread, no engine state touched from the
  network thread, and a stress test well past 1,000 frames a second plus packets arriving during patch load.
