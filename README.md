# Spatial

A mixed-reality workspace for Meta Quest 3 and a wireless Bazzite GNOME desktop. Spatial is the internal project name. The workspace stays unbranded.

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
