# Spatial

A seated, first-person prototype for exploring a wireless Linux desktop on a mixed-reality headset. The browser draws the room, hands and interface live. The exported film uses the same renderer.

[Open the local preview](http://127.0.0.1:4173/) · [Watch the film](https://github.com/petersillojoseph-jpg/spatial/releases/download/walkthrough-v1/spatial-demo.mp4) · [Browse stills](../../screenshots/) · [Design and motion](DESIGN.md) · [Scope and limitations](LIMITATIONS.md) · [Verification](VERIFICATION.md)

## Run locally

From the repository root, start the loopback-only server with Python 3.

```sh
python3 scripts/serve.py
```

Open <http://127.0.0.1:4173/> in a WebGL 2 browser. Stop the server with Control-C. For a different port, run `python3 scripts/serve.py 4180`. The preview uses local assets and ES modules. It needs no account, headset, network service, npm installation or camera permission. Opening index.html directly from the filesystem can block modules.

## Explore

The first view is an editable Development workspace. **Play** starts the film from the timeline position. Use the chapter menu for a specific feature. Scrubbing pauses playback. **Explore** takes control at the current frame and centres the camera. **Reset** rewinds the film. To explore the connection screen, pause after the computer appears and click Connect.

| Task | Input |
| --- | --- |
| Look around | Right-drag, or drag empty space. Double-click the room to recenter. Scroll over empty space to adjust field of view. |
| Manage a display | Click a screen. Drag to move. Shift-drag to resize, Option/Alt-drag to rotate. Scroll over a screen for distance. Use the inspector to add, curve, turn, snap, hide or close. The shelf restores hidden displays. |
| Arrange displays | Choose Tiling, then a diagram. Drag the spacing control. Workspaces offers the four presets. Keys 1–4 switch directly while the keyboard is hidden. |
| Use the desk | Click Desk or press K. The camera tilts down. Click keys or type on the host keyboard. Input goes to the terminal or Notes. While the desk is active, text input takes precedence over letter shortcuts. |
| Move an input surface | Shift-drag on the keyboard or pad. Use the two sliders for size and the hand button to swap sides. The Desk close-up camera helps with small targets. |
| Trackpad | Move by dragging. Use a secondary click or the lower-right corner for the context menu. In Browser, scroll on the pad and use Ctrl-scroll or a trackpad pinch for zoom. In Files, drag to shift the selected folder. |
| Launch apps | Select a destination display, then Open app. D opens the contextual dock. Its last button pins the current app. Leave the dock to let it hide. |
| Quick Actions | Press Q or click Quick Actions. Drag its title, resize with the slider, anchor with the anchor button, or change pages with the arrow. In edit mode select a key, then cycle its action in the bottom row or tap a second key to swap. Capture downloads a PNG. |
| Configure gestures | Press G or choose Gestures. Pick a hand, gesture and action, then adjust sensitivity and delay. Resolve duplicate assignments before saving. F1–F5 simulate the five gestures in their displayed order. On some keyboards, hold Fn as well. |
| Notifications | With the desk hidden, press N to deliver a sample. Expand it or swipe its body. Notifications opens history, clearing and Focus. |
| Immersion | Choose Environment. Select a scene and drag the immersion control. Passthrough returns to the room. |
| Room memory | Save the desk, leave and restore from the recognition prompt. The last saved desk and saved gesture settings persist in local browser storage on this origin. |
| Presentation | Hide controls for a clean view. H toggles them outside text entry. Escape always restores controls and dismisses panels. Space toggles playback outside text entry. |

## Film guide

The table below is the [original release](../../renders/README.md) timing. The expanded player inserts the new studies at 03:52 and resumes Room memory at 06:16.

| Time | Sequence |
| --- | --- |
| 00:00 | Find Bazzite and establish the wireless session |
| 00:14 | Add a display, grab, resize, rotate, adjust distance, curve, turn, snap, hide, restore and close |
| 00:40 | Master stack, triple, grid, ultrawide, vertical and spacing |
| 01:00 | Palm-down desk activation, typing, trackpad, resizing, movement and handedness |
| 01:34 | Palm-up dock, magnification, switching and pinning |
| 01:44 | Quick Actions, two pages, macro execution, editing, swapping, scaling and anchoring |
| 02:24 | Development, School, Design and Gaming |
| 02:43 | Gesture assignment, conflict, hand settings, test and save |
| 03:03 | New message, expansion, swipe, history, clearing and Focus |
| 03:21 | Alpine lake, penthouse, Japanese garden, partial immersion and passthrough |
| 03:54 | Save, leave, recognise and restore the desk |
| 04:15 | Clean workspace |

## Source map

- `src/model.js` holds the workspace state, layouts, intent handlers and snapshot schema.
- `src/view.js` maps state into world poses, springs, render passes and pointer hits.
- `src/desktop.js`, `src/panels.js` and `src/paint.js` paint desktop and control textures.
- `src/hands.js` controls the hand rigs. `animations/hands.js` resolves gestures and target paths.
- `animations/score.js` contains the film cues, fixed-step player and audio events.
- `environments/room.js` builds the room and penthouse. `shaders/` contains the compositing, water and glass shaders.
- `src/index.js` hosts interactive controls, playback and the separate export mode.
- Repository-level `scripts/` and `tests/` contain rendering, audio, verification and automation tools.

## Rebuild the media

The following optional developer steps require Node 24, Playwright, an accelerated Chromium-family browser with H.264 WebCodecs encoding, and FFmpeg with the setts bitstream filter. The tested host used Brave on Apple silicon. Use Playwright Chromium or set BROWSER to the path of a compatible executable. Keep the preview running on port 4173.

```sh
npm ci
npm test
# Optional, replaces the 32 tracked stills
node scripts/stills.cjs
mkdir -p build
node scripts/render.cjs build/film.h264
node scripts/mix.mjs build/foley.pcm
scripts/mux.sh build/film.h264 build/foley.pcm renders/spatial-demo.mp4
python3 scripts/verify.py
```

The encoder checks the frame count every five seconds. A full export uses 15,600 frames. The PCM mix contains 48 kHz signed 16-bit stereo. The MP4 is assembled without a second video encode. `scripts/icons.py` can rebuild the icon subset from the icons directory of lucide-static 0.468.0. The ready-to-use subset is included.

## Interactive extensions

Outside Desk Mode, press J or select Jarvis to try the [voice study](../../docs/JARVIS.md). The current visualiser uses an inaudible diagnostic signal. The microphone is always off. Select Collapse or Unfold to animate the current arrangement. Use Sweep to try the [two-hand simulator](../../docs/GESTURES.md). These controls are separate from the original timeline.
