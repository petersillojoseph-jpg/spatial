# Spatial

A mixed-reality workspace for Meta Quest 3 and a wireless Bazzite GNOME desktop. Spatial is the internal project name. The workspace stays unbranded.

**Run today** · [Interactive Three.js prototype](prototype/threejs/README.md) · [4 min 20 s film, 1440p60](https://github.com/petersillojoseph-jpg/spatial/releases/tag/walkthrough-v1) · [32 stills](screenshots/)
**Build next** · [Development plan](docs/DEVELOPMENT_PLAN.md) · [Architecture](docs/ARCHITECTURE.md) · [Roadmap and issues](docs/ROADMAP.md)

The desktop browser renders the room, hands, surfaces and motion locally. It simulates the remote apps, room recognition, tracking and voice session. The standalone Unity client and Rust bridge are planned. There is no APK, microphone capture, real desktop connection or API charge.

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
- **Jarvis** plays a local AI-generated voice sample. Drag the orb to free space, pin it or interrupt playback. The state menu lets you inspect every transition.
- **Collapse** folds away the current arrangement. **Unfold** restores it. Select **Sweep** to [drive it by hand motion](docs/GESTURES.md) using the simulated palms.
- **Play** runs the original walkthrough. Its [chapters](prototype/threejs/README.md#film-guide) cover the first twelve feature groups. The voice and reveal studies are interactive extensions.

## Gallery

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
