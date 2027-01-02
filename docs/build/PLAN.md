# Build in standalone Jarvis

[Interaction mockup](../../screenshots/standalone/build-concept.png) · Design before implementation

## One gesture to give a request a target

Open Build in the regular Jarvis window, choose a working folder and select a file. Point at a line and pinch to select it. Hold the pinch and move to extend the range. Releasing the pinch commits the selection. A lost hand or cancelled drag leaves the last selection intact. Mouse and keyboard users can do the same work without a camera.

With the range highlighted, use an existing Codex voice call or open a palm to start one. Say “Make this ease out faster and add a test.” A fist ends voice. A typed request works with the same target. One request goes through the existing Codex session. Reading a transcript must never submit it a second time.

## Layout

1. Keep the actual Blood HUD on screen in the regular window. Use a quiet dark surface for the project, with large targets and high contrast for signs, text and selected lines.
2. Keep project files, source and the current target visible together. Use a compact layout on a small screen. Offer a local source and changes view, an instruction field, live status, and controls for hand tracking, voice and stopping work.
3. Preserve the selected project between tasks. After Codex works, refresh the file and compare the resulting text against the local snapshot. Make it clear when the user is looking at a comparison or when a file has changed outside the app.
4. Keep Build separate from 3D room and from the click-through glasses overlay. Leave the original voice and hand defaults alone. Closing Build clears the active target.

## Performance and safeguards

- Track with the existing local camera pipeline. Visual feedback follows the display clock. Confirm a pinch once, preview the drag locally and commit only on release. Send no camera images or continuous point updates.
- Limit source enumeration, file sizes and diff work. Keep file reads under the selected root. Exclude symlinks, common secrets, generated folders and binary assets. Display code as text. Run changes and checks through the existing Codex task path.
- Share the selected relative path and line range as context during voice. Preserve the task permissions and folder policy already configured in Jarvis. Selection alone never asks the agent to modify a file. Avoid extra speech services, accounts, capture permissions and background project scans.
- Verify with disposable local files, simulated hand samples, a mocked Codex transport and real UI captures. Include interruption, lost hand, reduced motion, denied camera, file changes and cancellation. Keep live conversations and the user's files out of tests.
