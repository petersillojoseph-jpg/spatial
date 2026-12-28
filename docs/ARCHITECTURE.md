# Architecture

## Implemented reference

The [Three.js source](../prototype/threejs/) runs locally. Pointer and key events change the workspace model. A separate score replays scripted events for the film. Both feed damped world transforms, surface textures, hand rigs, scene passes and GLSL compositing. The assistant draws a procedural 2D overlay using the scene camera's projections. Browser storage holds user settings and a desk snapshot. No native service participates.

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

Use a user-operated Codex CLI session for the future [voice experiment](JARVIS.md). Keep the browser and bridge free of automatic voice activation. Use only exported data for extraction. The [Clipboard portal](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.Clipboard.html) is session-scoped, and [PipeWire loopback](https://docs.pipewire.org/page_module_loopback.html) requires explicit graph design. Reject unavailable capabilities instead of silently broadening access.
