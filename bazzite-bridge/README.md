# Screen capture and WebRTC streaming

The bridge runs in the foreground on Bazzite GNOME Wayland. The local Phase 1 commands keep all frames on the laptop. Phase 2 adds an opt-in, view-only stream to one browser. Phase 3 provides the browser receiver and laptop preview. Remote control is available only through the explicit Phase 6 host mode. There is no desktop audio, recording, background service or automatic restart.

For the full desktop assistant, use [JARVIS → 3D room](../desktop/README.md#3d-room). It starts this bridge as a local child, redeems its single-use challenge and waits for your GNOME source selection. Choose **View only** for an existing window or monitor, or **Control desktop** for a temporary extended GNOME display. The viewer and Mac launchers remain available separately.

The app starts `screen-bridge extend` on an ephemeral loopback port. This mode accepts no arguments and requests one virtual monitor with an embedded cursor and a nonpersistent pointer grant. A private stdin pipe carries bounded pointer requests. Ordinary entry moves the cursor. Pinch, open palm and pinch on one screen allows a verified focus click. Repeat to return to JARVIS or select a different screen. Each additional display uses its own local bridge and temporary grant. A title-bar pull uses a bounded drag between verified displays. Once your cursor enters the virtual monitor, the local mouse and keyboard work through GNOME. The viewer socket carries no control messages. Rebuild the release bridge before reinstalling the desktop app.

In the local 3D mirror, press **B** with the room focused or choose **Tools** → **Room HUD**. The [Phase 8 guide](../shared/workspace/README.md) describes photo manipulation, simulated agent states and lighting controls. Voice still requires explicit activation.

## Phase 6 · Control your PC from a Mac

**Install once on the Mac.** Install Google Chrome in Applications. Download [install-screen-viewer.sh](install-screen-viewer.sh) using GitHub’s Download raw file button. Run the following in Terminal.

```sh
bash "$HOME/Downloads/install-screen-viewer.sh"
```

The installer builds **Screen Viewer.app** in your personal Applications folder using macOS tools. It opens the viewer in a dedicated Chrome app window. The launcher uses a temporary browser profile for each run. It does not need admin access, Node.js or an account. If macOS asks, allow local network access for Screen Viewer and Chrome.

**Update an existing Mac launcher.** Close the viewer, download the current installer, then run `bash "$HOME/Downloads/install-screen-viewer.sh" --update`. The installer prints the location of the previous launcher and opens the new one. An unrelated app at the same path is left alone.

**Connect on a trusted local network**

1. On the PC, open **Screen Viewer — Share with Mac** and keep its terminal open. The original **Screen Viewer** still starts the local 3D workspace.
2. On the Mac, open **Screen Viewer** and enter the numeric PC address shown in that terminal. Compare every pair in the certificate fingerprint. Select **Matches** only if they agree. If you see another certificate warning, stop.
3. Enter the eight-digit code within two minutes. The code expires after use or five wrong attempts. On the PC, check the viewer IP, select one monitor and allow the keyboard and pointer in GNOME. Only grant this to a trusted Mac. The keyboard affects the PC’s focused app, even on another monitor.
4. The Mac starts in viewing mode. Click **Control PC** for fullscreen mouse and keyboard capture. Allow capture in Chrome if prompted. Press **Ctrl + Shift + Space** to release control and keep watching. Switching apps or losing capture also releases held buttons and keys. **Windowed** keeps the toolbar and uses absolute positioning. Press **Esc** to release in that mode.
5. To **revoke access**, disconnect the viewer, stop sharing in GNOME or press Ctrl+C in the PC terminal. Closing the terminal, locking the PC, sleeping, losing the transport or changing the captured display format ends the control session. Reconnect with a fresh code and grant. Keep the PC awake and unlocked during use.

**Playing a game.** In fullscreen control, mouse motion continues past the screen edge so you can turn without lifting the mouse. Only the PC cursor appears, including when the game hides it. Use Control for PC shortcuts. Command maps to Super when macOS delivers it. With keyboard lock, tapping Esc goes to the PC. Without it, Esc releases control. If capture is denied, choose **Windowed**.

**Switching PC workspaces.** Hold Option and swipe horizontally with two fingers, or use Control + Option + Left or Right. The shortcut targets GNOME’s Ctrl + Alt + Arrow bindings. macOS handles four-finger Spaces gestures and can reserve other system shortcuts.

**Watching without input.** While video is playing in a visible viewer, Chrome requests a screen wake lock and the bridge asks GNOME to prevent idle on the PC. Check **Stream statistics → Viewer display** for the Mac request status. Hiding the viewer or ending the session releases both requests. Power policy can override them. You can still lock or sleep the PC to end sharing.

Live desktop sessions have **no fixed duration**. The two-minute code expiry only applies before pairing. Only the test pattern and local capture diagnostics retain a short default. The LAN viewer is flat. Jarvis voice and the 3D room remain local to the PC.

**Chrome shows ERR_ADDRESS_UNREACHABLE before the keypad.** The launcher reads the certificate first. After you confirm it, the launcher checks that the same PC session is still available, then asks macOS to open a new Chrome instance. Chrome has to connect separately to load the keypad. Check Google Chrome under **System Settings → Privacy & Security → Local Network** on the Mac. If you just granted access, reload the viewer with **⌘R** while the PC is still waiting. If the terminal says **Pairing expired**, restart **Share with Mac** and open Screen Viewer again to verify the fresh fingerprint. Never click through a certificate warning.

The equivalent host command is `screen-bridge stream --control --bind 192.168.1.20` with the PC’s own private IPv4 address. The launcher picks the default Wi-Fi or Ethernet route. The Mac launcher uses port 8477 for TCP and UDP. Use the same trusted LAN and check for wireless client isolation if connection fails. Do not forward this port to the internet. No system trust or firewall settings are changed.


## Phase 5 · Talk to Jarvis in the room

Open **Screen Viewer**, pair and choose your source as described below. In 3D, click the orb, select **Jarvis** in the toolbar or press **J**. Select **Start voice** and allow microphone access in Chromium. Wait for **Listening**. Try asking Jarvis a short question. Drag the orb to move it. If a large display leaves too little room for the orb, use the toolbar.

- **Mute** disables microphone input. The speaker button silences playback independently. **End voice** releases the mic and keeps the monitor live.
- Switching to flat video or ending the share stops voice. Calls never restart automatically. The mirror continues until stopped. Voice can end independently.
- Voice needs an internet connection, Chromium audio access and a voice-capable Codex CLI signed in with ChatGPT. Check `codex login status` if it fails. The bridge uses the desktop-bundled CLI when present and otherwise finds `codex` on PATH. Experimental CLI interfaces can change.
- Jarvis can hand off public web research and website reads to Codex. This audio-only viewer can describe sources. Use the desktop app to see image previews.
- Microphone audio goes to Codex and can count toward plan limits. The conversation has no screen feed or desktop controls. The simulator preview, static build and LAN receiver have no live voice integration. See [voice and privacy](../docs/JARVIS.md).


## Phase 4 · View your desktop in the 3D workspace

Open **Screen Viewer** from the laptop’s app launcher or run `screen-bridge mirror`. Enter the terminal’s eight-digit code in the browser, then choose a monitor or window in GNOME. To avoid a repeating mirror image, share a single window or move the viewer to another display. This mode uses a fresh loopback port and continues until stopped.

The first 3D monitor shows your live source. Any extra monitors, keyboards, gestures and app controls are simulated. Input changes the local scene only. You can use the laptop directly to interact with the shared app.

- Drag the monitor to move it. Shift-drag to resize, Alt-drag to rotate and scroll for depth. Click it to open the display controls, including curvature.
- Select the sliders beside **3D** for the simulator tools. Press **H** while focused in the room to toggle them. Select the crosshair to restore the primary monitor to the centre.
- Toggle **3D** to switch between the room and flat video without pairing again. Fit and fill are available in flat view. If WebGL 2 is unavailable, playback falls back to flat video.
- Screen Viewer and the synthetic preview bundle the simulator. The separate `stream` command remains a flat viewer, including over the LAN. The static simulator from `npm start` keeps its sample displays.

For the moving test pattern in the room, run this command instead.

```sh
screen-bridge preview
```

The preview starts a synthetic H.264 stream on a fresh loopback port and opens Chromium on Bazzite. If the browser does not open, use the URL in the terminal. Type the eight digits from that terminal or select **Show keypad**. The moving white ball is the test source. The video travels through the same WebRTC receiver used for sharing. No desktop picker opens. No real desktop frames are read.

- Press **F** or use the corner icon for fullscreen. Move the pointer, tap or press a key to reveal the controls. Use the horizontal arrows to switch between fitting the entire picture and filling the available area with some edge cropping.
- Press **I** or select the signal bars for statistics. Receive rate uses recent incoming video bytes. Packet loss is cumulative. Network round trip, jitter and average decode time are separate measurements. Pair to first frame includes the picker wait for a live share. None measures capture-to-display latency. A dash indicates an unavailable sample.
- Select **Disconnect** to stop. For another preview, relaunch and use the new terminal URL and code. **Check for new session** only works if a new bridge is already listening at the same address. It does not restore a grant.

## Try the stream

Start with a moving test pattern. This command listens on the laptop only and never opens the screen picker.

```sh
screen-bridge stream --pattern --seconds 60
```

Open the printed URL in an H.264-capable Chromium browser and enter the eight-digit code from the terminal. The code expires after two minutes or five incorrect attempts. Look for a moving white ball, the received resolution and the frame rate. Click **Disconnect** or press **Ctrl+C** on the laptop.

### Test from another device

Use a trusted LAN. Find the laptop’s Wi-Fi IPv4 address with `ip -brief -4 address show`. Substitute that address for the example below.

```sh
screen-bridge stream --bind 192.168.1.20 --pattern
```

1. Open the printed HTTPS URL on the other device. The host generates a new self-signed certificate for this run. Compare its full SHA-256 fingerprint in the browser’s certificate details with the terminal before trusting this session or entering the code. If the browser cannot show the fingerprint or it differs, stop. Never disable browser security or install a global trust exception.
2. Enter the code and check motion. The terminal shows the viewer IP. Stop if it is unexpected. Both TCP for signalling and UDP for media use port 8477 by default. Choose another with `--port`. If the page loads but video fails, check client isolation, local firewall rules and browser H.264 support. The bridge changes no firewall or router settings.
3. To share real content, restart without `--pattern`, verify the new certificate and pair again. The laptop opens GNOME’s picker only after WebRTC connects. Choose one non-sensitive window or monitor. Cancel to exit. Use GNOME’s stop-sharing control, **Ctrl+C** or **Disconnect** to end the session. Lock, suspend and portal revocation also end capture.

Live sharing continues until stopped. Synthetic video defaults to 300 seconds. A new session always requires a fresh code and a new capture grant for real content. No public bind, discovery service, external ICE servers or relay is used. The LAN receiver uses a conventional browser page with direct video playback. It does not require an immersive runtime. Physical Wi-Fi and Quest tests are still pending.

## Build and check locally

Build from a full checkout. The local receiver embeds an explicit list of runtime files from the sibling Three.js prototype, including third-party notices. Rebuild after simulator edits. From this directory, use the pinned Rust toolchain and the installed GStreamer runtimes. The wrapper uses the normal development packages if present. On Bazzite without development headers it creates local link names and pkg-config metadata under the ignored target directory using the installed runtime RPMs. It leaves the system image unchanged.

```sh
./cargo-host build --release --locked
target/release/screen-bridge probe
target/release/screen-bridge test --seconds 10
target/release/screen-bridge capture
```

To install the desktop mirroring shortcut for the current Linux user after building, run the following from this directory.

```sh
install -Dm755 target/release/screen-bridge "$HOME/.local/bin/screen-bridge"
install -Dm755 screen-viewer-share "$HOME/.local/bin/screen-viewer-share"
desktop-file-install --dir="$HOME/.local/share/applications" --set-key=Exec \
  --set-value="\"$HOME/.local/bin/screen-viewer-share\"" screen-viewer-share.desktop
desktop-file-install --dir="$HOME/.local/share/applications" --set-key=Exec \
  --set-value="\"$HOME/.local/bin/screen-bridge\" mirror" screen-viewer-preview.desktop
```

If installed on your PATH, use `screen-bridge` directly. The probe reads capabilities without opening a capture session. The test generates a moving pattern and decodes the H.264 output locally. Both hardware paths require the GStreamer video conversion, H.264 parser and libav decoder plugins. Live capture also requires pipewiresrc, the ScreenCast portal, GNOME ScreenSaver and logind.

**Live test.** Run `screen-bridge capture` in a terminal and choose a non-sensitive test window. Move or scroll its content. Watch the source size, frame rate and bitrate in the terminal. The default test stops 30 seconds after the first encoded frame. Press Ctrl+C or use GNOME’s stop-sharing control to stop earlier. No grant is persisted. A screen lock, suspend signal or closed portal session terminates capture. Idle windows may deliver fewer frames. A missing first frame fails after six seconds.

For a timed live share, add a positive duration such as `--seconds 3600`. Tests, capture diagnostics and synthetic previews accept 1 through 300 seconds. Test, capture and stream accept `--encoder auto`, `--encoder nvenc` or `--encoder vaapi`. Auto probes NVIDIA first, then Intel VA-API on this laptop. If neither works, the bridge exits before asking for a screen. A mid-session driver failure stops the run and requires a new selection.

## Pipeline and tests

The encoded target is 1920 × 1080 at up to 60 fps with aspect-preserving borders, BT.709 NV12, constrained-baseline H.264, 18 Mbit/s requested, no B frames and a 60-frame keyframe interval. A two-frame queue drops older raw frames under pressure. Each session has one source slot. Changes to the negotiated source format advance its revision. Resolution and frame rate are measured separately from the headset rendering budget.

```sh
./cargo-host test --locked
./cargo-host clippy --locked --all-targets -- -D warnings
./cargo-host build --locked
/usr/bin/python3 tests/portal.py
target/debug/screen-bridge test --encoder nvenc --seconds 10
target/debug/screen-bridge test --encoder vaapi --seconds 10
```

The Python fixture uses dbus-python, PyGObject, dbus-daemon, PipeWire tools and gst-launch-1.0. It creates private buses and a private PipeWire server, supplies synthetic frames and exercises cancellation, grant, revocation, lock, suspend and interrupt paths. See [measurements and limitations](../docs/VERIFICATION.md). For manual acceptance, verify a real window, a monitor, resizing, stopping, denial and a fresh grant. Keep personal content out of logs and test artifacts.

For browser checks run `npm ci` in the parent directory first. Set `BROWSER` to an H.264-capable Chromium executable if needed. From this directory run the following after the debug build.

```sh
node tests/stream.cjs
/usr/bin/python3 tests/portal.py --stream
```

The first test uses loopback and verifies keypad entry, reduced motion, live statistics, fit and fill, fullscreen, control visibility and disconnect. To test HTTPS on the same machine, explicitly set `TEST_BIND` to its private IPv4 address. The test checks the certificate fingerprint against the running bridge and pins that key in an isolated browser. Set `TEST_ENCODER=vaapi` to exercise Intel. The second test uses a new private PipeWire graph for each synthetic portal stream and verifies both viewer disconnect and lock. Neither test shares the actual desktop.

### Optional live voice test

Only with an authorised signed-in Codex account, run `/usr/bin/python3 tests/portal.py stream-voice` after building the debug bridge. This uses espeak-ng and a private video fixture. It sends a generated greeting to the real Codex service and checks incoming audio, orb state, mute and cleanup. Regular tests never start Codex.

## Remaining work for wireless delivery

1. Measure shared-memory copies first and test DMA-BUF import separately. Handle stride, pixel format, colour range, cursor mode, scaling and resolution changes. Request a separate approved desktop audio monitor. If unavailable, expose a silent session.
2. Add bandwidth adaptation. Probe H.264 profile, [hardware encoding](https://developer.nvidia.com/video-codec-sdk), concurrent session limits and fallback cost. Reduce resolution, frame rate or count under load. Test decoder compatibility on the headset before committing to a codec.
3. For input, start a [RemoteDesktop](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.RemoteDesktop.html) session with selected devices and user consent. When supported, request ScreenCast sources on that shared session before Start. Use granted portal methods or the negotiated EIS connection. Validate coordinate spaces, modifier state, scroll units and focus. Disable input if the required capability is missing. Never access raw host input devices as a fallback.
4. Keep an obvious local stop control. Close portal sessions, clear held buttons, disconnect media and invalidate grants on lock, denial, unpairing or exit. Later consider a disabled-by-default systemd user unit tied to the graphical session. Do not enable unattended sharing.

## Unknowns to resolve

Record the GNOME portal backend, compositor and negotiated capabilities. Test whether multiple independent virtual sources can be created, including portrait rotation. Multiple selected windows, mirrored textures and a tiled desktop all have different behaviour. Label each honestly. Verify app launch, per-window focus, notifications and audio routing separately. Disable unsupported adapters. See [protocol](../shared/README.md) and [security](../docs/SECURITY.md).

### Remote input checks

After the debug build, set `BROWSER` to a Chromium executable and `TEST_BIND` to the test host’s default Wi-Fi or Ethernet private IPv4 address. The Linux launcher check uses port 8477 with the synthetic pattern. The control tests briefly bind an ephemeral port and use an isolated desktop, private D-Bus, synthetic PipeWire video and simulated input devices.

```sh
/usr/bin/python3 tests/launcher.py
/usr/bin/python3 tests/portal.py control-denied
/usr/bin/python3 tests/portal.py control-lock
SOAK_SECONDS=315 /usr/bin/python3 tests/portal.py control
```

Omit `SOAK_SECONDS` for a quick run. The control tests also exercise fullscreen pointer lock, summed relative motion, simultaneous buttons, keyboard release, workspace switching, denied capture, the viewer wake lock lifecycle and an isolated GNOME idle inhibitor. The extended test checks video progression past five minutes and sends a final key. To check actual devices, pair with a Mac, use a blank editor, check all four edges of the shared screen, drag a selection, scroll, type, release focus while holding Shift, then stop from the PC.
