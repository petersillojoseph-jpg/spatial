# Try the glasses workspace on a Mac

[Download the preview and benchmark chart](../downloads/Spatial-Mac.zip?raw=1), unzip it and open **Spatial-Mac.html** in a recent WebGL 2 browser. It works offline without an installation, account, Bazzite PC or glasses. Brave on Apple silicon is the tested configuration.

From the repository root, **Node 22+** can build that file with `npm run build:mac`. Open `build/Spatial-Mac.html`. Alternatively, use `python3 scripts/serve.py` and visit [the glasses view](http://127.0.0.1:4173/glasses/). The server binds to the local machine. Opening the source index directly from disk may block its module requests.

## A minute at the desk

Try reversing a turn halfway with the opposite arrow. A single full turn lasts 260 ms. With reduced motion enabled, the view changes immediately. After startup the preview can prepare one detached Blood frame during idle time. Jarvis remains hidden until you summon it. The [before and after report](MONITOR_UPDATE.md) shows the timing and edge changes.

1. Click the editor and type a line. Select some text, then click **Jarvis** in the rail. The whole workspace eases to the left over 300 ms. Typing and clicking still work in the smaller editor. Choose **Roomy** to enlarge the orb.
2. Follow the silent cycle or choose Listening, Thinking, Speaking or Muted. Watch how the blue edge responds to the wave while your text stays put. Click **Jarvis** again to restore the full editor.
3. Drag the room to the right to reveal the left monitor. Open the Alpine story. Look right for the editor and right again for the music player. Try the seek control, then return to your edit. The player is a silent timeline.
4. Open **Workspace**. Press **2** for the reading profile or **3** for entertainment. Adjust the sliders and watch the display, the overhead diagram and the colour samples. Press **1** to return to coding.
5. Switch to display view for a closer look. The room disappears, and the largest 16:9 area available in the browser becomes the glasses viewport. Use the small **•••** control or H to show the toolbar.

| Shortcut | Action |
| --- | --- |
| ← / → | Look at the next monitor |
| C | Centre on the editor, except in Focus |
| J | Summon or dismiss Jarvis |
| A | Switch between Compact and Roomy |
| V | Toggle room and display views |
| H | Hide or restore the controls |
| W | Workspace profiles, calibration and light |
| 1 / 2 / 3 | Coding, Study or Entertainment |
| D | Toggle live frame diagnostics |
| ? | Preview guide and reduced motion |
| Esc | Leave a form field, close a dialog or dismiss Jarvis |

The editor, slider and dropdown keep their own key bindings. Press Esc to leave the field before using shortcuts. Physical input goes to the app you click. Editing is local to this page and reloading discards changes. The sample code never executes. The preview starts with the Mac’s reduced-motion preference and allows a local override.

## Set up the desk

Each profile remembers its last monitor, layout, calibration, light source, intensity and light switch. **Coding** starts with the editor and three monitors. **Study** starts with the browser in Focus and 115% text. **Entertainment** opens the music player in Cinema. Changes apply immediately. **Reset profile** restores only the selected profile and offers an undo until your next change. Jarvis size and state stay independent of profiles.

The settings are stored in this browser under `desk.profiles.v1`. Private browsing, moving an offline file or clearing site data can affect retention. If storage is unavailable, settings stay in memory until the tab closes. Editor contents, colours and diagnostics are never written to these profiles.

- **Layout** chooses Standard, Focus or Cinema. Focus locks the current monitor. Cinema hides the position dots. Changing layout applies its starting curvature, which you can fine-tune.
- **Curvature** projects the entire live app onto a vertical cylinder. At 0% it stays flat. At 100% the curve is centred at the viewer and the image covers about 44.24° horizontally at the default distance. Try the Alpine photo with **W**, then switch back to the editor and select a line near either edge. The pointer maps back through the same projection.
- **Distance** places the monitor from 1.00× to 1.50× its starting distance. **Spacing** sets the clearance from the edge of the view to the adjacent monitor, from 1° to 12°. The diagram reports the resulting centre-to-centre turn. The sidebar temporarily resizes the preview so you can see the entire monitor.
- **Text size** varies from 85% to 130%. Long code lines can scroll horizontally.
- **Adaptive light** offers Content or Preset. Content matches the visible local artwork and syntax colours across three zones. Try scrolling the article or changing tracks. Preset uses a colour for each monitor with a time-of-day adjustment. The intensity slider controls the monitor glow. The lamp and your physical room stay unchanged.

![Study profile with adjustable spacing and colours sampled from the Alpine cover](../screenshots/mac-workspace.png)

## Measure responsiveness

Press **D** outside the editor or turn on **Frame diagnostics** in the guide. Type a few lines, press Esc and try an arrow turn. The overlay shows the 95th percentile of the most recent 120 frame intervals and editor input delays, plus the most recent turn’s first update and completion. The reset button clears all samples. Turning off diagnostics stops its measurement loop.

The offline file has no system GPU counter. To include it on macOS, run `npm run start:gpu`, visit [the optional local preview](http://127.0.0.1:4193/glasses/?gpu) and press D. A percentage covers the entire Mac, including other applications. A missing or ambiguous counter shows as unavailable. [Measurements and limitations](DESK_PERFORMANCE.md) · [Separate GPU waveform experiment](WAVE_GPU.md)

## What the view represents

The idealized 50° diagonal field spans about 44.24° horizontally at 16:9. The default clearance is two degrees. Arrow buttons and drag gestures simulate head turns. During a turn you can see portions of neighbouring monitors. Only one monitor is visible at a stop. At the default distance on a 1920 × 1080 canvas, Compact keeps 1728 × 972 with 192 pixels to the right, and Roomy keeps 1536 × 864 with 384 pixels. On other displays the proportions stay the same. Browser zoom, viewing distance, real lenses, glare, physical dimming, tracking jitter and display modes affect perception. This preview cannot predict those.

[Blood](../shared/orb/src/orb.blood) draws the transparent waveform, points and rings in real time. The shared Blood HUD draws the plate and switch. Rust supplies synthetic energy. The lighting sampler reads only the local sample layers, before overlays. The room, lake and album cover are generated stills. All controls, editable text and animated graphics are separate live layers.

The preview uses no camera, microphone, wake detector, voice API, screen capture, account or remote commands. It does not create macOS monitors. If WebGL 2 fails, the desk reports the error and keeps the samples usable. The [desktop assistant](../desktop/README.md) remains a separate application.

## Development and measurement

- [Plan](DEVELOPMENT_PLAN.md) · [Benchmarks and method](ORB_BENCHMARK.md) · [Preview source](../prototype/threejs/glasses/) · [Batcher build](../shared/orb/README.md)
- Rebuild the checked-in layout module with a Rust toolchain that includes `wasm32-unknown-unknown` using `bash shared/glasses/build.sh`. To run native unit tests, use `mkdir -p build && rustc --test shared/glasses/layout.rs -o build/layout-test && build/layout-test`.
- To refresh the download, run `python3 scripts/package-mac.py`. It rebuilds the desk and checks the [offline chart](benchmarks/Spatial-Mac-Benchmarks.html) against the published M3 datasets before packaging.
- The preview shares the simulator's compiled workspace and orb modules. After source changes rebuild the standalone file and run `node tests/glasses.cjs && node tests/desk-settings.cjs && node tests/curvature.cjs` with the local server running and Playwright installed.
