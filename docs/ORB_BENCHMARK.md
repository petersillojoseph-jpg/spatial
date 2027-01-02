# Blood orb performance on the Mac

In the running [Mac preview](MAC_PREVIEW.md), Jarvis took **21.2% less time** on the main thread, saving 1.30 ms per animation frame. Tested in isolation, the same compact orb took **41.3% less time** to prepare and submit. All 12 matched WebGL images were identical. Animation callbacks remained at about 60 per second in every configuration.

Brave 154.1.96.59 (Chromium 154.0.8037.58), headless WebGL 2, ANGLE Metal on Apple M3, macOS 27.2.1, arm64. All times are milliseconds per orb frame. Lower is better.

[Download the interactive chart with the Mac preview](../downloads/Spatial-Mac.zip?raw=1). Open `Spatial-Mac-Benchmarks.html` to compare medians and 95th percentiles and inspect the six trials.

These original adapter measurements predate the calibration and lighting update. [New desk timings](DESK_PERFORMANCE.md) and the [experimental vertex shader](WAVE_GPU.md) use separate harnesses. The shader is excluded from both shipped clients.

## Jarvis inside the running workspace

| 1920 × 1080 room view, compact Speaking | Median | 95th percentile | Median animation interval |
| --- | ---: | ---: | ---: |
| Original Blood adapter and 2D copy | 6.138 | 6.325 | 16.665 |
| C buffer and 2D copy | 4.790 | 5.140 | 16.665 |
| C buffer and direct WebGL canvas, shipping preview | 4.835 | 5.280 | 16.665 |

The [preview test](../tests/mac-perf.cjs) runs the same editor, room and active lighting with each rendering path. The original uses the adapter from the baseline commit inside the new preview. The preview itself did not exist at that commit. Each path warmed up for 60 frames before 120 measurements, repeated six times with all six possible orders. Each row summarizes **720 observations**. No callback interval exceeded 1.5 times the pooled median. [Recorded trials and build hashes](benchmarks/preview-m3.json)

The timer covers the synchronous Jarvis draw call and any canvas copy while the rest of the room is running. The direct path mounts the WebGL canvas itself. Its median was 0.045 ms slower than the intermediate copy path. We kept it for the simpler display pipeline and could not establish a further speedup from removing the copy. Batching accounts for the measured improvement.

The other work of the frame, later GPU completion, browser composition, scanout and physical tracking latency are outside that timer. Callback cadence measures when the browser schedules the page. It does not establish a higher display refresh rate or demonstrate 120 Hz on glasses.

## Isolated Blood renderer

| Drawing surface | Original median | New median | Original p95 | New p95 | Median speedup |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop 800 × 458 | 4.600 | 2.670 | 4.860 | 2.800 | 1.72× |
| Compact 960 × 660 | 4.650 | 2.730 | 4.830 | 2.840 | 1.70× |

[Recorded timings, file hashes and image comparisons](benchmarks/orb-m3.json)

The [original renderer](https://github.com/petersillojoseph-jpg/spatial/tree/ddffb20322e9c06a81c1ab4ce8228acc6d290531/shared/orb) called JavaScript for each vertex and colour before one GPU upload. The [new adapter](../shared/orb/bloodOrb.js) links the same Blood geometry to a [C buffer writer](../shared/orb/buffer.c) compiled to WebAssembly. Only eight calls per frame cross back into JavaScript for trigonometry, down from 129,374. WebGL still receives one vertex upload. Grouping neighbouring primitives by mode reduced 218 drawing calls to 27 with `WEBGL_multi_draw`.

The main timer brackets the synchronous `bloodOrb` call, including WebAssembly execution and command submission. A one-pixel read after each call drains pending rendering work before the next sample. A second timer includes that read and wait. Its median fell from 5.940 to 3.795 ms for desktop and 6.100 to 3.990 ms for compact. The production renderer skips this diagnostic read. Neither timer measures motion-to-photon latency or sustained FPS.

## How the comparison works

- Captured a baseline before replacing the adapter. A 120-frame initial pass gave a 4.48 ms desktop median and 4.47 ms compact median. Running the original against itself in two contexts gave less than 1% difference between medians in each size.
- In the main test the original and new adapters ran side by side in separate WebGL contexts. Each warmed up for 40 frames per size. Six pairs of 120-frame trials alternated the leading version, with identical times and synthetic energy in each pair. The table pools 720 observations per version per size. Every pair favoured the new path.
- After timing, the harness compared six full RGBA buffers per size at equal inputs, including quiet and loud samples at the same time. All 24,000,000 channel values matched. It also rejects a blank frame, lost context or unchanged energy response. On other GPUs the test allows mean absolute channel differences below 0.1 on an 8-bit scale in each sample.
- The initial paired run gave 4.640 → 2.780 ms for desktop and 4.620 → 2.780 ms for compact. The table reports a fresh run after the startup readiness fix. With multi-draw disabled, the renderer still produced identical captures and reduced submission time by 41.5% in both sizes. The buffer change alone accounts for most of the observed gain on this machine.
- This run saved 1.92 ms of submission time per compact orb frame. The 2.73 ms result remains above the proposed 1 ms orb target. A 120 Hz display allows 8.33 ms for an entire frame.

## Reproduce

Use a repository checkout with the baseline commit in local history, Node 22 or later and the Playwright dependency installed with `npm ci`. The isolated test needs no server. For the full preview, start `npm start` in another terminal and use the same port in both processes. Neither test needs an account or microphone. Set `BROWSER` to a Chromium-family executable or omit it for Playwright Chromium.

```sh
export BROWSER="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
node tests/orb-perf.cjs
node tests/orb-perf.cjs --control
node tests/orb-perf.cjs --single-draw
PORT=4173 node tests/mac-perf.cjs
```

The [harness](../tests/orb-perf.cjs) serves only the two local module pairs through intercepted requests. It reads the original files with `git show`, verifies their hashes and emits JSON containing the hashes, GPU, trial medians, p95, counters and pixel differences. A shallow checkout can set `BASELINE_DIR` to a directory with the original `bloodOrb.js` and `orb.wasm` files from the pinned commit. The control flag compares the baseline against itself. The single-draw flag simulates a browser without `WEBGL_multi_draw`.

Compare paired timings on the same machine. Thermal load, browser versions and software rendering can change absolute results. No Bazzite or headset measurements are implied.
