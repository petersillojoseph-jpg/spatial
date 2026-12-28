# Evidence and gaps

## Preserved

- Original [Three.js implementation](../prototype/threejs/), score, animation rigs, shaders, environment maps, hand meshes, licensing notices and design notes. Repository tooling uses root-relative paths.
- The [original walkthrough](../renders/README.md) is a separate release asset. Its published size and SHA-256 match the original. The [film verification record](../prototype/threejs/VERIFICATION.md) documents full decode and sampled frames.
- All 32 chapter PNGs, their local HTML index, 125 earlier review images, and all five supplied reference PNGs. The five were compared byte for byte. Four superseded originals are isolated in the archive. Three additional captures show the current interactive extensions. See [inventory](../mockups/README.md).

## Checked on macOS

Dependency installation, static build, loopback preview and automated Chromium-family browser tests ran on Apple silicon. Checked the timeline and existing controls, all ten assistant states, analyser response to the local generated voice, dragging, pinning, dismissal, compact and unavailable placement, both simulated sweep directions and recovery of saved display poses. The new render paths produced a 60-frame smoke test and a complete stereo mix. The preserved MP4 passed full audio/video decode and the still headers passed validation.

## Missing and unverified

No separate earlier development-plan or technical-specification files were located beyond the available briefs and prototype documentation. The current [plan](DEVELOPMENT_PLAN.md) and [architecture](ARCHITECTURE.md) consolidate those requirements. Private conversation material is excluded. No supplied reference image is missing.

No existing Unity project, APK, Rust companion, native protocol implementation, wake-word model, API service or device performance report was located. The corresponding directories contain engineering plans. No real desktop control, headset tracking, room scan, microphone capture or cloud voice session has been tested. Bazzite execution, portal availability, simultaneous hardware codecs and Quest comfort remain unverified. No new film covering Jarvis or Unfold is represented as part of the original export.
