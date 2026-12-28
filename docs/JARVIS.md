# Jarvis

[Approved visual reference](../mockups/jarvis/approved-hud.png) · [Live listening study](../mockups/jarvis/prototype-listening.png) · [Speaking study](../mockups/jarvis/prototype-speaking.png) · [Source](../prototype/threejs/src/assistant.js)

## Interactive study

Choose **Jarvis** or press **J** outside text entry. **Hey Jarvis · demo** replays a timed wake sequence. Select a state to inspect it directly. Drag the orb, pin or unpin, interrupt, mute or end. The microphone stays off. Sensitivity changes the simulated listening envelope. Speaking plays a bundled AI-generated response. No voice, login, API key or network access is required.

| State | Visible and audible behaviour |
| --- | --- |
| Dormant | Dim, almost still preview. A dismissed session is hidden. |
| Wake word detected | Brief brighter entrance, quick arc movement and wave lift. |
| Connecting | Faster segmented arcs and reduced wave. |
| Listening | Low flowing wave with simulated input level and an explicit simulated label. |
| Processing | Fast counter-rotation and an even pulse. |
| Speaking | Output sample drives expansion and frequency-dependent wave motion. |
| Interrupted | Playback stops, arcs reverse and the wave falls. |
| Muted | Cool, stationary arcs and quiet centre. Unmute returns to dormant. |
| Disconnected | Cool, nearly still ring and failure status. Require deliberate retry. |
| Returning to sleep | Soft reverse and fade. End removes the overlay and controls. |

### Geometry and audio

Draw a translucent sphere, latitude and longitude curves, three thin rings, rotating arc segments, a blue-white rim and a compact text status. Carry multiple smoothly interpolated traces through the centre and beyond both sides. Avoid detached bars, avatars and human projections. The browser draws paths procedurally on a transparent canvas above the Three.js scene. For stereo, use projected ribbon geometry and an antialiased emissive shader with a luminance cap.

A Web Audio analyser reads 1,024 samples. Normalised RMS controls radius by up to seven logical pixels above a 92-pixel base. Smooth attack at 24/s and release at 9/s. Three spectral bands from bins 1–6, 7–34 and 35–124 adjust height, phase density and strand spacing. Smooth bands at 9/s. Keep time continuous. Production should analyse the actual decoded playback buffer and reset the envelope on cancellation.

### Placement

Sample the top and bottom of each curved surface at 17 horizontal positions. Project visible samples through the active camera. Reserve every visible rectangle including the focused display. Evaluate preferred, edge, centre and adjacent candidates using the full wave, rings and label with clearance. Prefer the current safe candidate to suppress small movements. Try full size, then 81%, 63%, 47% and 36%. Hide if none fit.

Ease position and size each frame. Suppress drawing when the interpolated footprint intersects a display. A pin sets a preferred normalised position and never overrides clearance. Unpin restores the default upper-right preference. The browser uses conservative screen rectangles. A blocked route can briefly hide the orb. For Quest, intersect safe regions in both eyes, filter head jitter, reserve OS alerts and route around obstacles. Ensure mute and end remain available independently of orb visibility.

## Production activation and privacy

Default to off. Offer manual activation without enabling wake detection. After informed permission, run an optional local “Hey Jarvis” detector with adjustable sensitivity, visible local-listening status and a short volatile buffer. Discard pre-wake audio. Verify device performance, echo rejection, false accepts and platform lifecycle restrictions. If local detection is infeasible, keep manual activation available. Never stream continuously while waiting.

After deliberate activation, indicate live transmission distinctly and disclose the AI voice. Honour hardware mute, microphone denial, headset removal and app suspension. Interrupt stops audio immediately, cancels the active response and reconciles unheard content with conversation state. End closes transport, clears transient buffers and returns to the selected local wake policy. Network failure must stop sending and surface an explicit retry. Do not automatically resume a microphone after a disconnect.

## Supported voice path

The desired experience is a conversation inside the workspace with no separate ChatGPT window. The [ChatGPT Voice FAQ](https://help.openai.com/en/articles/8400625-voice-mode-faq) describes the consumer product. No supported interface for embedding or silently starting that consumer session was identified. Do not automate the consumer UI, extract cookies or assume access to its history, memory, subscription or voice selection.

- **Authentication.** Use [Realtime over WebRTC](https://developers.openai.com/api/docs/guides/realtime-webrtc) with a trusted backend that authenticates the paired client. Have it establish the session or issue a [short-lived client secret](https://developers.openai.com/api/reference/resources/realtime/subresources/client_secrets/methods/create). Keep the long-lived project credential exclusively on that trusted backend. Alternatively use [server-side WebSocket](https://developers.openai.com/api/docs/guides/realtime-websocket) with explicit audio transport and backpressure. Validate Unity interoperability before choosing.
- **Continuity.** Track item IDs, turn boundaries, interruptions and truncation according to [Realtime conversations](https://developers.openai.com/api/docs/guides/realtime-conversations). Sessions have finite lifetimes and context limits. Handle expiry by asking to reconnect. Offer an opt-in, user-reviewable summary for a new session. Default to no durable transcript. Never imply ChatGPT history synchronisation.
- **Billing.** [API and ChatGPT billing are separate](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform). Check [latency and cost controls](https://developers.openai.com/api/docs/guides/voice-latency-cost) before enabling. Require explicit enablement, per-session limits, idle timeout, project monitoring and a broker-side spending cutoff. Fail closed on quota or credential errors.
- **Authority.** Speech carries no implicit desktop permissions. Gate any future tools through typed, scoped calls and request confirmation for consequential changes. Do not include screenshots, room maps or notifications in the voice context by default.

Acceptance requires network observation showing zero pre-wake cloud audio, revocation tests, assessment of interruption delay and a stereo overlap test with moving, pinned and crowded displays. Real voice integration remains unimplemented.
