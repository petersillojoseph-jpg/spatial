# Wired Workspace 0.2.1 trial

[Portable Linux x64 archive](https://github.com/petersillojoseph-jpg/spatial/releases/download/wired-v0.2.1/Wired-Workspace-linux-x64.tar.gz) · [Checksum](../scripts/wired-v0.2.1.sha256) · [GNOME setup](../glasses/README.md) · [Plasma setup](../glasses/KDE.md) · [Standalone Build](../desktop/README.md#build-with-jarvis)

This trial packages the launcher, both Wayland adapters, Jarvis and an offline desk. Breezy Desktop supplies real tracking and virtual displays. A working Breezy setup and a calibrated XR session are prerequisites. For voice and tasks, use the existing Codex CLI login. No sign-in, camera or microphone is required for the offline preview.

## Launching the published archive on Linux

The [Ubuntu 22.04 x86-64 run](https://github.com/petersillojoseph-jpg/spatial/actions/runs/53311095235) downloaded the public 0.2.1 archive, verified its pinned digest, extracted it and opened both windows in the same temporary home. It checked their X11 window IDs, owner processes and mapped state, then sent **Ctrl+B** to Jarvis. The captured Build view shows a real temporary project containing `motion.ts`. Two local packages of this release also matched byte for byte.

[Launcher](../screenshots/wired/linux/workspace.png) · [Jarvis](../screenshots/wired/linux/jarvis.png) · [Build after Ctrl+B](../screenshots/wired/linux/build.png)

The test used Xvfb and deliberately pointed the CLI at a failing executable. The offline warning is expected. The virtual display blocked WebGL 2, so these screenshots exercise the fallback renderer. The separate Electron test on Mac verified the Blood path. The runner cannot measure Wayland projection or GPU performance on Bazzite.

The first check revealed an unhelpful pipe error and a black area in the window capture. Version 0.2.1 explains how to reconnect and keeps warnings clear of Build's controls. X11 reported a separate 240 × 26 hover window exactly over the affected area. Moving the test pointer outside the orb before capture removed the obstruction.

## What the checks cover

| Component | Observed result | Boundary |
| --- | --- | --- |
| Portable package | Verified the runtime digest, archive paths, relative link, executable, Linux x64 ELF, app resources, renderer notices and three Wasm modules | Physical display output remains untested |
| Launcher | 12 Node tests. Playwright exercised GNOME, Plasma and offline layouts at four sizes, each with one, two and three monitors | Fixture responses supply the displayed device status |
| Display adapters | 11 JavaScript and 23 Python tests covering Shell lifecycle, projection, frame expiry, helper processes, KWin requests, lock and reconnect | Simulated desktop services and disposable test processes |
| Desktop | 61 Node tests. Isolated Electron verified the Blood overlay feed, hidden, stationary and disconnected cases | No live overlay was observed through a lens |
| Build | [16 Electron checks](../screenshots/standalone/results.json) passed twice with zero external network or device permission requests. Verified packaged Wasm loading, target context, task interruption, stale edits, drag loss, input shortcuts and reduced motion | Real window and source files. Synthetic landmarks, media and Codex transport |
| Preview | Browser suite passed, including animated and reduced-motion overlay, full projection width, input focus, profile persistence, selection and curved hit testing | Local sample apps and a simulated viewport |
| Diff | Two native Rust tests and three Node integration tests, including 400 deterministic randomized comparisons against a reference distance | Limit of 256 insertions or deletions. Larger rewrites show an exact replacement span |

## Visual checks

The launcher's [initial view](../screenshots/wired/gnome.png), [small window](../screenshots/wired/gnome-small.png), [GNOME Overlay](../screenshots/wired/gnome-overlay.png) and [KDE Overlay](../screenshots/wired/kde-overlay.png) use scripted responses. The three connected screens and 120 Hz label illustrate a possible state. They are not measurements.

![Launcher showing a simulated GNOME setup and the full-width overlay choice](../screenshots/wired/gnome-overlay.png)

Compare [Side](../screenshots/wired/side-roomy.png), [Overlay](../screenshots/wired/editor-roomy.png) and [settings](../screenshots/wired/palette.png) in the actual offline preview. The larger orb can cover underlying text in Overlay. Clicks still reach the monitor. Choose Side or Compact if you need to see that area.

The [initial mockup](../screenshots/standalone/build-concept.png) and [interaction plan](build/PLAN.md) preceded implementation. Follow the captured Build session from [line selection](../screenshots/standalone/selection.png) to [simulated voice](../screenshots/standalone/voice.png), [a running task](../screenshots/standalone/task.png), [the local comparison](../screenshots/standalone/changes.png), [an external change](../screenshots/standalone/external-change.png) and [compact layout](../screenshots/standalone/compact.png).

![Standalone Build comparing two versions of a temporary source file](../screenshots/standalone/changes.png)

## Measurements

Apple M3. Run each timing test separately. The tables describe different workloads.

| File comparison, 60 alternating pairs after 10 warmups | Median | 95th percentile |
| --- | ---: | ---: |
| Reference JavaScript LCS matrix | 37.596 ms | 38.083 ms |
| Rust/WebAssembly bounded Myers with JS row creation | 0.429 ms | 0.597 ms |

Each version received two 1,800-line strings with 20 replacements spread from first to last line. The script checked complete row equality. Timings include splitting and row construction. They exclude module loading, disk reads, UI paint, speech and task execution. The reference was written to benchmark this new feature. The result reflects a different algorithm as well as a different implementation language. [Raw timings](benchmarks/build-diff-m3.json) · [Benchmark](../desktop/scripts/changes-perf.cjs)

| Offline Side mode, same browser and 1600 × 1000 viewport | [Previous build](benchmarks/wired-before-m3.json) | [Current build](benchmarks/wired-after-m3.json) |
| --- | ---: | ---: |
| Median first draw setup | 8.5 ms | 8.6 ms |
| Median first summon to final width | 320.6 ms | 328.0 ms |
| Longest first-summon frame gap | 33.7 ms | 28.7 ms |
| First-summon intervals over 25 ms | 3 | 5 |

The previous build was commit 7aba6b0. Both runs moved monotonically to the target. The first summon was slightly slower in this sample. The largest gap shrank while more intervals exceeded 25 ms, so the comparison does not establish an overall animation speedup. Overlay avoids resizing the desktop entirely.

The separate [1920 × 1080 desk run](benchmarks/wired-desk-m3.json) recorded a 7.45 ms median input-to-callback interval for 70 editor inputs and 12.65 ms to first movement across 20 simulated turns. Settling took 264.1 ms median and 276 ms at the 95th percentile. These are browser timings. Physical head tracking, scanout and sustained 120 Hz rendering need device measurements.

## Reproduce

From a clean checkout with Node 24, npm, Python 3.12+ and Chromium, run the following. The desktop has a separate dependency lock. The package script uses a pinned Electron 45.8.2 Linux x64 zip and verifies its SHA-256. An existing archive can be supplied with `--electron-zip FILE`.

```sh
npm ci
npm --prefix desktop ci
npm run build:mac
npm --prefix desktop run build
npm run test:glasses
npm --prefix desktop test
npm --prefix desktop run test:overlay
npm --prefix desktop run test:build
npm --prefix desktop run benchmark:changes
python3 scripts/package-wired.py
python3 scripts/check-wired.py
```

Use `npm start` in another terminal, then run `npm test` with Playwright Chromium installed or set `BROWSER` to a Chromium executable. To repeat the launcher captures, set `CAPTURE` to an output folder for `node tests/launcher.cjs`. Set `BUILD_CAPTURE` for the isolated Build test. Run `npm run benchmark:docking` and `npm run benchmark:desk` one at a time. The [manual Linux smoke workflow](../.github/workflows/wired-smoke.yml) checks the published archive against its committed digest and opens both windows under Xvfb with a temporary home and no Codex connection.

The compiled comparison module ships with the source. To rebuild it with a Rust toolchain that includes the wasm32-unknown-unknown target, run these commands from the repository root.

```sh
rustc --edition 2021 --test desktop/native/changes.rs -o build/changes-test
build/changes-test
rustc --edition 2021 --target wasm32-unknown-unknown --crate-type cdylib -C opt-level=3 -C panic=abort -C strip=symbols desktop/native/changes.rs -o desktop/src/changes.wasm
```

## Physical acceptance still needed

Use a disposable desktop project and save other work before testing. Verify one screen, then two and three. Check a real USB reconnection, calibration, recentering, cursor alignment and text clarity. Confirm that the overlay appears once, ignores clicks and disappears on lock, idle and disconnect. Check the KDE pointer handoff and GNOME Side restoration separately. Test in a real call with physical gestures, then compare the edited file and the task count. A working desktop window or an automated pass cannot certify these device-dependent behaviors.
