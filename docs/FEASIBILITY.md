# Hardware and feasibility

The browser needs a WebGL 2 GPU and an up-to-date browser. Media export additionally requires a compatible AVC WebCodecs encoder and FFmpeg. For production trials plan for a Quest 3, Bazzite GNOME Wayland computer, reliable local Wi-Fi, a known-size physical desk and an authorised development connection. Prefer a wired host link to isolate headset radio variability. An NVIDIA GPU is useful for NVENC. Probe other options before promising support. No external tracking hardware is planned.

| Question | First measurement | Fallback if unsuccessful |
| --- | --- | --- |
| Can GNOME supply true independent desktops? | Inspect [portal source types](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.ScreenCast.html), request two sources and verify focus and independent content. | Offer selected existing monitors or windows. Label mirrors and crops explicitly. |
| Can the host sustain encoding? | Compare software with [NVENC](https://developer.nvidia.com/video-codec-sdk) at one then several streams. Record queue times, utilisation and drops. | Prioritise the focused display and reduce idle rate or resolution. |
| Can Quest decode and render concurrently? | Check negotiated [MediaCodec](https://developer.android.com/reference/android/media/MediaCodec) implementation, colour, thermal throttling and texture-copy time. | Cap track count, compare a host atlas and preserve a single readable display. |
| Are keyboard and trackpad usable? | Measure touch error, missed inputs, occlusion and fatigue across lighting and desk heights. | Larger targets, adjustable debounce and a manual pointer path. |
| Can a room be recovered reliably? | Measure alignment error across restarts, drift and desk movement. | Require confirmation or realignment. Never guess a room. |
| Will audio and control be available? | Verify monitoring, revocation, scaling and key release on each portal backend. | Support view-only or silent operation with explicit status. |
| Can local wake operate privately? | Measure detector cost, wake errors and idle network traffic on the foreground headset. | Leave wake disabled and use manual entry. |
| Is wireless latency acceptable? | Compare input and visible response with timestamped test patterns. Record network jitter, encode and presentation separately. | Lower workload, prefer a wired host and explain degraded quality. |

Initial experiment only: one 1920 × 1080 source at 60 frames/s, with a separate headset compositor budget based on the actual refresh rate. At 72 Hz that budget is about 13.9 ms per frame. Neither target is a measured result. Collect a baseline before setting a maximum screen count or promising latency.

The [prototype limitations](../prototype/threejs/LIMITATIONS.md) describe current simulation shortcuts. No real device, network, speech service or Linux desktop performance is inferred from the film.

## Expansion evidence

| Feature | Status | Remaining uncertainty |
| --- | --- | --- |
| Inertia and display management | Implemented in browser | Physical mass tuning, simultaneous decode, independent Wayland screens and reliable input still need device tests. |
| Imported geometry and exploded view | Browser-tested on sample assets | Requires app-specific transfer for Blender selection. Units, embedded resources and component topology determine fidelity. |
| Lens | Browser sampling tested | Stereo and moving source locks remain experimental. |
| Clipboard | Local text and card simulation | Linux integration requires explicit MIME grants. Arbitrary history access is unverified. |
| Air drawing | Browser-tested input, world points and stroke undo | Native filtering, 3D occlusion and long-run cost require measurements. |
| HUD and tools | Silent browser simulation plus schema tests | No provider, detector or authority. CLI voice is an independent manual feasibility study. Remote session control is unverified. |
| Gesture library | Configurable simulator | Optical finger snaps, small loops, cupping and rapid motions are experimental. No acoustic detector. |
| Wrist controls | Browser pose simulation | Joint registration, confidence and watch battery use require hardware. |
| History and room memory | Versioned browser storage | Relocalisation and moved desks require native anchors. No recovery of unsaved host app content. |
| Palette, key bindings and practice | Browser-tested subset | GNOME and app-specific shortcuts require adapters. Practice gives coarse motion feedback. |
| Weather, Zen, five worlds and lighting | Desktop rendering | Simplified day and precipitation effects. Stereo cost, thermals and comfort unknown. |
| Spatial audio | Local directional signal | PipeWire stream separation and association need a real desktop. |
| Screenshots | Browser PNG preview and alpha test | Native passthrough permissions and Linux save locations require separate verification. |
| Desk keyboard | Simulated | Touch error, physical desk alignment, joint occlusion and fatigue remain high risks. |

Official SDK capabilities are starting points. See [Quest guidance](../quest/README.md), [the host plan](../bazzite-bridge/README.md) and [device tests](TESTING.md) for acceptance work.
