# Security and privacy

## Current prototype

The Python server binds to loopback. Its source and build roots exclude repository configuration. Application assets, silent analyser and interaction logic are local. Browser storage contains the desk snapshot and gesture preferences on that origin. Clearing site data removes them. Capture creates a local image. Use sample content when presenting. No microphone or remote input permission is needed.

## Screen bridge experiment

The [foreground bridge](../bazzite-bridge/README.md) serves a local receiver for mirror and preview. Only the stream command accepts an explicit LAN address. Use it on a trusted LAN. Its private IPv4 mode relies on manually comparing the self-signed certificate fingerprint with the host terminal before pairing. The one-time code travels through that authenticated TLS connection. Loopback signalling is plaintext and assumes a trusted local machine. There is no remembered device identity. A peer can exhaust the five attempts and require a new session.

Check the terminal’s viewer IP before approving a GNOME source. A viewer can copy what it receives. Keep unrelated windows and notifications out of the shared source. The desktop stream sends no audio. Default sharing accepts no input.

**Integrated JARVIS room.** The desktop app starts its own Screen Viewer process on a random loopback port after a manual click. The Electron main process consumes that child's ephemeral challenge over a private pipe and handles the loopback socket. The renderer offers one receive-only video track. Linux Electron is allowed to use the loopback interface for WebRTC. GNOME still requires a source selection. Neither the room iframe nor a Codex tool can start the helper directly. Suspending, locking, leaving the room and process teardown revoke the session. Simulator capture is disabled while mirroring. Desktop screenshot and image tools remain separate explicit actions.

**Local desktop control.** Only **Control desktop** requests an extra [virtual display](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.ScreenCast.html) and a temporary pointer grant. It requires exactly one virtual source. The bridge rejects LAN and remote-control flags in this mode. Entry requires the foreground app, the active session ID and a validated destination. Electron writes two bounded unsigned coordinates to the child's stdin after a click ends. No button event or keystroke is forwarded. Native focus determines which window receives typing, including windows outside the virtual monitor. Cross the display edge to return or stop the session to remove the output. **Arrange** affects click entry only. It cannot prevent ordinary mouse movement between connected displays.

**Remote desktop grant.** Only `stream --control` bound to one private address offers control. The Mac launcher presents the per-run certificate fingerprint for manual matching and adds that single public key to an isolated Chrome session. It leaves system trust unchanged. Pairing allows one viewer. GNOME must then grant pointer, keyboard and one monitor in the same nonpersistent RemoteDesktop session. Granting control lets that peer act as the signed-in user, including on other displays. Treat the Mac as fully trusted. **Release** and loss of focus pause viewer input. Use the PC stop control or GNOME revocation to terminate the actual grant.

The paired TLS WebSocket accepts bounded input messages after the grant. The host checks key codes, buttons, normalized positions, scroll steps, held input counts and rate. The client cancels input on blur and Escape. Missing client activity releases held input. Lock, sleep, revocation and transport loss close the session and its virtual input devices. No input log or restore token is saved.

In the standalone Screen Viewer, only the loopback mirror offers **Start voice**. This separate grant sends microphone audio to Codex under the signed-in account. The viewer does not attach desktop video or system audio. The CLI manages authentication. The bridge requests an ephemeral read-only thread, rejects tool requests and does not save transcripts, voice samples or signalling payloads. Provider processing and CLI diagnostics remain subject to their own policies. Mute sends silence. End voice releases the microphone. No wake detector or automatic reconnection runs.

The embedded 3D workspace uses the same one-source grant. Its media texture is kept outside saved workspace data. The simulator’s screenshot tool, screenshot quick action and film timeline are disabled during mirroring. Browser and operating system capture remain possible.

## Planned controls

- **Peer trust.** Treat discovery as untrusted. Require user approval on both devices, authenticate signalling with established libraries, verify the peer fingerprint and expire pairing challenges. Use WebRTC secure media and data channels in accordance with [RFC 8827](https://www.rfc-editor.org/rfc/rfc8827.html). Limit reachability to the intended LAN. Do not expose public listeners or assume network membership is identity.
- **Least privilege.** Separate screen, audio, input, launch, notifications and voice grants. Require an active graphical session and respect [portal control](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.RemoteDesktop.html). Start view-only. Require visible sharing status, a host-side stop action and a headset disconnect control.
- **Input.** Enforce the focused source and grant generation in the host service. Validate schema, bounds and rate. Release all held keys and buttons on silence, focus loss, suspend, lock, session closure and reconnect. Keep macros allowlisted. Never execute arbitrary shell strings received over the network.
- **Data minimisation.** Keep frames in memory and bound queues. Suppress notification contents on lock. Store only local, user-removable room references and transforms. No scans, transcripts, address books, screenshots, desktop text or raw hand traces in telemetry.
- **Voice.** Follow the [activation policy](JARVIS.md). No pre-wake cloud audio. Use the supported Codex CLI sign-in. Never import its credential files or forward its session credentials. Display microphone and transmission state separately. Default to no local retention and disclose applicable provider processing before enabling service.
- **Recovery.** Pairing removal deletes the peer association. Stop media and commands immediately on revocation. Rotate compromised credentials. Treat new sessions as fresh grants. Show an actionable denial locally without leaking account or device details.

The [example configuration](../.env.example) is a placeholder for future development. Never bundle an environment file, secret or signing key in a client. Review staged binaries, configuration, generated files and history for sensitive material before publication. Keep vulnerability details and credentials out of public issue reports.

## Expansion review

Clipboard history is opt-in by explicit text submission. Treat the origin as local storage, without assuming encryption. Do not use secrets in this prototype. Private entries stay in memory, and history stores card IDs. Model import must reject external references. Use only trusted local files until sandboxed decoding and texture budgets are in place. Capture exclusions are a browser demonstration and require tests against every composited layer before sensitive use.

The tool registry is a validation exercise. Production requires trusted capability checks, grant revocation, confirmation review, audit redaction, cancellation and emergency stop. Keep untrusted content separate from commands and forbid arbitrary shell execution. Test invalid and stale handles before considering any host adapter.
