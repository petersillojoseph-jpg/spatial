# Security and privacy

## Current prototype

The Python server binds to loopback. Its source and build roots exclude repository configuration. Application assets, silent analyser and interaction logic are local. Browser storage contains the desk snapshot and gesture preferences on that origin. Clearing site data removes them. Capture creates a local image. Use sample content when presenting. No microphone or remote input permission is needed.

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
