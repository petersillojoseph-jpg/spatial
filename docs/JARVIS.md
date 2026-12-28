# Jarvis

[Approved visual reference](../mockups/jarvis/approved-hud.png) · [Live listening study](../mockups/jarvis/prototype-listening.png) · [Speaking study](../mockups/jarvis/prototype-speaking.png) · [Source](../prototype/threejs/src/assistant.js)

## Interactive study

Choose **Jarvis** or press **J** outside text entry. **Replay HUD** replays a timed wake sequence. Select a state to inspect it directly. Drag the orb, pin or unpin, interrupt, mute or end. The microphone stays off. Sensitivity changes the simulated listening envelope. The Speaking state analyses an inaudible local test signal. The historic voice sample is archived outside the build. No voice, login, API key or network access is required.

| State | Visible and audible behaviour |
| --- | --- |
| Dormant | Dim, almost still preview. A dismissed session is hidden. |
| Wake word detected | Brief brighter entrance, quick arc movement and wave lift. |
| Connecting | Faster segmented arcs and reduced wave. |
| Listening | Low flowing wave with simulated input level and an explicit simulated label. |
| Processing | Fast counter-rotation and an even pulse. |
| Speaking | Silent signal drives expansion and frequency-dependent wave motion. |
| Interrupted | Playback stops, arcs reverse and the wave falls. |
| Muted | Cool, stationary arcs and quiet centre. Unmute returns to dormant. |
| Disconnected | Cool, nearly still ring and failure status. Require deliberate retry. |
| Returning to sleep | Soft reverse and fade. End removes the overlay and controls. |

### Geometry and audio

Draw a translucent sphere, latitude and longitude curves, three thin rings, rotating arc segments, a blue-white rim and a compact text status. Carry multiple smoothly interpolated traces through the centre and beyond both sides. Avoid detached bars, avatars and human projections. The browser draws paths procedurally on a transparent canvas above the Three.js scene. For stereo, use projected ribbon geometry and an antialiased emissive shader with a luminance cap.

A Web Audio analyser reads 1,024 samples. Normalised RMS controls radius by up to seven logical pixels above a 92-pixel base. Smooth attack at 24/s and release at 9/s. Three spectral bands from bins 1–6, 7–34 and 35–124 adjust height, phase density and strand spacing. Smooth bands at 9/s. Keep time continuous. A future CLI experiment may use the real playback envelope only if a supported, consented signal is available. Otherwise keep explicit state indicators.

### Placement

Sample the top and bottom of each curved surface at 17 horizontal positions. Project visible samples through the active camera. Reserve every visible rectangle including the focused display. Evaluate preferred, edge, centre and adjacent candidates using the full wave, rings and label with clearance. Prefer the current safe candidate to suppress small movements. Try full size, then 81%, 63%, 47% and 36%. Hide if none fit.

Ease position and size each frame. Suppress drawing when the interpolated footprint intersects a display. A pin sets a preferred normalised position and never overrides clearance. Unpin restores the default upper-right preference. The browser uses conservative screen rectangles. A blocked route can briefly hide the orb. For Quest, intersect safe regions in both eyes, filter head jitter, reserve OS alerts and route around obstacles. Ensure mute and end remain available independently of orb visibility.

## Production activation and privacy

Default to off. Offer manual activation without enabling wake detection. After informed permission, run an optional local “Hey Jarvis” detector with adjustable sensitivity, visible local-listening status and a short volatile buffer. Discard pre-wake audio. Verify device performance, echo rejection, false accepts and platform lifecycle restrictions. If local detection is infeasible, keep manual activation available. Never stream continuously while waiting.

After deliberate activation, indicate live transmission distinctly and disclose the AI voice. Honour hardware mute, microphone denial, headset removal and app suspension. Interrupt stops audio immediately, cancels the active response and reconciles unheard content with conversation state. End closes transport, clears transient buffers and returns to the selected local wake policy. Network failure must stop sending and surface an explicit retry. Do not automatically resume a microphone after a disconnect.

## Voice decision · documentation only

Use a **Codex CLI voice session** on Bazzite for future research. Do not add a direct OpenAI API integration, consumer UI automation, microphone capture, CLI process or wake detector to this browser demo. The HUD is independent. The filmed assistant uses a scripted envelope. The live state menu uses Web Audio test pulses routed through zero gain.

### First authorised host experiment

1. Check the installed CLI version, account eligibility, audio device selection and interactive commands. [Codex CLI 0.156.0 release notes](https://github.com/openai/codex/releases/tag/rust-v0.156.0) identify voice conversations, F8 and `/voice settings`. The [interactive command definitions](https://github.com/openai/codex/blob/main/codex-rs/tui/src/slash_command.rs) are the reference for `/voice`. Validate the actual installed version before relying on these controls.
2. Use the user's normal [Codex sign-in](https://developers.openai.com/codex/auth/) with their ChatGPT account. The user starts or stops voice in an interactive session. Never copy tokens, bypass prompts or assume a command-line launch flag exists. The repository has no service credentials or voice dependency.
3. Check [Codex plan limits and usage](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan) before testing. No separate API billing path is planned. Do not promise unlimited usage, a specific model, availability of a particular voice or a shared consumer ChatGPT conversation. Verify session resume and retention against the signed-in client.
4. Measure activation to first audible response, interruption delay, echo, disconnect and device changes with a consenting tester. The CLI's own audio devices, supported conversation controls and tool approvals govern the session. A supported headless handoff, remote audio redirection, live events for the HUD and shared tool invocation have **not** been established. If unavailable, keep CLI operation manual. Do not inject terminal input, scrape output or silently substitute another service.
5. Keep the assistant separate from desktop authority. A future supported adapter must invoke the same [typed commands](SPATIAL_TOOLS.md) with user-granted scopes. Do not run an agent with unrestricted shell or broad filesystem permissions. No demo controls can launch Codex.

### Wake-word shortlist

| Candidate | Why evaluate it | Gate |
| --- | --- | --- |
| [openWakeWord](https://github.com/dscripka/openWakeWord) | First Linux feasibility test for “Hey Jarvis”. Local detection and configurable thresholds. | Apache-2.0 code and separate CC BY-NC-SA 4.0 bundled model terms. Review model rights and training provenance before distribution. A host detector should use an explicitly chosen local mic. |
| [microWakeWord](https://github.com/kahrendt/microWakeWord) | Small streaming models worth investigating for device-local operation. [Model examples](https://github.com/esphome/micro-wake-word-models) | Validate the exact phrase, runtime port, feature extraction and each model's licensing separately. Quest support is unverified. |

Prefer headset-local detection to avoid continuously forwarding headset audio. Evaluate false positives per hour, missed wakes, accents, fan and playback noise, duty cycle and battery. Test manual and cupped-hand activation as alternatives. Wake capability stays disabled until explicit permission. Neither candidate is bundled, installed or invoked.
