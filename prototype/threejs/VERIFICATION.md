# Verification

## Film

The final MP4 contains 15,600 ordered H.264 High Profile frames at 2560 × 1440, 60/1 fps. The video and 48 kHz stereo AAC tracks both run for 260 seconds. File size is 775,649,275 bytes.

- Checked the encoder count every 300 frames. No out-of-order timestamps or GPU copy errors were logged in the final export.
- Decoded both complete streams with FFmpeg using error-stop mode. The decoder exited successfully.
- Played the MP4 in a separate Brave session. Its video element reported 260 seconds, 2560 × 1440 and 135 frames after approximately 2.2 seconds.
- Inspected decoded samples at 9, 51, 64.5, 106, 157, 188, 210 and 259 seconds. This sampling supplements the earlier rendering reviews. It does not constitute inspection of every frame.
- Validated the PNG headers and dimensions of all 32 stills.

## Prototype

The automated browser run covered dragging, curving, minimising and restoring a display, grid tiling, preset selection, key input, left-hand layout, launching apps, editing and anchoring Quick Actions, gesture assignment and testing, Focus, clearing history, immersion and passthrough, saving and recalling the desk, chapter selection, pause and reset. All assertions passed.

The timeline test stepped through the full score at three-frame intervals, verified finite poses, identified all eight app views, four presets, five layouts and four room states, checked the typed text and gesture assignment, compared saved values with the restored desk and tested backwards seeking. These are desktop simulations. No hardware latency, physical hand accuracy or headset frame rate was measured.

See [limitations](LIMITATIONS.md) for remaining visual and functional approximations.
