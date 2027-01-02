# Monitor motion, edge lighting and recovery

[Mac preview and interactive comparison](../downloads/Spatial-Mac.zip?raw=1) · [27-second recording](../renders/Workspace-in-motion.mp4) · [Bazzite GNOME trial](../downloads/Spatial-Bazzite.zip?raw=1)

## The strip above the editor

The monitor bent around the viewer, while its rectangular shadow left an unlit band between the glow and the curved bezel. The corrected version builds the glow mask from the same outline used for clipping and the border. It caches that mask at calibration time, so changing the tint or turning the monitor does not require another full-screen blur.

**Before** · 35% curve, Roomy, Speaking

![Dark straight band above the original curved editor](../screenshots/monitor-update/rim35-before.png)

**After** · same browser, resolution and settings

![Glow follows the corrected top edge](../screenshots/monitor-update/rim35-after.png)

| Actual browser captures | Before | After |
| --- | --- | --- |
| Full editor at 1600 × 1000 | [Original](../screenshots/monitor-update/editor-before.png) | [Updated](../screenshots/monitor-update/editor-after.png) |
| Maximum curvature | [Original](../screenshots/monitor-update/rim100-before.png) | [Updated](../screenshots/monitor-update/rim100-after.png) |
| Display view with diagnostics at 1280 × 720 | [Original](../screenshots/monitor-update/display-diag-before.png) | [Updated](../screenshots/monitor-update/display-diag-after.png) |
| Playback controls at 640 × 360 | [Original](../screenshots/monitor-update/small-controls-before.png) | [Updated](../screenshots/monitor-update/small-controls-after.png) |

The [edge test](../tests/rim.cjs) subtracts a second capture with the glow hidden to isolate the lighting from the room. Across the centre 26% of the display it checks the largest mean RGB change between adjacent rows near the old cutoff. At the marked upper edge the jump fell from **22.38 to 1.05** on a 0–255 scale. All 12 updated strips passed the limit of 4 and retained measurable glow. They cover top and bottom, Roomy at 35%, Compact at 100% and display view at 100%, each at 1× and 2× density.

## Four regression checks

| Reproduction | Verified result |
| --- | --- |
| Press V then D at 1280 × 720 | The diagnostics strip clears the editor tab. A click at the centre of Close file closes it. |
| Press J at 640 × 360 | The playback rail clears the three monitor buttons. Clicking the left dot selects Browser. The outer field stays in place. |
| Lose one of three outputs | The simulated Shell reports recovery on the next sample. With a working helper all three screens return by the six-second check. Two delayed retries limit repeated failures. Short tracking interruptions no longer reset the age of an existing deficit. |
| Move the system clock backwards during Speaking | The simulated overlay discards the stale frame and resets its timestamp comparisons. Fresh frames can return. A monotonic clock governs expiry. |

The browser checks exercise actual pointer hits and cover 17 viewport sizes. The native tests inject display loss, brief scene rebuilds over 180 simulated seconds, tracking loss, clock changes, lock and a replacement graphics pipeline.

## Mac measurements

The [baseline](https://github.com/petersillojoseph-jpg/spatial/commit/6551c72018783350182018551cf79944d290e11b) includes full-image curvature. Both builds ran in headless Brave, Chromium 154, on the same Apple M3 Mac at 1×. Each 1920 × 1080 run used a fresh Coding profile at 35% curvature with content lighting. After warming the editor and discarding four turns, the test recorded four idle seconds, 70 inputs and 20 keyboard turns. Jarvis stayed hidden. The runs were separate from video capture.

| Browser measurement | Before median | After median | Before p95 | After p95 |
| --- | ---: | ---: | ---: | ---: |
| Arrow to settled view | 381.5 ms | **263.75 ms** | 382.6 ms | 276.1 ms |
| Arrow to first transform change | 14.9 ms | **13.25 ms** | 16.0 ms | 14.9 ms |
| Input to next callback | 7.35 ms | 8.00 ms | 15.0 ms | 14.6 ms |

A single monitor turn now takes 260 ms by design, down from 370 ms. Redirects inherit velocity. A reversal brakes for up to 28 ms and stays within the outer stops. Reduced motion still snaps. The [trajectory tests](../tests/turns.cjs) sample at simulated 60, 90, 120 and 144 Hz.

The median callback interval stayed at 16.7 ms. Neither run had an interval longer than 1.5 times the idle median during typing or turns. Median typing time rose 0.65 ms, while p95 improved by 0.4 ms. System-wide GPU medians went from 0% to 9% during idle, 76.5% to 79% while typing and 78% to 78% during turns. The counter includes other applications and updates at its own rate. These runs do not establish GPU or battery savings.

### Idle work

An early version blurred the glow at full resolution and had 28 long intervals during turns. Caching the mask fixed that issue. Another run exposed a separate cost, with 39% median system GPU activity at idle. The desk was updating a preset light every 280 ms even when the selected Content mode did not use it. Content lighting now responds to actual changes and the timer runs only for a breathing preset or reduced-motion playback.

In a [separate idle check](benchmarks/idle-m3.json), the original pages recalculated styles 14 times each and the updated pages did so zero times. The [probe](../tests/idle-perf.cjs) opened fresh offline previews in before, after, after, before order. Each page rested 1.4 seconds, then the probe took 16 samples at least 250 ms apart. Timestamp, task time and script time are Chromium elapsed seconds. The activity counter is system-wide. An active editor, open diagnostics and animated playback are outside this test.

### First summon

Each build ran on six fresh offline pages at 1600 × 1000. After a 700 ms wait, each page received J, A, A, J, J, J. The test sampled width relative to the field at animation callbacks. The first frame with a ratio change greater than 0.0001 counts as movement. The first frame within 0.0001 of the target counts as settled. All 36 transitions per build moved monotonically.

| First summon per page | Before | After |
| --- | ---: | ---: |
| Median main-thread work for first requested draw | 20.50 ms | **8.90 ms** |
| Median key to first movement | 43.85 ms | 45.70 ms |
| Median key to settled width | 326.10 ms | 319.70 ms |
| Median longest callback gap | 27.80 ms | 29.70 ms |
| Worst callback gap across first summons | 50.70 ms | 33.30 ms |
| First-summon gaps over 25 ms | 3 | 5 |

The first requested draw used 56.6% less main-thread time. One detached draw now pays for context and shader setup during idle time. That can allocate GPU resources even when the assistant is never shown. An immediate summon can still pay the original cost. Docking keeps the original 300 ms timing. First movement came 1.85 ms later at the median and there were two more gaps over 25 ms. The worst first-summon gap shortened by 17.4 ms. All six repeat summons stayed below 25 ms per gap. An intermediate development run also had a single 214.5 ms stall, which did not recur in the final six first summons. Small samples cannot establish a worst-case bound.

The [HUD comparison](../tests/appearance.cjs) isolated the assistant against a solid background with phase and energy fixed by reduced motion. All eight PNGs matched byte for byte across Compact and Roomy for Listening, Thinking, Speaking and Muted. The Blood source, WebGL adapter, orb binary, desktop assistant and voice permissions are unchanged from the baseline.

[Desk, edge and first-summon measurements](benchmarks/monitor-update-m3.json) · [Before traces](benchmarks/docking-before-m3.json) · [After traces](benchmarks/docking-after-m3.json) · [Recording timestamps](benchmarks/workspace-recording.json)

### GNOME simulation

The [Shell probe and reproduction steps](../glasses/README.md#simulated-shell-benchmarks) compare the production extension in a mocked Shell. With an idle 1 Hz publisher, event-driven updates reduced existence and metadata checks from 2,400 to 120 per simulated minute. All 60 frames were read. At 20 Hz both builds still read all 1,200 frames. A slow probe catches missed notifications.

The margin now follows the output actor’s frame clock. The simulated 120 Hz opening went from 19 updates in 304 ms to 36 in 300 ms. This counts scheduled updates. Physical refresh, Bazzite composition, XREAL tracking, display recovery and input-to-photon latency require testing with the wired glasses.

## Repeat the checks

Use Node 22+, Python 3 and Playwright with Chromium. Set BROWSER to the executable for a local Chromium build. Start the server with `npm start` in another terminal. Run each benchmark separately without recording.

```sh
npm ci
npm run build:mac
npm test
npm run test:glasses
node tests/desk-perf.cjs > build/desk.json
node tests/docking-perf.cjs > build/docking.json
node tests/rim.cjs > build/edges.json
```

To reproduce the original offline build from a clone with history, run the following in the updated checkout. The old archive and screenshots stay in a temporary directory. The old preview is expected to fail the straight-seam test.

```sh
baseline=$(mktemp -d)
git archive 6551c7201878 prototype/threejs scripts/mac-preview.mjs scripts/serve.py | tar -x -C "$baseline"
(cd "$baseline" && node scripts/mac-preview.mjs)
old="$baseline/build/Spatial-Mac.html"
BASELINE="$old" node tests/appearance.cjs
BASELINE="$old" node tests/idle-perf.cjs > build/idle.json
PREVIEW="$old" node tests/docking-perf.cjs > "$baseline/docking.json"
PREVIEW="$old" node tests/rim.cjs > "$baseline/edges.json"
```

For baseline keyboard measurements, run `python3 "$baseline/scripts/serve.py" 4180` in the shell with that variable. In a separate terminal in the updated checkout use `PORT=4180 node tests/desk-perf.cjs > build/desk-before.json`. See [testing](TESTING.md) for the desktop smoke test and [setup](../glasses/README.md) for hardware checks.
