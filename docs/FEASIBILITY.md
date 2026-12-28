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
