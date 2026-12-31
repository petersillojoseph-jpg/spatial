# Jarvis

[Approved visual reference](../mockups/jarvis/approved-hud.png) · [Live listening study](../mockups/jarvis/prototype-listening.png) · [Speaking study](../mockups/jarvis/prototype-speaking.png) · [Source](../prototype/threejs/src/assistant.js)

The desktop app, simulator and local 3D Screen Viewer share the [Blood orb](../shared/orb/README.md). The assistant uses the existing voice level and status. Its visual module has no microphone, network or screen access. The silent study uses simulated levels.

## Live voice in Screen Viewer

Open [Screen Viewer](../bazzite-bridge/README.md), pair and share a window or monitor. Click the orb, choose **Jarvis** or press **J** in 3D, then choose **Start voice** and allow microphone use. After **Listening** appears, ask a question. The wave responds to input and playback. **Mute** silences your input and the speaker button silences the reply. **End voice** releases the mic while leaving the desktop visible.

The paired local mirror uses Chromium WebRTC with the signed-in Codex CLI. Voice is off by default. It sends microphone audio to the service under your account. The screen stream stays separate. There is no wake word, screen awareness, previous chat integration or desktop command dispatch in this trial. A fresh call starts a new temporary thread. Flat view, sharing ending and disconnect all close voice.

## Standalone interactive study

Choose **Jarvis** or press **J** outside text entry. **Replay HUD** replays a timed wake sequence. Select a state to inspect it directly. Drag the orb, pin or unpin, interrupt, mute or end. The microphone stays off. Sensitivity changes the simulated listening envelope. The Speaking state analyses an inaudible local test signal. The historic voice sample is archived outside the build. No voice, login, API key or network access is required.

| State | Visible and audible behaviour |
| --- | --- |
| Dormant | Dim, almost still preview. A dismissed session is hidden. |
| Wake word detected | Brief brighter entrance, quick arc movement and wave lift. |
| Connecting | Faster segmented arcs and reduced wave. |
| Listening | Low flowing wave with simulated input level and an explicit simulated label. |
| Processing | Fast counter-rotation and an even pulse. |
| Speaking | Speech level drives wave amplitude. The standalone study uses a silent test signal. |
| Interrupted | Playback stops, arcs reverse and the wave falls. |
| Muted | Cool, stationary arcs and quiet centre. Unmute returns to dormant. |
| Disconnected | Cool, nearly still ring and failure status. Require deliberate retry. |
| Returning to sleep | Soft reverse and fade. End removes the overlay and controls. |

### Geometry and audio

Draw a translucent sphere, latitude and longitude curves, three thin rings, rotating arc segments, a blue-white rim and a compact text status. Carry multiple smoothly interpolated traces through the centre and beyond both sides. Avoid detached bars, avatars and human projections. The browser draws paths procedurally on a transparent canvas above the Three.js scene. For stereo, use projected ribbon geometry and an antialiased emissive shader with a luminance cap.

The Web Audio analyser samples the voice level. The app smooths it before drawing. Blood computes the moving sphere, segmented arcs, ribbon and particles. A local WebGL 2 pass draws them, then the host places the status label. The compact layout narrows the ribbon to clear the screens. Reduced motion keeps the orb still while labels continue to update. If the browser cannot run this module, the existing Canvas drawing takes over.

### Placement

Sample the top and bottom of each curved surface at 17 horizontal positions. Project visible samples through the active camera. Reserve every visible rectangle including the focused display. Evaluate preferred, edge, centre and adjacent candidates using the full wave, rings and label with clearance. Prefer the current safe candidate to suppress small movements. Try full size, then 81%, 63%, 47% and 36%. Hide if none fit.

Ease position and size each frame. Suppress drawing when the interpolated footprint intersects a display. A pin sets a preferred normalised position and never overrides clearance. Unpin restores the default upper-right preference. The browser uses conservative screen rectangles. A blocked route can briefly hide the orb. For Quest, intersect safe regions in both eyes, filter head jitter, reserve OS alerts and route around obstacles. Ensure mute and end remain available independently of orb visibility.

## Production activation and privacy

Default to off. Offer manual activation without enabling wake detection. After informed permission, run an optional local “Hey Jarvis” detector with adjustable sensitivity, visible local-listening status and a short volatile buffer. Discard pre-wake audio. Verify device performance, echo rejection, false accepts and platform lifecycle restrictions. If local detection is infeasible, keep manual activation available. Never stream continuously while waiting.

After deliberate activation, indicate live transmission distinctly and disclose the AI voice. Honour hardware mute, microphone denial, headset removal and app suspension. Interrupt stops audio immediately, cancels the active response and reconciles unheard content with conversation state. End closes transport, clears transient buffers and returns to the selected local wake policy. Network failure must stop sending and surface an explicit retry. Do not automatically resume a microphone after a disconnect.

## Voice implementation and checks

Only the host mirror uses the CLI app-server. It requires experimental realtime v3 and WebRTC transport support. The standalone browser demo has no microphone capture or CLI dependency. The filmed assistant uses a scripted envelope. The state menu uses Web Audio test pulses routed through zero gain.

1. Check the installed CLI version, account eligibility, audio device selection and interactive commands. [Codex CLI 0.156.0 release notes](https://github.com/openai/codex/releases/tag/rust-v0.156.0) identify voice conversations, F8 and `/voice settings`. The [interactive command definitions](https://github.com/openai/codex/blob/main/codex-rs/tui/src/slash_command.rs) are the reference for `/voice`. Validate the actual installed version before relying on these controls.
2. Use the user's normal [Codex sign-in](https://developers.openai.com/codex/auth/) with their ChatGPT account. The user starts or stops voice in an interactive session. Never copy tokens, bypass prompts or assume a command-line launch flag exists. The user signs in through the CLI. No service credentials are bundled.
3. Check [Codex plan limits and usage](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan) before testing. No separate API billing path is planned. Do not promise unlimited usage, a specific model, availability of a particular voice or a shared consumer ChatGPT conversation. Verify session resume and retention against the signed-in client.
4. Measure activation to first audible response, interruption delay, echo, disconnect and device changes with a consenting tester. Chromium controls the local audio devices. The headless CLI handshake and playback levels have been checked with synthetic speech. Headset routing remains unverified. Do not inject terminal input, scrape output or silently substitute another service.
5. Keep the assistant separate from desktop authority. A future supported adapter must invoke the same [typed commands](SPATIAL_TOOLS.md) with user-granted scopes. Do not run an agent with unrestricted shell or broad filesystem permissions. No demo controls can launch Codex.

### Wake-word shortlist

| Candidate | Why evaluate it | Gate |
| --- | --- | --- |
| [openWakeWord](https://github.com/dscripka/openWakeWord) | First Linux feasibility test for “Hey Jarvis”. Local detection and configurable thresholds. | Apache-2.0 code and separate CC BY-NC-SA 4.0 bundled model terms. Review model rights and training provenance before distribution. A host detector should use an explicitly chosen local mic. |
| [microWakeWord](https://github.com/kahrendt/microWakeWord) | Small streaming models worth investigating for device-local operation. [Model examples](https://github.com/esphome/micro-wake-word-models) | Validate the exact phrase, runtime port, feature extraction and each model's licensing separately. Quest support is unverified. |

Prefer headset-local detection to avoid continuously forwarding headset audio. Evaluate false positives per hour, missed wakes, accents, fan and playback noise, duty cycle and battery. Test manual and cupped-hand activation as alternatives. Wake capability stays disabled until explicit permission. The [standalone Linux desktop](../desktop/README.md#hands-free-voice-on-linux) supports a separate opt-in openWakeWord installation. Neither the simulator nor Screen Viewer runs a wake detector.
