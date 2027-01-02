# Setup, tests and capture

## Portable Linux and standalone Build

See [first launch and multi-camera checks](FIRST_LAUNCH.md) for 0.3.0 and [the earlier trial report](WIRED_TRIAL.md) for the archive, scripted launcher fixtures, standalone hand selection and voice tests, benchmark reproduction and pending physical checks. Run desktop tests separately from the browser suite. The isolated Build test uses a temporary project and fake transport.

## Mac glasses preview

The [monitor update checks](MONITOR_UPDATE.md#repeat-the-checks) cover turn reversals, click targets, a pixel test for the straight strip, first draw timings and Jarvis image parity. Use `npm run benchmark:docking` after building the offline preview.

Run `npm run build:mac` to package the standalone file. With a local server running, `node tests/glasses.cjs` checks the animated server version and offline file with reduced motion. `node tests/orb-batch.mjs` compares Blood primitive and vertex streams. Both tests run under `npm test`. Run the [two benchmarks](ORB_BENCHMARK.md) on an otherwise idle Mac, separately from the browser suite. Set `PORT` for non-default loopback ports. See the [manual checks](MAC_PREVIEW.md).

The [desk settings suite](../tests/desk-settings.cjs) checks profile switching and retention, storage denial, calibration extremes, local colour changes, hidden player catch-up and the diagnostics overlay. Both served and offline builds run in `npm test`. Run `npm run benchmark:desk` with a local server to [measure simulated turns and editor inputs](DESK_PERFORMANCE.md). Run `npm run benchmark:wave` without a server for the [isolated GLSL experiment](WAVE_GPU.md). Use `-- --quick` for a quick waveform check. Keep timing runs separate.

For a manual Mac counter check, run `npm run start:gpu` and open [the local GPU view](http://127.0.0.1:4193/glasses/?gpu). Press D, type, press Esc and look around. Check for measurements and close the overlay. A plain request without the diagnostics header must return 404. The same preview without the GPU query and the standalone build should perform no polling.

The [curvature test](../tests/curvature.cjs) checks round trips through the cylindrical projection, compares interior pixels of the photo to an independent projection and drags a selection at curved coordinates. It runs at 1× on the server and at 2× offline.

## Bazzite wired workspace

Run `npm run test:glasses` for the mocked Shell, projection, actual desktop frame format, disposable display helpers and isolated installer checks. In `desktop`, run `npm test` and `npm run build && npm run test:overlay` for the desktop feed and offscreen Electron smoke test. Use the [hardware checklist](../glasses/README.md) separately. Neither the mock Shell nor a Mac browser verifies GNOME compositing or XREAL tracking.

## Bazzite screen bridge

Use the [host test procedure](../bazzite-bridge/README.md) for Rust checks, synthetic encoder tests, isolated portal tests, single-viewer WebRTC checks and the consent-based GNOME check. The browser suite does not open the desktop picker.

### Mac control checks

Run the [remote input checks](../bazzite-bridge/README.md#remote-input-checks) on a trusted network. They cover permission denial, lock, view-only startup, focus, input delivery and release, plus an optional continuous playback test. Verify the Mac launcher and physical input separately on a Mac and GNOME desktop.

### Local 3D mirror checks

Run the bridge’s isolated portal test with `--stream`. It exercises the launcher command with a synthetic PipeWire feed, checks motion in the WebGL canvas, toggles flat and 3D views, and checks release after disconnect and lock. A WebGL 2 browser is required for this test. For manual acceptance, open **Screen Viewer**, pair and choose a non-sensitive moving window. Verify orientation and small text, move and resize the display, switch presets, collapse and reopen, then revoke sharing. Test a whole monitor with the viewer on another display to avoid visual feedback.

### Jarvis checks

The regular isolated stream test checks activation, cancellation, microphone denial and release of a late permission grant on exit from 3D. See the [optional voice test](../bazzite-bridge/README.md) for a real Codex audio round trip with generated speech. This requires consent to use the signed-in account. For manual acceptance check physical microphone and speaker selection, echo, mute, ending during a reply, screen lock and fresh activation. Keep sensitive speech and desktop content out of tests.

### Receiver checks

Run `screen-bridge preview` and check the eight-digit keypad, help dialog, moving test pattern, fullscreen exit, fit versus fill and statistics. Verify that disconnect removes the last frame. Repeat with a new code. On a future headset, first confirm that the browser can display and verify the laptop’s temporary certificate fingerprint. If it cannot, stop before entering the code. Test a pattern over the LAN before asking for a desktop source. Record input comfort, readable text, actual decoder, dropped frames, wireless loss and revocation separately from laptop results.

## Local development

Use Git, Node.js 22 or newer with npm, Python 3 and a WebGL 2 desktop browser. The test host used Node 24. Runtime ES modules, Three.js, shaders and assets are bundled locally. Playwright is pinned by [package-lock.json](../package-lock.json). No account or headset is needed to run the browser reference.

**macOS** — install the development tools in user space using your normal tool manager. For automation choose Playwright Chromium or export `BROWSER` pointing to a compatible Chromium-family executable. The variable is an executable path, without command-line arguments.

**Bazzite** — run the same shell commands in an existing user development environment. A [Distrobox](https://docs.bazzite.gg/Installing_and_Managing_Software/Distrobox/) container is an option if tools are missing. For example, create a dedicated environment with `distrobox create --name spatial-dev --image docker.io/library/node:24-bookworm`, enter via `distrobox enter spatial-dev` and confirm `git --version`, `node --version`, `npm --version` and `python3 --version`. Install any missing tools inside the container. Open the loopback address in a host browser. Containerised browser tests may need browser libraries and GPU access inside the container. Keep the immutable host image unchanged. This path awaits a Bazzite run.

```sh
git clone https://github.com/petersillojoseph-jpg/spatial.git
cd spatial
npm ci
npm run build
npm start
```

Open [the preview](http://127.0.0.1:4173/). Stop with Control-C. The build copies only the runtime tree to `dist/`. For a clean production preview use a fresh checkout and `SERVE_DIST=1 npm start` after building. For another port run `npm start -- 4180` and set `export PORT=4180` in the test terminal. Use HTTP, since opening the HTML as a file can block ES modules.

## Automated checks

With the preview running, open a second terminal in the repository root.

```sh
npx playwright install chromium
python3 tests/docs.py
npm test
```

Skip browser installation when `BROWSER` already names a compatible local executable. The suite checks palm samples and cancellation, timeline state, scrolling through the walkthrough's interactions, display manipulation, input, layouts, gesture settings, room recall, assistant states, silent analyser amplitude, pinning, placement and both sweep directions. The assistant test rejects non-local page requests. Set `CAPTURE` to a scratch directory to save three study frames. `node tests/sweep.mjs` can run without a server. The timeline and browser tests need the server.

Manually inspect a dark and bright scene, controls at smaller widths, desk reach, minimisation, archive exclusion and an orb moved near a focused screen. Test with microphone permissions denied. The preview must still work.

## Reproduce the original walkthrough

Use a browser that supports hardware H.264 WebCodecs encoding at 2560 × 1440 and an FFmpeg build with the setts bitstream filter, AAC and ffprobe. Browser support varies across systems. A browser capable of playing the film may lack encoding support. Set `FFMPEG` and `FFPROBE` to executable paths if needed. Keep the server running.

Choose unused output paths because render and mux write directly to their destinations.

```sh
mkdir -p build
node scripts/render.cjs build/check.h264 1
node scripts/render.cjs build/film.h264
node scripts/mix.mjs build/foley.pcm
scripts/mux.sh build/film.h264 build/foley.pcm build/walkthrough.mp4
python3 scripts/verify.py build/walkthrough.mp4
```

Check the smoke test reports 60 frames and zero out-of-order timestamps. The full export should report 15,600 frames, zero out of order and no encoder errors. The mix is 48 kHz signed stereo PCM. Verification inspects metadata and still dimensions and decodes the full file. To verify the original asset instead, follow [the release guide](../renders/README.md).

`npm run stills` regenerates the tracked PNGs and `python3 scripts/gallery.py` rewrites their local HTML index. Use a separate checkout for that operation and review before replacing originals. The 260-second timeline predates Jarvis and Unfold. Their demos remain interactive.

## Device matrix for future work

| Trial | Record and check |
| --- | --- |
| Native baseline | Build versions, selected refresh, frame time p50/p95, readable text, passthrough, tracking drop and regain. |
| Network | Host encoding, Wi-Fi quality, first frame, input-to-visible p50/p95, A/V skew, packet loss, reconnect and revoke. |
| Surfaces | One then multiple distinct sources, each orientation, curved corners, snapping, overflow and minimised focus. |
| Desk | Sitting heights, both hands, key error rate, palm rejection, simultaneous modifiers and input release on lock. |
| Reveal | Deliberate trials at different speeds, interruption, ordinary typing, false positives per hour and pose recovery. |
| Room | Changed light, moved furniture, different room, invalid anchor, recalibration and deletion. |
| Assistant | Mic denied, no pre-wake transfer, interruption, budget stop, network loss, mute and placement checked for both eyes. |
| Sustained load | At least 30 minutes at the proposed quality level. Report frame drops, heat, battery, readability and comfort. |

Record failures as well as successes. Strip identifying details and never upload captures of real desktops or personal spaces without consent.

## Expanded release

Use the same running server, browser and rendering dependencies as the original. These commands select the 410-second sequence.

```sh
mkdir -p build
EXPANDED=1 node scripts/render.cjs build/expanded.h264
EXPANDED=1 node scripts/mix.mjs build/expanded.pcm
scripts/mux.sh build/expanded.h264 build/expanded.pcm build/expanded.mp4
EXPANDED=1 python3 scripts/verify.py build/expanded.mp4
node scripts/studies.cjs build/study-stills
```

Expect 24,600 frames and no order errors. The still generator defaults to the tracked expansion directory if no destination is given. Always select a scratch path for reviews. The interactive player uses the expanded score by default. The original export endpoint and original audio clock are preserved.

Run `npm test` against the built server for all suites. `node tests/actions.mjs` can run independently. `REVIEW=build/review node tests/studio.cjs` captures the tool panels while exercising imports, placement, display count, drawing, shortcut isolation, emergency stop, history and transparent capture. Results and limitations are in [verification](VERIFICATION.md).

## Proposed acceptance criteria for native trials

These are provisional design gates, not benchmark results.

- Record at least 30 deliberate trials per gesture per supported hand and 30 minutes of ordinary use. Target 90% successful deliberate activation and zero accidental destructive actions. Report false positives per hour, including snap, wrist and loop confusion.
- Decode a 1080p60 source for 30 minutes before a second track. Target under 1% late frames at the chosen rate, p95 input-to-visible below 100 ms on a recorded local network and no stuck keys after loss.
- Compare CPU/GPU p95 times with the actual refresh budget. Record thermal state, throttling and battery percentage over a 30-minute mixed workload and a matched idle baseline. Reject thermal warnings or sustained rate collapse. Set a battery budget only after measurement.
- Repeat room entry ten times, targeting ≤20 mm desk error and zero silent restores in another room. Test desk movement. Compare 100-character typing trials across users and aim for fewer than 5% uncorrected input errors.
- Compare left/right, near/far and mono routing. Require no duplicate route, feedback or audio after revocation. Run every screenshot mode with camera access denied, then inspect output for excluded pixels. Block an affected mode on any leak.

Still pending are off-device Wi-Fi testing, native disconnect/reconnect, sustained headset tests, signed packaging and the optional authorised CLI experiment.

### Shared assistant renderer

The [orb build notes](../shared/orb/README.md) cover regenerating the two client copies. Run the browser suite above, then build and test the standalone desktop with the commands in [desktop](../desktop/README.md). For the local viewer, rebuild the bridge and run its [synthetic streaming tests](../bazzite-bridge/README.md). In the 3D mirror the assistant canvas should report the Blood renderer before voice is enabled. No online voice test is needed for a rendering change.

### Phase 8 desktop and room

The [room guide](../shared/workspace/README.md) includes mouse, keyboard and launcher instructions. With the preview running, `node tests/workspace.cjs` exercises Blood and a blocked module in separate pages. Set `CAPTURE` to a scratch directory to inspect pinch, desk and agent preview frames. Run `npm test` for the full simulator suite.

In `desktop` run `npm run build` then `TEST_ROOM=1 TEST_SCENE=1 TEST_LOOPBACK=1 npm run test:desktop`. Repeat with `TEST_CANVAS=1` to exercise native and Three.js fallbacks. These tests reuse the signed-in CLI startup check, inject local picture events and replace call signaling with an isolated WebRTC peer. The [bridge checks](../bazzite-bridge/README.md) cover the independent local mirror.

### Phase 9 worlds

Use the [asset build](../shared/worlds/README.md) to regenerate the five GLBs and Retina light plates. A second local build on the same Vulkan device reproduced all ten files byte for byte. The simulator workspace test visits each world, switches weather, toggles Zen and local audio, restores the layout and exercises a missing garden asset. The desktop room smoke test injects an Orbit request into the renderer. The session unit test checks tool validation including stale turns and worker threads. These tests use synthetic inputs. Live Codex interpretation, headset rendering and host application audio routing are outside their scope.

### Integrated desktop viewing

Build the bridge release, install it at `~/.local/bin/screen-bridge` for development and build the desktop app with `npm run build` from `desktop`. Run `/usr/bin/python3 tests/portal.py --jarvis` and `/usr/bin/python3 tests/portal.py --jarvis-extend` from `bazzite-bridge` in a graphical session. To check the installed Electron bundle set `TEST_ENTRY="$HOME/.local/share/jarvis-desktop/current/resources/app/electron/main.js"`. The desktop checks require a signed-in CLI. Use the private fixture to keep the real desktop, camera and microphone out of the test.

The room test first verifies the rendered pixels of a paused single-frame video. The fixture then supplies a synthetic PipeWire video through a private portal, exercises the integrated WebRTC receiver in 3D and flat views, changes worlds, folds and unfolds the display, opens images and agents, and checks that ending video leaves the local voice loopback connected. Confirm the portal closes. Run the independent bridge stream and lock checks as well. The extension fixture creates two synthetic video sources, private display grants, mock cursor coordinates and hand landmarks. It checks mouse entry, a pull into a new screen, one bounded drag, pinch → open palm → pinch focus switching, return after blur, independent removal and full cleanup. Repeated taps without the palm must not click. Check both streams and control labels in the captures. On hardware, open a scratch editor on the primary virtual display. Pull its title bar into free space and approve the extra monitor. Test typing, switching focus, release, removing one display and stopping the room. Real source selection and Quest hardware still need manual verification.
