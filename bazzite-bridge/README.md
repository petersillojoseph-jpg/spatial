# Bazzite bridge · planned

The target is a Rust service in the active GNOME Wayland user session. No service, Cargo project, virtual-monitor driver or input daemon ships yet. A browser preview needs none of these.

## First host experiment

1. Use [Distrobox](https://docs.bazzite.gg/Installing_and_Managing_Software/Distrobox/) or a user-space toolchain for compilation. Pin Rust and commit Cargo.lock when the first executable exists. Validate portal calls in the logged-in graphical host session. Treat sandbox visibility and host libraries as separate compatibility checks. Keep immutable system layers unchanged.
2. Query `org.freedesktop.portal.Desktop` through the session bus. Read actual portal versions, source types and supported devices. Start a user-initiated [ScreenCast](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.ScreenCast.html) session. Subscribe to request responses, call CreateSession, SelectSources and Start, then use OpenPipeWireRemote for the approved nodes. On cancellation, close handles and return to idle.
3. Negotiate a [PipeWire](https://docs.pipewire.org/page_overview.html) video format. Measure shared-memory copies first and test DMA-BUF import separately. Handle stride, pixel format, colour range, cursor mode, scaling and resolution changes. Request a separate approved desktop audio monitor. If unavailable, expose a silent session.
4. Encode one stream and attach a stable source ID. Probe H.264 profile, [hardware encoding](https://developer.nvidia.com/video-codec-sdk), concurrent session limits and fallback cost. Reduce resolution, frame rate or count under load. Test decoder compatibility on the headset before committing to a codec.
5. For input, start a [RemoteDesktop](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.RemoteDesktop.html) session with selected devices and user consent. When supported, request ScreenCast sources on that shared session before Start. Use granted portal methods or the negotiated EIS connection. Validate coordinate spaces, modifier state, scroll units and focus. Disable input if the required capability is missing. Never access raw host input devices as a fallback.
6. Keep an obvious local stop control. Close portal sessions, clear held buttons, disconnect media and invalidate grants on lock, denial, unpairing or exit. Later consider a disabled-by-default systemd user unit tied to the graphical session. Do not enable unattended sharing.

## Unknowns to resolve

Record the GNOME portal backend, compositor and negotiated capabilities. Test whether multiple independent virtual sources can be created, including portrait rotation. Multiple selected windows, mirrored textures and a tiled desktop all have different behaviour. Label each honestly. Verify app launch, per-window focus, notifications and audio routing separately. Disable unsupported adapters. See [protocol](../shared/README.md) and [security](../docs/SECURITY.md).
