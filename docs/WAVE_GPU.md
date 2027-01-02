# GPU waveform experiment

**Keep Jarvis unchanged.** Moving the ribbon math to a vertex shader saved 1.455 ms of main-thread work per compact orb frame on the M3, but the rendered images differed. This experiment runs only through the [opt-in benchmark](../tests/wave-gpu.cjs). Neither the desktop nor the Mac preview loads it.

## Apple M3 results

Headless Brave with Chromium 154, ANGLE Metal, WebGL 2 and multi-draw. Each version rendered the complete 960 × 660 compact orb in its own context. Times are milliseconds per frame, lower is better.

| Timer | Current Blood median | Experimental median | Reduction | Current p95 | Experimental p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Main thread through draw submission | 2.695 | 1.240 | 54.0% | 2.875 | 1.375 |
| Same work plus a blocking one-pixel read | 3.940 | 2.465 | 37.4% | 4.160 | 2.560 |

After 40 warmup frames, six pairs of 120 frames alternated the order of the renderers. Both received identical synthetic timestamps and energy within each pair. All six pairs favoured the shader. An independent repeat gave 53.4% and 37.8% reductions. The second timer includes GPU synchronization and the read itself. Neither timer measures a full workspace, sustained FPS, power consumption or glasses latency. See the [recorded trials, hashes and image deltas](benchmarks/wave-gpu-m3.json).

## What changed in the test

- The baseline uses the shipped [Blood adapter](../shared/orb/bloodOrb.js) and its C vertex buffer. In a separate WebAssembly instance the harness intercepts the scale call immediately before [the ribbon](../shared/orb/src/orb.blood), balances the matrix stack and exits via a sentinel. The timing includes this test-only overhead. The first 158 primitive batches still come from Blood.
- The [GLSL vertex shader](../tests/wave-gpu/ribbon.vert) uses `gl_VertexID` to generate the final 60 batches in their original order. These contain 20 glow strips, 39 strands and 1,100 particles, totalling 21,619 vertices. This removes 605,332 bytes from each frame’s vertex upload. The costs are a one-time 17,600-byte particle texture, two uniform updates per frame and 28 draw submissions instead of 27.
- After timing, transform feedback compared all 21,619 positions against the Blood buffer for seven inputs, including quiet and loud at the same time and one timestamp at 3,600 seconds. The largest displacement was **0.000406 pixels**. The GPU uses single precision, with periodic phases reduced on the CPU before upload.
- **108 of 4,435,200 pixel positions differed** across the seven blended RGBA images. The largest single-channel change was 61 on a 0–255 scale. The worst frame averaged 0.000348 per channel. Subpixel differences can change line and point coverage. The test flags drift of 0.01 pixels or more or a frame mean of 0.1 or more per channel. Passing those numerical checks still allows pixel differences.

Before considering any future integration, test particle wrap boundaries and long sessions across graphics drivers, compare frame pacing and power on the target host, and replace the sentinel with a dedicated geometry entry point. The current [production measurements](ORB_BENCHMARK.md) remain separate.

## Reproduce offline

From a checkout with Node 22+, the project’s Playwright dependency and a local Chromium-family browser installed, run the following. Omit `BROWSER` to use Playwright’s Chromium. Add `--quick` for a short correctness check.

```sh
BROWSER="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" node tests/wave-gpu.cjs
```

The harness fulfills local requests from memory and emits JSON to standard output. No server, device access, voice input or account is required.
