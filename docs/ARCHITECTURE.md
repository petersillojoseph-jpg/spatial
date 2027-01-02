# Architecture

## Wired Bazzite workspace

The [companion state machine](../glasses/extension/session.js) counts missing screens after tracking stabilizes. A persistent deficit triggers a bounded retry. A restored projection must stay healthy for 30 seconds to renew the retry budget. The [overlay](../glasses/extension/overlay.js) uses a Clutter timeline on Breezy’s mapped output. The [frame reader](../glasses/extension/extension.js) watches atomic replacements, coalesces events during a read and checks periodically for missed notifications. Monotonic time governs timeouts.

The optional [GNOME companion](../glasses/README.md) reads the stock Breezy extension's tracking timestamp, calibration state and active monitor list. It waits for the scene to settle before launching the installed display helper. A private pipe connects the Shell to a supervisor that owns only the extra outputs. Disconnect and extension shutdown release the pipe. A brief grace period allows Breezy to rebuild an active scene.

Breezy owns the pose projection and the textured cylinder. During a Jarvis call the companion adjusts both shader scale and offset uniformly across the monitors. It draws one click-through right margin outside the cloned desktop. The regular desktop app writes only its downsampled transparent orb and a fixed status code while the companion requests it. The views remain independent of the browser rehearsal and the Rust remote desktop bridge.

## Mac glasses preview

The [turn controller](../prototype/threejs/glasses/motion.js) samples position and velocity on the browser animation clock. On a redirect it samples the current path at command time, brakes if needed, then interpolates to the selected stop. The independent 300 ms docking animation keeps its original Blood easing. The host may prepare the renderer on a detached canvas once while idle. The first requested frame still uses the current assistant state.

[The glasses entry point](../prototype/threejs/glasses/) keeps three DOM app surfaces mounted in a single clipped, perspective-projected 16:9 view. [Rust](../shared/glasses/layout.rs) supplies angular spacing, drag limits, target scales and synthetic energy through WebAssembly. The existing Blood workspace module supplies the easing curve, light pulse, switch and status plate. The [orb](../shared/orb/README.md) streams Blood vertices through a C buffer into WebGL 2. The preview mounts that canvas directly, avoiding a synchronous copy into another canvas. The host handles only layout, state, local samples and user input. It has no bridge, microphone or live assistant dependency. See the [guide](MAC_PREVIEW.md).

The [cylinder projection](../prototype/threejs/glasses/cylinder.js) uses the calibrated focal ratio and distance to intersect view rays with a vertical cylinder. The host produces a displacement texture when calibration or resolution changes. A single outline defines the clip, border and cached light mask. The filtered surfaces keep the original DOM apps alive. Native input is translated to the source point, with an opposite offset applied before painting. Zero curvature bypasses the filter.

[Profile settings](../prototype/threejs/glasses/profiles.js) are versioned and restricted to numeric preferences, booleans and layout choices. The [lighting sampler](../prototype/threejs/glasses/ambient.js) runs only for the selected monitor when Content lighting is active. It weights visible token colours and a cached 32 × 18 sample of the artwork. Changes coalesce over 90 ms and the three edge colours ease over 480 ms unless reduced motion is selected. The host suspends offscreen app timers and defers editor paints while leaving the original buffers mounted. The music timeline advances by elapsed time when visible again.

[Diagnostics](../prototype/threejs/glasses/diagnostics.js) retain rolling timing samples only while enabled. The optional Mac server reads a single system-wide utilization percentage on demand. [The GPU shader experiment](WAVE_GPU.md) lives entirely in the test harness.

## Implemented reference

The [Three.js source](../prototype/threejs/) runs locally. Pointer and key events change the workspace model. A separate score replays scripted events for the film. Both feed damped world transforms, surface textures, hand rigs, scene passes and GLSL compositing. The assistant draws a procedural 2D overlay using the scene camera's projections. Browser storage holds user settings and a desk snapshot. No native service participates.

## Laptop capture and WebRTC

The [Rust bridge](../bazzite-bridge/README.md) is a foreground user process independent of the browser. A single ScreenCast session supplies the PipeWire file descriptor and source. A two-frame raw queue drops stale buffers under load. The bridge converts to NV12 and produces parsed H.264 access units with periodic keyframes. Local capture discards encoded video. The explicit stream command forwards complete access units into a bounded two-frame channel. On overflow the sender discards dependent frames until a keyframe. It also handles keyframe requests from the viewer.

A one-use WebSocket exchange carries an offer and answer between the host and one browser. Loopback uses HTTP. An explicit private IPv4 bind uses HTTPS with a per-run certificate. The listener closes after pairing. The Rust str0m sender uses ICE Lite with one UDP host candidate on the same port number, validates the negotiated DTLS fingerprint and restricts media to the signalling peer IP. The browser requests one receive-only H.264 track. WebSocket liveness checks, transport loss, timeout and portal revocation end the session. See [security](SECURITY.md) for trust requirements.

### Browser receiver

The same foreground binary embeds the receiver page, CSS and scripts. It serves them from the pairing origin before closing the listener. A decorative lake scene draws once. A native video element renders the remote track directly. Desktop controls change local presentation or end the session. WebRTC statistics are sampled locally once per second. Fullscreen is optional. View-only modes send no pointer or keyboard events.

With `stream --control`, the paired TLS WebSocket also carries validated input to a GNOME RemoteDesktop session. A single monitor stream is selected through ScreenCast on that same session. The viewer maps fit, fill and encoder padding to normalized monitor coordinates. The bridge scales those coordinates to GNOME logical units. A change to the source format ends the session so stale coordinates cannot persist. The Mac launcher opens this flat receiver in a separate Chrome app window.

The Screen Viewer launcher uses the mirror command, which requests a GNOME source after pairing. The separate preview command always sends a synthetic pattern. Both use an ephemeral loopback port and open the viewer URL without credentials in the browser. Pairing still requires the terminal code. The direct stream command stays in flat mode.

### Local voice

Only the paired loopback mirror loads the voice module. The top-level page requests the microphone after activation. It exchanges an audio and data-channel offer and answer through the paired WebSocket. The Rust bridge starts a per-call Codex app-server on stdio and uses a temporary read-only thread with the experimental realtime v3 transport. There is no general RPC route. Chromium sends and receives voice over a second WebRTC connection. The simulator receives status, energy and frequency levels to draw the orb.

End voice closes the audio tracks and peer separately from the desktop. Leaving 3D or ending the viewer stops the call. The bridge cancels its worker and drops the CLI process if the paired connection ends. See [Jarvis](JARVIS.md).

### Desktop in the 3D simulator

The bridge embeds an allowlist of Three.js runtime files. Only the two local launcher modes serve this subtree. A same-origin frame loads the interactive simulator before pairing closes the listener. The receiver passes its existing video element to the renderer. A Three.js VideoTexture replaces the first display’s sample texture. The display shader fits the complete frame and converts its colours before applying the normal output transform. The live camera stays steady. Geometry, spring motion, hit tests and simulated panels continue to use the same code as the standalone simulator.

Switching to flat view stops the room render loop and releases the video texture. Returning to 3D reuses the live media track and existing workspace layout. Disconnect removes the frame and releases the video element. WebGL failure falls back to direct playback. The standalone film, static demo and native client remain independent of capture.

## Planned runtime

```text
Quest 3 · Horizon OS                             Bazzite · GNOME Wayland
Unity / C# / OpenXR                             Rust user service
tracked joints → intents → focus ─────────────→ authorised portal input
desk anchors → layout → hit tests               portal selection → PipeWire
surface textures ← Android decode ←── WebRTC ── video encoder + desktop audio
session state ←───────────────────────────────→ authenticated signalling
future optional voice · user-started Codex CLI session on Bazzite
```

### Client boundary

Use [Unity OpenXR for Meta](https://docs.unity3d.com/Packages/com.unity.xr.meta-openxr@2.1/manual/index.html), Meta XR SDK and [Interaction SDK](https://developers.meta.com/vr/documentation/unity/unity-isdk-getting-started/). One owner of the XR origin converts tracked poses into desk coordinates. Keep tracking samples and room geometry local. Translate gesture events into the same typed intents as accessible manual controls. A focus arbiter grants one destination per interaction.

Use [Android MediaCodec](https://developer.android.com/reference/android/media/MediaCodec) through the chosen WebRTC decoder or a native integration. Prove texture import, correct colour and orientation, synchronisation and hardware selection on device. Bound the receive queue, prefer fresh complete frames and request a keyframe after loss. Keep display geometry independent of media lifetime. Render head movement locally even if the host drops frames.

### Host boundary

Use an ordinary logged-in user service. Discover peer capabilities, authorise sharing through [ScreenCast](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.ScreenCast.html) and request [RemoteDesktop](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.RemoteDesktop.html) only for control. Use D-Bus for portal calls, approved application actions and session lifecycle. Import permitted nodes from [PipeWire](https://docs.pipewire.org/page_overview.html). Treat desktop audio as an independent grant and never substitute a microphone.

Probe [NVENC](https://developer.nvidia.com/video-codec-sdk) at runtime, negotiate a compatible low-delay format and measure a software fallback at reduced resolution. Start with one H.264 track and Opus audio where supported. Compare separate tracks with a cropped atlas only after independent streams work. Preserve per-source geometry and bandwidth priorities.

### Session lifecycle

1. Discover locally or enter an address. Authenticate a short pairing challenge and confirm both endpoints. Bind the WebRTC fingerprint to the authenticated peer.
2. Exchange [capabilities](../shared/README.md) before requesting sources. Show only approved nodes. Associate each track with one source revision.
3. Start receive-only media. Confirm the first decoded frame, then allow separately granted input. Carry reliable key transitions and replaceable pointer samples on separate data channels.
4. On focus loss, release input. On transport failure freeze interaction, show connection status and invalidate stale grants. Reauthenticate before reattaching a track. Lock, revocation and unpairing terminate resources at both ends.
5. Keep optional [voice](JARVIS.md) in a separate session. It receives no desktop pixels, notifications or authority by default.

See [host details](../bazzite-bridge/README.md), [device deployment](../quest/README.md) and [security](SECURITY.md).

## Expansion boundaries

| Runtime | Responsibilities |
| --- | --- |
| Quest core and input | Session lifecycle, tracked hands, confidence, gesture resolver, key bindings, focus, permission prompts, practice isolation. |
| Quest layout | Spatial windows, inertial springs, desk calibration, dock, Quick Actions, notifications, wrist controls, palette, assistant HUD and temporary responses. |
| Quest creation | Model import, inspection, magnification, clipboard cards, procedural drawing, privacy-aware virtual cameras. |
| Quest environment and persistence | Streaming/decoder textures, environmental layers, smart light, spatial audio, local anchors, room matching and versioned history. |
| Rust companion | Portal capture and authorised input, displays, encoding, PipeWire graph, networking, apps, notifications, shortcuts, clipboard MIME offers, scoped file and model handles. Own pairing and enforce permissions again at the host boundary. |
| Shared contract | Versioned schema, action and gesture catalogues, coordinate frames, snapshot migrations, capabilities, acknowledgement, cancellation and audit records. |

The executable reference lives in [actions.js](../prototype/threejs/src/actions.js), [studio.js](../prototype/threejs/src/studio.js), [inspection.js](../prototype/threejs/src/inspection.js), [acoustics.js](../prototype/threejs/src/acoustics.js) and [the scene extension](../prototype/threejs/environments/worlds.js). The controller shares the live model with existing controls. Palette, shortcuts, simulated gestures and assistant examples route into shared intents. Existing Quick Actions call the same underlying model mutations. Practice intercepts input locally. Render state flows outward each animation tick. The film has a separate clock and avoids persisting scripted actions.

The browser registry is a reference implementation. Production needs generated typed bindings, immutable action IDs, source identity across reordering, request-specific approvals, a versioned change stream and host-side revalidation. Separate gesture capture from execution. A request moves through resolution, validation, authority check, execution and acknowledgement. Only committed actions enter undo history.

## Research boundaries

Use the optional user-operated [Codex CLI voice session](JARVIS.md) in the local mirror. Keep the browser and bridge free of automatic voice activation. Use only exported data for extraction. The [Clipboard portal](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.Clipboard.html) is session-scoped, and [PipeWire loopback](https://docs.pipewire.org/page_module_loopback.html) requires explicit graph design. Reject unavailable capabilities instead of silently broadening access.
