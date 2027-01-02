# Spatial

Work across independent monitors with a physical keyboard and mouse. Turn your head to bring one screen into view. Keep the monitor full size and let Jarvis float over it, or make space beside your work.

**[Download Wired Workspace for Bazzite · Linux x86-64](https://github.com/petersillojoseph-jpg/spatial/releases/download/wired-v0.3.0/Wired-Workspace-linux-x64.tar.gz)** · [SHA-256](scripts/wired-v0.3.0.sha256) · [GNOME](glasses/README.md) · [KDE Plasma 6](glasses/KDE.md) · [First launch, screenshots and tests](docs/FIRST_LAUNCH.md)

**Wired Workspace 0.3 · hardware trial.** The portable download includes the launcher, standalone Jarvis, an offline preview and a first-launch installer for Breezy Desktop. No Node setup is needed. A live Bazzite desktop and physical XREAL xbx a01+ glasses still need testing.

1. In Bazzite **Desktop Mode** on Wayland, extract the whole folder into your Linux home directory. Double-click **Wired Workspace → Workspace**.
2. On a clean, supported desktop, select **Install & start**. Workspace verifies the downloads, prepares GNOME or builds the Plasma effect in a temporary Distrobox, then asks for driver authorization in the system terminal. Keep the terminal open. Save your work and sign out and back in once when prompted. Existing installations skip this step.
3. Workspace reopens to start XR and open Breezy. Check your access and calibration there. Connect video and USB data, turn off built-in anchoring and extend the desktop in normal 1920 × 1080 2D mode. Choose two or three **Monitors**, including the glasses. If needed, use **Start workspace**. Keep Workspace open for reconnects on KDE.
4. Choose **Jarvis → Overlay** and **Open Jarvis**. The click-through orb uses the original Blood renderer. GNOME also offers **Side**. On KDE the optional XWayland window follows the pointer's display and its final placement depends on KWin and Breezy.
5. For another launch, use **Setup & shortcuts** to add Workspace to Applications. Keep the extracted folder in place. **Try preview** opens a silent sample desk without glasses.

![Full-width editor and Jarvis overlay in the offline preview](screenshots/wired/editor-roomy.png)

## Build with standalone Jarvis

Open **Jarvis → Build** or press **Ctrl+B** in the regular window. Choose a project and file, then select lines by dragging or by pointing and pinching with **Hands** enabled. Release, point briefly and hold an open palm to start voice. Ask for a change, then open **Changes** to review the file. A fist ends voice. Keyboard and mouse work throughout.

**Up to three cameras** can cover your desk in standalone Jarvis. Choose **Settings → Motion → Camera gestures** and set mirroring per camera. One view controls the pointer at a time. After losing tracking, point briefly to resume. [Camera setup](desktop/README.md#hand-tracking-with-multiple-cameras) · [Handoff screenshots and measurements](docs/FIRST_LAUNCH.md#hand-tracking)

Tasks and voice use your existing signed-in Codex CLI. Its configured tools can modify files and run commands. Selecting lines supplies a target without submitting a task. Build stays in the standalone app. The glasses overlay and silent preview never run this workflow.

[Interaction mockup](screenshots/standalone/build-concept.png) · [Plan](docs/build/PLAN.md) · [Hands and voice guide](desktop/README.md#build-with-jarvis) · [Safety and permissions](docs/SECURITY.md)

![Actual standalone Build window with simulated hand and voice input](screenshots/standalone/voice.png)

## Mac download


**[Download the Mac preview and interactive benchmarks](downloads/Spatial-Mac.zip?raw=1)** · [Controls](docs/MAC_PREVIEW.md) · [Benchmarks](#mac-benchmarks) · [Development plan](#wired-glasses-plan)

Unzip the download and open `Spatial-Mac.html` in a WebGL 2 browser. Open `Spatial-Mac-Benchmarks.html` to switch between before and after captures and measurements. Both run offline without an account or installation.

![The curved editor with the original Blood waveform speaking in the right margin](screenshots/monitor-update/editor-after.png)

[Watch the 27-second workspace recording](renders/Workspace-in-motion.mp4) · [Compare the fixes](docs/MONITOR_UPDATE.md) · [Download the Bazzite adapter and desktop sources](downloads/Spatial-Bazzite.zip?raw=1)

## Monitor update

The glow now follows both curved edges. Previously a rectangular shadow left a straight dark strip above the editor. Compare the [original edge](screenshots/monitor-update/rim35-before.png) with the [corrected edge](screenshots/monitor-update/rim35-after.png). Diagnostics leave the file close button accessible, and compact playback controls leave all three monitor buttons clickable.

Keyboard turns carry momentum through rapid redirects and stop sooner. The Mac preview prepares the existing Blood renderer during idle time. All eight fixed-state HUD captures matched the previous build exactly.

On GNOME, the margin follows the compositor clock and frame notifications replace frequent polling. The companion drops a stale ready state when a display disappears, retries a missing display automatically and clears stale overlay frames after a clock rollback. [Simulated Shell results](glasses/README.md#simulated-shell-benchmarks) cover these changes. Physical XREAL testing is still pending.

## Try the Mac preview

Use **← / →** or drag the room to look around. Press **J** to summon Jarvis, **A** to compare Compact and Roomy, **W** for workspace settings and the Side or Overlay switch and **V** for the simulated glasses view. Press **Esc** to leave the editor before using shortcuts.

The preview simulates a 50° diagonal field of view with local sample apps. Blood draws the orb live. A silent timeline drives listening, thinking and speaking. The preview never opens a microphone, camera, desktop capture or voice session.

To build from source with Node 22+, run `npm run build:mac` and open `build/Spatial-Mac.html`. With Python 3 you can also run `npm start` and open [the local desk](http://127.0.0.1:4173/glasses/).

### Wrap the picture around your view

From a fresh Coding profile press **←** to see the Alpine photograph. Press **W**, slide **Curvature** from 0 to 100%, then press **Esc**. The photograph, controls and text follow the same cylindrical surface. The editor still accepts clicks and text selections at the curved positions. Each profile saves its setting.

## Profiles and calibration

Choose **1** for Coding, **2** for Study or **3** for Entertainment. Each profile remembers its last monitor, layout, distance, spacing, curvature, text size and light settings on this device. In **Workspace**, choose **Content** to match the glow to the active sample, **Preset** for a steadier colour, or switch adaptive light off. Offscreen monitors pause their visual updates. The silent music clock catches up on return.

![Study profile with a flat reading monitor, the live colour samples and calibration controls](screenshots/mac-workspace.png)

## Mac benchmarks

**Wired Workspace 0.3.0 · hand controls.** With three synthetic camera feeds on an Apple M3, sending detection to background workers reduced the 95th-percentile UI frame gap from **40.3 ms to 16.8 ms**. The same local model ran in both cases. This measures UI responsiveness during idle scanning. [Results, tradeoffs and raw data](docs/FIRST_LAUNCH.md#hand-tracking).

**Wired Workspace 0.2.1 trial.** A 1,800-line comparison with 20 replacements took **0.43 ms median** using bounded Myers in Rust/WebAssembly, against 37.60 ms for a reference JavaScript LCS matrix. The reference is a benchmark for the new feature. Algorithm and implementation both differ. In the Mac preview, 20 simulated turns settled in 264.1 ms median. First Side summon took 328 ms versus 320.6 ms in the preceding build. [Reproduction steps and results](docs/WIRED_TRIAL.md#measurements).

### Earlier optimization passes

Press **D** for frame timing, typing response and simulated turn timing. For optional system-wide GPU utilization on macOS, run `npm run start:gpu`, open [the local GPU preview](http://127.0.0.1:4193/glasses/?gpu) and press **D**. The offline preview measures timing without reading device counters.

| Apple M3 · median | Before | After |
| --- | ---: | ---: |
| Arrow key to settled monitor | 381.5 ms | **263.75 ms** |
| Arrow key to first monitor movement | 14.9 ms | 13.25 ms |
| Editor input to next animation callback | 7.35 ms | 8.00 ms |
| First requested Jarvis draw, main thread | 20.5 ms | **8.9 ms** |
| First summon to settled workspace | 326.1 ms | 319.7 ms |

Turns settled **30.9% sooner** across 20 turns per build. The 260 ms animation accounts for most of the gain. The first requested draw used **56.6% less main-thread time** across six fresh pages per build because setup now runs earlier. The 300 ms Jarvis reveal stays unchanged. First visible movement on summon went from 43.85 to 45.70 ms. Median typing time increased by 0.65 ms, while its 95th percentile improved by 0.4 ms. The default idle desk stopped recalculating styles between changes.

[Method, screenshots and slower samples](docs/MONITOR_UPDATE.md) · [Raw comparison](docs/benchmarks/monitor-update-m3.json) · [Earlier measurements](docs/DESK_PERFORMANCE.md)

### Renderer comparison

The shipped Blood waveform remains unchanged. A [separate GPU geometry experiment](docs/WAVE_GPU.md) reduced compact orb submission time from 2.695 to 1.240 ms. The test shader changed 108 pixel positions across seven samples, so it stays outside the preview and desktop app.



In the original adapter comparison, **Jarvis used 21.2% less main-thread time in the running workspace**, saving 1.30 ms per frame. The table compares the original Blood adapter with the optimized version on an Apple M3 Mac in headless Brave using WebGL 2 and Metal. Each result covers 720 observations per version.

| Work timed | Median before | Median after | Time saved | 95th percentile before → after |
| --- | ---: | ---: | ---: | ---: |
| Jarvis draw in the 1920 × 1080 workspace | 6.138 ms | 4.835 ms | 21.2% | 6.325 → 5.280 ms |
| Compact orb alone, 960 × 660 | 4.650 ms | 2.730 ms | 41.3% | 4.830 → 2.840 ms |
| Desktop orb alone, 800 × 458 | 4.600 ms | 2.670 ms | 42.0% | 4.860 → 2.800 ms |

A C buffer now receives Blood geometry directly in WebAssembly. JavaScript callbacks fell from 129,374 to 8 on the reference frame. WebGL multi-draw reduced draw submissions from 218 to 27. **All 12 sampled image pairs matched pixel for pixel.**

The workspace test times Jarvis drawing and any canvas copy while the room runs. Browser animation callbacks remained about 16.67 ms apart in both versions. Display refresh, motion-to-photon latency and performance on glasses still need hardware measurements.

[Method and reproduction steps](docs/ORB_BENCHMARK.md) · [Workspace data](docs/benchmarks/preview-m3.json) · [Orb data](docs/benchmarks/orb-m3.json)

## Wired glasses plan

1. **Mac preview — built.** Use independently calibrated Coding, Study and Entertainment profiles with local content lighting and offscreen throttling. Side reserves 10% or 20% of the view while active. Overlay keeps the full width. Dismissing it restores the full editor and preserves the selection and scroll position.
2. **Rendering — measured on Mac.** Blood draws the waveform, Rust handles projection and motion inputs, and C batches vertices for WebGL. Frame diagnostics and an isolated GPU experiment are available. The compact orb still exceeds the 1 ms submission target.
3. **[Bazzite GNOME companion](glasses/README.md) · ready for hardware trials.** The extension checks for fresh XREAL tracking, turns on Breezy's horizontal textured curve and fills missing virtual desktops up to a target of three. Stock Breezy owns head tracking and recentering. Use the host's keyboard and mouse.
4. **Live Jarvis · desktop side tested.** The optional Linux feed shares the existing Blood orb and a fixed status code with a click-through layer. Jarvis keeps its usual Codex CLI session. Verify the actual GNOME projection, pointer alignment, calibration, lock and disconnect on hardware before daily use.
5. **[Plasma 6 adapter](glasses/KDE.md) · hardware trial pending.** Confirm Breezy’s KWin display count and the desktop overlay after unplugging, locking and switching monitors. Existing displays stay under Breezy's control.
6. **[First launch](docs/FIRST_LAUNCH.md) · installer built.** Check GNOME and Plasma on clean Bazzite hosts, including driver authorization, sign-in, activation and reuse after reconnecting.
7. **[Standalone Build](docs/build/PLAN.md) · simulated inputs tested.** Verify multi-camera handoff on real webcams and a live session in a disposable project before using it with daily work.

For development, unzip the [Bazzite source package](downloads/Spatial-Bazzite.zip?raw=1) and follow the [GNOME Wayland setup guide](glasses/README.md). To rebuild from a checkout, run `python3 scripts/package-bazzite.py`. The archive includes the companion and desktop sources. Use the portable release for guided installation. The source edition uses your existing Breezy installation.

[Full development plan and acceptance checks](docs/DEVELOPMENT_PLAN.md) · [Architecture](docs/ARCHITECTURE.md) · [Tests](docs/TESTING.md)

## Desktop tools and Quest prototype

**Jarvis showcase** · [Watch the highlights (47 seconds)](renders/Jarvis-Highlights.mp4) · [Full walkthrough (2 minutes 2 seconds)](renders/Jarvis-Showcase.mp4)

The videos use a simulated desktop and caller with recorded Codex voice replies. Both include English captions. The [standalone Jarvis app](desktop/README.md) runs in its own Electron window. On Linux, open **JARVIS → 3D room → Control desktop** for up to four temporary GNOME displays with mouse and keyboard access. Drag an app’s title bar out of a screen to float it separately. Choose **View only** to mirror an existing window or monitor. Select **Worlds** to move the live view into a scene. The [standalone viewer and Mac connection](bazzite-bridge/README.md) are also available.

**[Phase 9 · Worlds](shared/worlds/README.md)** · Choose **3D room → Worlds** for five Bloodshot and Retina scenes, weather, time of day, Zen and spatial sound. Try “Take me to space” in desktop JARVIS.

**[Phase 8 · 3D room](shared/workspace/README.md)** · Open JARVIS → **3D room** → **Room controls** → **Try sample image**. The browser preview and local Screen Viewer also support the Blood workspace without a headset.

**Screen Viewer for Mac** · [Install and pair](bazzite-bridge/README.md#phase-6--control-your-pc-from-a-mac) to view and control one live PC monitor over a trusted LAN. Live sessions stay connected until stopped.

**Run today** · [Interactive Three.js prototype](prototype/threejs/README.md) · [6 min 50 s film, 1440p60](https://github.com/petersillojoseph-jpg/spatial/releases/tag/walkthrough-v2) · [55 full-resolution stills](screenshots/)
**Build next** · [Development plan](docs/DEVELOPMENT_PLAN.md) · [Architecture](docs/ARCHITECTURE.md) · [Roadmap and issues](docs/ROADMAP.md)

The desktop browser renders the room, hands, surfaces and motion locally. It simulates the remote apps, room recognition, tracking and assistant states. The separate [Rust host bridge](bazzite-bridge/README.md) can capture one selected screen or window, hardware-encode H.264 and stream it over WebRTC to a paired browser. Open **Screen Viewer** or run `screen-bridge mirror` to select a monitor or window. Use `screen-bridge preview` for synthetic video. The local viewer opens the 3D simulator with the paired video on its first monitor. Select **Jarvis** and **Start voice** for an optional [Codex conversation](docs/JARVIS.md) in the local mirror. The standalone static demo still uses sample content. The Unity client and physical Quest tests are planned.

## Run locally

Use Node.js 22 or later with npm, Python 3 and a WebGL 2 browser. The same commands apply on macOS and inside a Bazzite development container.

```sh
git clone https://github.com/petersillojoseph-jpg/spatial.git
cd spatial
npm ci
npm run build
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173/). The default server serves source. Use `SERVE_DIST=1 npm start` instead to preview the static build. For a quick preview with just Python, use `python3 scripts/serve.py` from the repository root. [Platform setup, tests and rendering](docs/TESTING.md)

- **Explore** starts in a three-display workspace. Drag a screen, Shift-drag to resize, Alt/Option-drag to rotate and scroll to change depth. Press K for the desk or Q for Quick Actions.
- **Commands** opens with Ctrl/⌘ K. Search for a tool, then use the arrows and Enter. **Tools** exposes model import, the lens, drawing, clipboard, history, wrist controls, audio, environments, practice and capture. [Interaction guide](docs/SPATIAL_TOOLS.md) · [Key bindings](docs/KEYBINDS.md)
- **Jarvis** runs a silent visual study. Drag the orb, pin it or change states. **Assistant actions** demonstrates local validated commands. The static demo has no microphone integration or wake word.
- **Collapse** folds away the current arrangement. **Unfold** restores it. Select **Sweep** to [drive it by hand motion](docs/GESTURES.md) using the simulated palms.
- **Play** runs the expanded walkthrough. Jump directly to a chapter in the player. [Expanded film guide](renders/README.md) · [Original 4 min 20 s release](https://github.com/petersillojoseph-jpg/spatial/releases/tag/walkthrough-v1)

## Gallery

### New studies

| Optical assembly | Component inspection |
| --- | --- |
| ![A prime lens in the room](screenshots/expansion/viewer.png) | ![Exploded construction](screenshots/expansion/explode.png) |
| **Below the surface** | **Orbit** |
| ![School of fish and filtered light](screenshots/expansion/underwater.png) | ![Earth from an observation ring](screenshots/expansion/orbit.png) |
| **Gesture practice** | **Wrist controls** |
| ![Ghost hands and practice feedback](screenshots/expansion/lesson.png) | ![Wrist surface](screenshots/expansion/wrist.png) |

[All 23 new stills](screenshots/expansion/) · [Implementation status](docs/FEASIBILITY.md) · [11 milestones](https://github.com/petersillojoseph-jpg/spatial/milestones)

### Approved Jarvis direction

![Reference with a translucent blue-white orb and a horizontal waveform beside three screens](mockups/jarvis/approved-hud.png)

### Live prototype

| Workspace | Virtual desk |
| --- | --- |
| ![Development preset](screenshots/19-development.png) | ![Desk typing](screenshots/10-typing.png) |
| **Quick Actions** | **Unfold in progress** |
| ![Quick Actions panel](screenshots/15-quick-actions.png) | ![Two palms reveal three surfaces](mockups/workspace/unfold.png) |
| **Listening simulation** | **Speaking with a manually placed orb** |
| ![Listening study](mockups/jarvis/prototype-listening.png) | ![Audio-driven speaking study](mockups/jarvis/prototype-speaking.png) |

[Mockup inventory and earlier iterations](mockups/README.md) · [Original visual design](prototype/threejs/DESIGN.md) · [Design system](docs/DESIGN_SYSTEM.md) · [Motion](docs/ANIMATIONS.md) · [Jarvis](docs/JARVIS.md)

## Engineering

| Area | Start here |
| --- | --- |
| Standalone client | [Quest deployment](quest/README.md) · [Hardware and open questions](docs/FEASIBILITY.md) |
| Companion | [Bazzite integration](bazzite-bridge/README.md) · [Shared protocol](shared/README.md) · [Security and privacy](docs/SECURITY.md) |
| Evidence | [Verification and gaps](docs/VERIFICATION.md) · [Movie checksum](renders/README.md) · [Prototype limitations](prototype/threejs/LIMITATIONS.md) |
| Contributors | [Working rules](AGENTS.md) · [Development brief](prompts/CODEX.md) |

No project licence has been selected. The [included third-party materials](prototype/threejs/LIMITATIONS.md#assets-and-provenance) retain their respective terms.
