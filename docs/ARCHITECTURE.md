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
optional voice ↔ authenticated broker ↔ OpenAI Realtime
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
