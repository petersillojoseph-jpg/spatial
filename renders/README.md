# Jarvis in the 3D workspace

[Highlights · 46.5 seconds](Jarvis-Highlights.mp4) · [Full showcase · 2 minutes 2 seconds](Jarvis-Showcase.mp4)

Both videos use 1080p H.264 at 30 fps, stereo AAC and optional English captions. Download the MP4 if the browser preview is unavailable. The full version includes chapters.

The caller and desktop are simulated. Jarvis’s replies were recorded through the local mirror’s Codex voice integration. The caller describes the animation and edits the code. Jarvis receives audio only. Extra displays, hand interactions and immersive scenes demonstrate simulator tools. No headset footage or personal desktop content appears.

# Walkthrough v2

[Expanded release](https://github.com/petersillojoseph-jpg/spatial/releases/tag/walkthrough-v2) · [Download MP4](https://github.com/petersillojoseph-jpg/spatial/releases/download/walkthrough-v2/workspace.mp4) · [New stills](../screenshots/expansion/) · [Rebuild](../docs/TESTING.md#expanded-release)

6 min 50 s · 2560 × 1440 · 60 fps · 24,600 frames · H.264 with stereo AAC. File size 721,303,899 bytes. SHA-256 is `d4a90ae5eb0917a2913a1bfe7409b6285d335008982b3fd9e561bac0a671b951`.

| Time | Chapter |
| --- | --- |
| 00:00 | Startup and simulated connection |
| 00:07 | Unfold, display creation and manipulation |
| 00:40 | Tiling and desk input |
| 01:34 | Dock, Quick Actions and workspace presets |
| 02:43 | Gestures, notifications and immersion |
| 03:52 | Inertial motion, commands, clipboard, lens and wrist |
| 04:29 | Model extraction and exploded view |
| 04:46 | Drawing a diagram |
| 04:56 | Silent assistant states, repositioning and a local command |
| 05:09 | Gesture and keyboard practice |
| 05:24 | Positional audio and smart lighting |
| 05:36 | Weather, underwater, orbit and Zen |
| 06:05 | History and capture preview |
| 06:16 | Room memory and restoration |
| 06:42 | Fold |

This is a rendered interaction study. The assistant sequence is a visual simulation. No voice session or wake detector is integrated. Verify a local download with `EXPANDED=1 python3 scripts/verify.py renders/workspace.mp4`.

# Walkthrough v1

[Download the original MP4](https://github.com/petersillojoseph-jpg/spatial/releases/download/walkthrough-v1/spatial-demo.mp4) · [Chapters](../prototype/threejs/README.md#film-guide)

The 260-second walkthrough predates the assistant and Unfold studies. It documents the first twelve features, including the original save and restore sequence. The release asset preserves the verified 2560 × 1440, 60 fps H.264 and AAC file. It is excluded from Git history.

Expected size is 775,649,275 bytes. The SHA-256 digest is `a9dcd8ceb983858048597d1417b6fa119768e1a9f4c77098ae19965942b26360`.

Download into this directory with the filename `spatial-demo.mp4` before running `python3 scripts/verify.py` from the repository root. See [the capture procedure](../prototype/threejs/README.md#rebuild-the-media) for a fresh offline render.
