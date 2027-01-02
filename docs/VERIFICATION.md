# Evidence and gaps

The [monitor update](MONITOR_UPDATE.md) includes the 1600 × 1000 edge comparison, controls at 17 viewport sizes, first-summon traces and the simulated GNOME recovery tests. The eight isolated HUD screenshots matched the previous build byte for byte.

## Wired integration and cylindrical content

The [companion](../glasses/README.md) passed ten Node checks and nine Python tests on the Mac, including a simulated GNOME lifecycle and real subprocess cleanup with disposable display helpers. The same tests passed from a clean extraction of the Bazzite source archive. The 50 desktop tests and a separate offscreen Electron smoke test passed. The latter compared transparent orb pixels from the production Blood HUD with the isolated feed, using synthetic activity. No live call or desktop capture was used.

The browser suite passed with the curved image in the served and offline previews. The mean absolute colour error against a predicted cylindrical photo, divided by the error against the flat photo, was 0.121 at 1× and 0.061 at 2×. Lower is better. This checks the image interior independently of the frame. Pointer placement and drag selection also passed. [Fresh timing samples](benchmarks/curved-desk-m3.json) cover the default 35% Coding profile.

The GNOME API surface, actual PipeWire outputs, optical motion, pointer alignment in the lenses, calibration and removal still require testing on the target Bazzite computer. No real GNOME extension was installed in this pass.

## Wired glasses preview on the Mac

The [standalone preview](MAC_PREVIEW.md) and the served build passed Playwright checks on an M3 Mac using Brave. The offline file ran with network access disabled and reduced motion. The served build ran with motion enabled. The [checks](../tests/glasses.cjs) cover the actual rendered blue waveform, both docking scales, all four silent states, focus during summon, text selection, scroll, file switching, drag turns, preset isolation, lighting, a local article and the silent player. All four Rust unit tests, the simulator suite, the desktop production build and all 46 desktop unit tests passed.

The [measurements](ORB_BENCHMARK.md) include 720 timed frames per path for the running room and each isolated size. Twelve isolated frame pairs were pixel-identical. The original Blood geometry module is preserved byte for byte at the start of the packed module. This check used the shipped Blood binary and rebuilt the C helper. Live voice, a physical headset, Breezy, a paired host and desktop Electron end-to-end input were outside this run.

[Desk measurements](DESK_PERFORMANCE.md) cover 70 input events and 20 simulated turns on the Mac. The profile, reactive lighting, background playback and timing checks passed offline and on the local server. Mac system GPU reporting was checked separately, including enabling and stopping polling. The [shader experiment](WAVE_GPU.md) is isolated from all product code and did not reach exact pixel parity. The shipped orb and desktop sources are unchanged from `3c35553`.

## Preserved

- Original [Three.js implementation](../prototype/threejs/), score, animation rigs, shaders, environment maps, hand meshes, licensing notices and design notes. Repository tooling uses root-relative paths.
- The [original walkthrough](../renders/README.md) is a separate release asset. Its published size and SHA-256 match the original. The [film verification record](../prototype/threejs/VERIFICATION.md) documents full decode and sampled frames.
- All 32 chapter PNGs, their local HTML index, 125 earlier review images, and all five supplied reference PNGs. The five were compared byte for byte. Four superseded originals are isolated in the archive. Three additional captures show the current interactive extensions. See [inventory](../mockups/README.md).

## Checked on macOS

Dependency installation, static build, loopback preview and automated Chromium-family browser tests ran on Apple silicon. Checked the timeline and existing controls, all ten assistant states, analyser response in the original study, dragging, pinning, dismissal, compact and unavailable placement, both simulated sweep directions and recovery of saved display poses. The new render paths produced a 60-frame smoke test and a complete stereo mix. The preserved MP4 passed full audio/video decode and the still headers passed validation.

## Desktop chat logs and memory

Isolated profiles exercised signed-in typed requests, a memory index edit mid-thread, a durable preference write, explicit text and voice queries for synthetic history, and local voice transcript capture. Tests cover denial on routine requests, expiration of grants, restricted file modes, interrupted speech, and the 30-day cutoff. The installed user service removed a synthetic 31-day entry and kept a 29-day entry. This is a simulated age check. A future login catch-up and 30 days of continuous operation remain unmeasured.

## Linux desktop wake word

An isolated Electron profile and synthetic microphone exercised the real local ONNX models with signed-in Codex realtime. A bare wake with the window hidden scheduled one 592 ms local “Hello there” before the WebRTC answer, with no second greeting during the 5.5-second observation after the answer. A single utterance opened the UI. In a separate call, a later user command revealed the same session and “go to sleep” ended it. Tested lock and unlock events, preference changes and login entry removal. Automated tests cover gating audio across connection and mute, command parsing and preference ownership. Physical microphone recognition, false positives and a full GNOME login still need field testing.

## Bazzite host experiment

Tested on Bazzite 45 GNOME Wayland, Rust 1.99.1 and GStreamer 1.28.10. The [host bridge](../bazzite-bridge/README.md) queried the real ScreenCast v5 portal. It advertised monitor, window and embedded cursor support. Separate release runs used the same 10-second moving test pattern at 1920 × 1080, 60 fps. A local software decoder checked the two encoded streams.

| H.264 encoder | Source frames | Encoded | Decoded | First output observed |
| --- | ---: | ---: | ---: | ---: |
| NVIDIA NVENC | 600 | 600 | 600 | 111 ms |
| Intel VA-API | 600 | 600 | 600 | 43 ms |

The final column measures pipeline startup sampled at 20 ms intervals. The simple test pattern cannot establish desktop bandwidth, interactive latency, headset performance or visual quality. A separate run with the NVENC plugin omitted from the test plugin directory automatically selected VA-API and decoded 120 of 120 frames.

The isolated integration test passed a live 1280 × 720, 30 fps BGRx pattern through a private PipeWire server. An emulated portal transferred a real descriptor over a private D-Bus connection. The bridge scaled it to 1080p and encoded 62 of 62 input frames in one timed run. Tested picker cancellation, session revocation, screen lock, preparation for sleep and Ctrl+C. These events were simulated. No private desktop pixels were accessed. The static browser build and simulator tests also passed on this host.

### WebRTC viewer

On the same laptop, Chromium received 1920 × 1080 H.264 using NVENC over loopback and Intel VA-API through the laptop’s private IPv4 address with HTTPS signalling. The release tests checked at least 180 presented frames per run, motion in sampled pixels, zero audio tracks, rejection of a wrong code and foreign origin, listener closure after pairing and host exit on viewer disconnect. The browser test pins the ephemeral certificate key for the HTTPS run.

Separate tests streamed a synthetic PipeWire source through the isolated portal to Chromium. Viewer disconnect and simulated screen lock closed the portal grant and cleared playback. These checks did not measure over-the-air throughput, packet loss, end-to-end latency, Quest decoding, certificate handling on Horizon OS or real desktop capture.

### Phase 3 receiver checks on the laptop

The current **Screen Viewer** launcher uses the mirror command. With a private portal and a stub for the browser launch, the test verified the loopback URL and paired Chromium with the simulated desktop. Disconnect and simulated lock both released the grant.

The local preview opened the installed Chromium Flatpak in an isolated headless test profile and played the synthetic stream at 1920 × 1080. Two samples showed 59 fps. The launcher entry passed desktop file validation and was visible to the desktop application registry. The graphical launcher itself was not clicked.

The automated browser checks covered reduced motion, a 390-pixel-wide keypad, corrections, wrong codes, keyboard submission, fullscreen entry and exit, automatic control hiding and reveal, fit and fill, stats and disconnect. The portal fixture also confirmed playback and cleanup on simulated lock. The Rust checks, static build, documentation checks and full simulator suite passed. This evidence covers a laptop receiver only. It does not establish hardware decoding, comfort, network performance or browser certificate support on Quest.

### Phase 4 desktop in the room

The isolated portal fixture streamed synthetic video into the launcher’s 3D path. The browser test sampled moving pixels on the WebGL canvas, switched to flat video and back on the same connection, exercised monitor dragging, recentering and the simulator toolbar, and verified the room disappeared after disconnect and simulated lock. Installed Chromium with GPU rendering enabled displayed the curved monitor and supported Shift-drag resizing. With WebGL disabled, the receiver fell back to flat playback. The direct private-address HTTPS viewer also passed with VA-API.

These tests used synthetic content. Received video FPS does not measure the 3D renderer’s frame rate. Real desktop readability and headset behaviour still require user-device checks.

### Phase 5 local Codex voice

Tested the debug and release bridge on the laptop with Codex CLI 0.178.0-alpha.5, headless Chromium and an isolated synthetic PipeWire source. Generated speech went through the local mirror’s real voice connection. The browser measured nonzero audio from Codex and the 3D HUD reached Speaking. The release test also checked waveform energy, microphone track mute and unmute, the playback toggle and hangup while video stayed live. The ordinary test covers cancellation, microphone denial and a late permission grant after leaving 3D. The standalone simulator suite, Rust tests and Clippy passed.

These checks used no physical microphone or speakers, no private desktop images and no headset. They check received audio, not reply accuracy. Device selection, acoustic echo, barge-in and comfort still need a human trial.

### Jarvis desktop access and delivery

A disposable workspace verified native command execution, creation of a new project directory, and a read through the connected GitHub app. Public web research and a gallery preview were checked in separate tests. An active Codex test turn accepted a native steer. A separate isolated CLI profile accepted a queue submission with image, audio and file inputs. The registered MP4 and ZIP snapshots matched the originals byte for byte. A simulated History view exercised both delivery modes and file selection without sending to a personal chat. These tests do not establish cross-client steering, remote file transfer or permission to write to every repository.

### Phase 6 Mac control

On the Bazzite host, Chromium connected through the private IPv4 interface with a verified per-run certificate. An isolated GNOME portal fixture supplied synthetic PipeWire video and captured input calls. Tests covered a denied grant, view-only startup, scaled absolute coordinates, drag, right click, scrolling, keyboard input, Escape, blur, stalled input, screen lock and disconnect. An extended run verified 315 seconds of continuous playback and delivered a key after the former five-minute cutoff. The launcher test checked address selection, extracted the Mac helper, matched the host certificate and loaded the pairing page with the derived public key pin.

Both Linux launcher entries were registered. The owner confirmed Mac playback and keyboard control before the fullscreen update. Isolated Chromium tests for the update use real fullscreen and pointer lock with synthetic mouse deltas, a simulated viewer wake lock and a private GNOME session manager. They check that the toolbar and local cursor disappear, overlapping button events retain order, an Option swipe switches workspaces once and hiding the viewer releases idle prevention. Physical Mac keyboard capture, gameplay and power behaviour still need device verification.

### Shared orb integration

The standalone source, desktop copy and 3D workspace use the same JavaScript adapter and WebAssembly bytes. The desktop checks verified nonempty orb pixels in the HUD and compact view with Blood and with the orb module blocked. The simulator checked the response to quiet and loud meter values at the same animation time on both paths.

The isolated Screen Viewer test originally reached the pairing prompt before requesting the WebAssembly file. After moving the request into 3D startup, the test observed both orb assets before pairing, a Blood frame during the mirror test and a Canvas frame with WebAssembly disabled in the lock test. The flat viewer requested neither asset. These checks used synthetic media and did not open an online voice call.

### Phase 8 room

The laptop tests exercise a three-display room, curved edge lights, mouse pinch, the sample photo and its transforms, collapse and unfold, desk reach and the simulated agent constellation. The static page was checked with the workspace module enabled and blocked. The desktop smoke test used an image event with bundled pixels and a local WebRTC peer to check return audio, mute, silence and hang-up. The isolated bridge fixtures decoded synthetic 1080p H.264 in flat and 3D modes and verified the workspace request before pairing, fallback, lock and disconnect. No personal desktop capture, online image generation, live Codex audio or physical headset was used for this pass.

## Missing and unverified

No separate earlier development-plan or technical-specification files were located beyond the available briefs and prototype documentation. The current [plan](DEVELOPMENT_PLAN.md) and [architecture](ARCHITECTURE.md) consolidate those requirements. Private conversation material is excluded. No supplied reference image is missing.

The Unity project, APK, native network protocol, wake-word model and headset performance report remain outstanding. No real desktop control, headset tracking, room scan or physical microphone capture has been tested. A real GNOME picker grant, window resizing, concurrent encodes and Quest comfort remain unverified. No new film covering Jarvis or Unfold is represented as part of the original export.

## Expanded walkthrough and browser reference

The 6:50 release was rendered at 2560 × 1440, 60 fps. The encoder reported 24,600 output frames and zero order errors. FFmpeg decoded the complete H.264 stream and 48 kHz stereo AAC without errors. Browser playback advanced and sought successfully at 1, 274, 302, 348, 356 and 405 seconds. Verified all 55 PNG headers and dimensions.

The first contact sheet showed station structure over the planet, a HUD label near the edge, and wrist controls behind the hand. The next pass changed framing, orbital exposure and HUD compaction. A further wrist compositing change brought the control face above the arm. Reviewed final wrist and transparent model previews and sampled playback. These are sampled checks, without frame-by-frame sign-off.

The macOS desktop run passed the model, timeline, gesture, HUD, action and tool suites. One 1600 × 1020 headless Chromium-family run with four simulated displays and Orbit measured 16.7 ms median and 21.1 ms p95 across 70 frame intervals after warmup. The browser estimated about 44 MB of JavaScript heap, excluding GPU allocations. A local 6,942-index GLB parsed in about 7.1 ms in that run. These short observations are sensitive to load. No native performance is inferred.

Verified simple OBJ and STL geometry, a bundled GLB, rejected missing resources, invalid type, empty content, oversize file and declared oversize accessor. Checked true alpha at the corners of the isolated model render. Further work includes valid embedded glTF coverage, complex materials, large files, prolonged stroke growth, multi-source latency and audio visualisation profiling. The footage uses scripted examples. No user clipboard, microphone, real assistant sessions or private desktop recordings were used.
