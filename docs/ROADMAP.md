# Roadmap

These are open engineering issues. The completion column describes evidence required before closing each one.

| Work | Depends on | Completion evidence |
| --- | --- | --- |
| [#1 Foundation](https://github.com/petersillojoseph-jpg/spatial/issues/1) | Device access | Reproducible ARM64 build, passthrough, stable readable surface, native pinch, pause and recovery. |
| [#2 Wireless streaming](https://github.com/petersillojoseph-jpg/spatial/issues/2) | Host spike can start alongside #1 | Authorised screen and audio, hardware path report, first-frame and latency results, graceful loss and revocation. |
| [#3 Spatial window manager](https://github.com/petersillojoseph-jpg/spatial/issues/3) | #1–2 | Distinct sources, focus, portrait and curved hit accuracy, tiling and preset round trips. |
| [#4 Virtual desk](https://github.com/petersillojoseph-jpg/spatial/issues/4) | #3 | Desk calibration, typing and pad trials, handedness and independent sizing. No stuck keys after disconnect. |
| [#5 Productivity tools](https://github.com/petersillojoseph-jpg/spatial/issues/5) | #3–4 | Dock, Quick Actions and redacted notification workflow. Verify denial and undo. |
| [#6 Gesture system](https://github.com/petersillojoseph-jpg/spatial/issues/6) | #1, #3–4 | Native Unfold and collapse, conflict handling and measured false activations. |
| [#7 Immersive environments](https://github.com/petersillojoseph-jpg/spatial/issues/7) | #1, #3 | Adjustable immersion with desk safety, return control and profiled GPU cost. |
| [#8 Room memory](https://github.com/petersillojoseph-jpg/spatial/issues/8) | #4, #7 | Same-room restoration, moved desk, different room and deletion trials. |
| [#9 Jarvis integration](https://github.com/petersillojoseph-jpg/spatial/issues/9) | #1, #3, privacy review | Opt-in wake and manual entry, real audio, interruption and stereo fit. Prove idle privacy and budget enforcement. |
| [#10 Optimisation and release](https://github.com/petersillojoseph-jpg/spatial/issues/10) | All enabled features | Thermal soak, comfort, regression, accessibility, privacy, recovery and signed build checks. |

Record the exact revision, versions, hardware, reproduction steps and sanitised results on each issue. Keep features behind capability checks when prerequisites fail. Revisit targets after the first hardware baseline.
