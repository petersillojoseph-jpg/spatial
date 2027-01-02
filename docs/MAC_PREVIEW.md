# Try the glasses workspace on a Mac

[Download the preview and benchmark chart](../downloads/Spatial-Mac.zip?raw=1), unzip it and open **Spatial-Mac.html** in a recent WebGL 2 browser. It works offline without an installation, account, Bazzite PC or glasses. Brave on Apple silicon is the tested configuration.

From the repository root, **Node 22+** can build that file with `npm run build:mac`. Open `build/Spatial-Mac.html`. Alternatively, use `python3 scripts/serve.py` and visit [the glasses view](http://127.0.0.1:4173/glasses/). The server binds to the local machine. Opening the source index directly from disk may block its module requests.

## A minute at the desk

1. Click the editor and type a line. Select some text, then click **Jarvis** in the rail. The whole workspace eases to the left over 300 ms. Typing and clicking still work in the smaller editor. Choose **Roomy** to enlarge the orb.
2. Follow the silent cycle or choose Listening, Thinking, Speaking or Muted. Watch how the blue edge responds to the wave while your text stays put. Click **Jarvis** again to restore the full editor.
3. Drag the room to the right to reveal the left monitor. Open the Alpine story. Look right for the editor and right again for the music player. Try the seek control, then return to your edit. The player is a silent timeline.
4. Open **Workspace**. Focus locks the current monitor, Cinema curves the window more and hides the dots, and Code restores three positions. Compare the warm and cool edge colours with **Adaptive light** on and off.
5. Switch to display view for a closer look. The room disappears, and the largest 16:9 area available in the browser becomes the glasses viewport. Use the small **•••** control or H to show the toolbar.

| Shortcut | Action |
| --- | --- |
| ← / → | Look at the next monitor |
| C | Centre on the editor, except in Focus |
| J | Summon or dismiss Jarvis |
| A | Switch between Compact and Roomy |
| V | Toggle room and display views |
| H | Hide or restore the controls |
| W | Workspace settings |
| ? | Preview guide and reduced motion |
| Esc | Leave a form field, close a dialog or dismiss Jarvis |

The editor, slider and dropdown keep their own key bindings. Press Esc to leave the field before using shortcuts. Physical input goes to the app you click. Editing is local to this page and reloading discards changes. The sample code never executes. The preview starts with the Mac’s reduced-motion preference and allows a local override.

## What the view represents

The idealized 50° diagonal field spans about 44.24° horizontally at 16:9. Two degrees separate the monitors. Arrow buttons and drag gestures simulate head turns. During a turn you can see portions of neighbouring monitors. At each stop just one fills the viewing area. On a 1920 × 1080 canvas, Compact keeps 1728 × 972 with 192 pixels to the right, and Roomy keeps 1536 × 864 with 384 pixels. On other displays the proportions stay the same. Browser zoom, viewing distance, real lenses, glare, physical dimming, tracking jitter and display modes affect perception. This preview cannot predict those.

[Blood](../shared/orb/src/orb.blood) draws the transparent waveform, points and rings in real time. The shared Blood HUD draws the plate and switch. Rust supplies synthetic energy. Lighting follows the monitor preset, time of day and assistant activity. The room, lake and album cover are generated stills. All controls, editable text and animated graphics are separate live layers.

The preview uses no camera, microphone, wake detector, voice API, screen capture, account or remote commands. It does not create macOS monitors. If WebGL 2 fails, the desk reports the error and keeps the samples usable. The [desktop assistant](../desktop/README.md) remains a separate application.

## Development and measurement

- [Plan](DEVELOPMENT_PLAN.md) · [Benchmarks and method](ORB_BENCHMARK.md) · [Preview source](../prototype/threejs/glasses/) · [Batcher build](../shared/orb/README.md)
- Rebuild the checked-in layout module with a Rust toolchain that includes `wasm32-unknown-unknown` using `bash shared/glasses/build.sh`. To run native unit tests, use `mkdir -p build && rustc --test shared/glasses/layout.rs -o build/layout-test && build/layout-test`.
- To refresh the download, run `python3 scripts/package-mac.py`. It rebuilds the desk and checks the [offline chart](benchmarks/Spatial-Mac-Benchmarks.html) against both published M3 datasets before packaging.
- The preview shares the simulator's compiled workspace and orb modules. After source changes rebuild the standalone file and run `node tests/glasses.cjs` with the local server running and Playwright installed.
