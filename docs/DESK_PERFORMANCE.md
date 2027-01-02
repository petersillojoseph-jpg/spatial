# Mac workspace responsiveness

See the [monitor update](MONITOR_UPDATE.md) for the current build, paired measurements and downloadable traces. The earlier runs below used a 370 ms transition.

## Original desk measurements

In a fresh 1920 × 1080 Coding profile on an Apple M3, editor input reached the next browser animation callback in **8.05 ms** at the median. An arrow turn took **14.55 ms** to make its first transform change. The full movement took **381.05 ms**, including the deliberate 370 ms transition.

| Browser measurement | Observations | Median | 95th percentile |
| --- | ---: | ---: | ---: |
| Input to next callback | 70 | 8.05 ms | 15.8 ms |
| Arrow to first changed monitor transform | 20 | 14.55 ms | 15.0 ms |
| Arrow to settled monitor | 20 | 381.05 ms | 381.6 ms |

The test used headless Brave, Chromium 154, 1× pixel density, normal motion and content lighting. The assistant stayed dormant. The test warmed the editor and the three apps, then discarded four turns. It measured four seconds of idle time, a typing sample with 68 ms key delay and 20 turns across the three stops. No interval exceeded 1.5 times the idle median among 1,005 intervals.

| Phase | Median callback interval | 95th percentile | Median system GPU | GPU samples |
| --- | ---: | ---: | ---: | ---: |
| Idle | 16.7 ms | 16.8 ms | 0% | 15 |
| Typing | 16.7 ms | 16.7 ms | 54% | 20 |
| Turning | 16.7 ms | 16.7 ms | 77.5% | 30 |

**GPU utilization covers every app on this Mac.** The benchmark samples the macOS device utilization counter every 250 ms. That counter can update more slowly than polling, and other work can affect the readings. These values describe one run. They cannot isolate the cost of this page or establish a power saving from throttling.

The callback timings leave out physical key travel, real head tracking, frame presentation and display scanout. A stable callback interval can coexist with a missed display frame. No lenses or headset were involved. The overlay uses a rolling window, whereas this test summarizes all samples from each phase.

## Check after full-image curvature

A [repeat run with the cylindrical filter](benchmarks/curved-desk-m3.json) used the same 1920 × 1080 Coding profile with 35% curvature. Median input to callback was 8.2 ms across 70 edits. Median turn onset was 14.6 ms and settling took 381.2 ms across 20 turns. Median callback spacing was 16.7 ms in all three phases. System GPU readings were 6% idle, 75% typing and 77% turning. These are independent runs with a system-wide GPU counter. They cannot attribute the difference to the new filter alone. The original chart above is retained for comparison.

## Background work

When a monitor leaves the field of view the host stops its music timer and defers editor repaints. It restores the silent timeline using elapsed time and preserves pause state. The light sampler disconnects from inactive apps. The [integration test](../tests/desk-settings.cjs) checks that the invisible player display stays still and catches up on return. The preview has no access to real macOS or GNOME application scheduling.

## Reproduce

After `npm ci`, start the regular server with `npm start`. In a separate terminal, with Playwright Chromium installed or `BROWSER` set to a compatible executable, run `npm run benchmark:desk`. For machine-readable output use `node tests/desk-perf.cjs`. Set `PORT` to match a non-default local server. Missing GPU counters are reported as unavailable. The test works independently of the optional live GPU server.

[Raw results](benchmarks/desk-m3.json) · [Test code](../tests/desk-perf.cjs) · [Live diagnostics](MAC_PREVIEW.md#measure-responsiveness) · [GPU shader experiment](WAVE_GPU.md)
