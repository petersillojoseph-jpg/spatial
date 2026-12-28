# Evidence and gaps

## Preserved

- Original [Three.js implementation](../prototype/threejs/), score, animation rigs, shaders, environment maps, hand meshes, licensing notices and design notes. Repository tooling uses root-relative paths.
- The [original walkthrough](../renders/README.md) is a separate release asset. Its published size and SHA-256 match the original. The [film verification record](../prototype/threejs/VERIFICATION.md) documents full decode and sampled frames.
- All 32 chapter PNGs, their local HTML index, 125 earlier review images, and all five supplied reference PNGs. The five were compared byte for byte. Four superseded originals are isolated in the archive. Three additional captures show the current interactive extensions. See [inventory](../mockups/README.md).

## Checked on macOS

Dependency installation, static build, loopback preview and automated Chromium-family browser tests ran on Apple silicon. Checked the timeline and existing controls, all ten assistant states, analyser response in the original study, dragging, pinning, dismissal, compact and unavailable placement, both simulated sweep directions and recovery of saved display poses. The new render paths produced a 60-frame smoke test and a complete stereo mix. The preserved MP4 passed full audio/video decode and the still headers passed validation.

## Missing and unverified

No separate earlier development-plan or technical-specification files were located beyond the available briefs and prototype documentation. The current [plan](DEVELOPMENT_PLAN.md) and [architecture](ARCHITECTURE.md) consolidate those requirements. Private conversation material is excluded. No supplied reference image is missing.

No existing Unity project, APK, Rust companion, native protocol implementation, wake-word model, API service or device performance report was located. The corresponding directories contain engineering plans. No real desktop control, headset tracking, room scan, microphone capture or cloud voice session has been tested. Bazzite execution, portal availability, simultaneous hardware codecs and Quest comfort remain unverified. No new film covering Jarvis or Unfold is represented as part of the original export.

## Expanded walkthrough and browser reference

The 6:50 release was rendered at 2560 × 1440, 60 fps. The encoder reported 24,600 output frames and zero order errors. FFmpeg decoded the complete H.264 stream and 48 kHz stereo AAC without errors. Browser playback advanced and sought successfully at 1, 274, 302, 348, 356 and 405 seconds. Verified all 55 PNG headers and dimensions.

The first contact sheet showed station structure over the planet, a HUD label near the edge, and wrist controls behind the hand. The next pass changed framing, orbital exposure and HUD compaction. A further wrist compositing change brought the control face above the arm. Reviewed final wrist and transparent model previews and sampled playback. These are sampled checks, without frame-by-frame sign-off.

The macOS desktop run passed the model, timeline, gesture, HUD, action and tool suites. One 1600 × 1020 headless Chromium-family run with four simulated displays and Orbit measured 16.7 ms median and 21.1 ms p95 across 70 frame intervals after warmup. The browser estimated about 44 MB of JavaScript heap, excluding GPU allocations. A local 6,942-index GLB parsed in about 7.1 ms in that run. These short observations are sensitive to load. No native performance is inferred.

Verified simple OBJ and STL geometry, a bundled GLB, rejected missing resources, invalid type, empty content, oversize file and declared oversize accessor. Checked true alpha at the corners of the isolated model render. Further work includes valid embedded glTF coverage, complex materials, large files, prolonged stroke growth, multi-source latency and audio visualisation profiling. The footage uses scripted examples. No user clipboard, microphone, real assistant sessions or private desktop recordings were used.
