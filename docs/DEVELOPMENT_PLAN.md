# Development plan

Build a seated workspace that keeps Linux applications running on the computer while the headset owns layout, interaction and presentation. Run as a standalone Horizon OS application on Quest 3. Keep the computer usable and recoverable if the headset disconnects. No rooting, OS replacement or external tracking equipment is required by the design.

**Implemented** means code that runs in the browser. **Simulated** means a stand-in for data, hardware or services. Everything in the production column is **planned**. Device gates require real equipment. [Feasibility](FEASIBILITY.md) lists open assumptions. [Roadmap](ROADMAP.md) maps work to the ten issues.

## Connection and workspace

| Feature | Browser today | Production contract and acceptance |
| --- | --- | --- |
| 1. Wireless screen and audio | Simulated pairing, metrics, desktops and sound controls. | Pair a verified peer, request one portal source, negotiate video and separately approved desktop audio. Show granted capabilities, pause and revoke. Measure first frame, A/V skew, loss and reconnect. Disconnect or lock must cut input and capture. |
| 2. Independent displays | Up to four rendered surfaces with local app textures. | Give each surface a stable ID distinct from its host source. Support moving in XYZ, resizing, rotating, curving, snapping, minimising to a shelf, restoring, closing and portrait/landscape switching. Map a curved hit through UVs and rotation into source coordinates. Verify all four corners and centre before and after changes. Closing drops a view and releases unused capture without terminating the app. |
| 3. Hand tracking | Articulated hands, simulated poses, keyboard and pointer input. | Use native tracked joints, handedness and confidence. Prefer nearby touch over far pointing. Latch one target until release. On tracking loss cancel grabs and release host keys. Test both hands, desk occlusion and recovery on Quest. |
| 4. Desk Mode | Independent keyboard and trackpad transforms, handedness, local typing and pad gestures. | Confirm desk height, forward direction and usable edges using tracked points. Preview, move, scale and lock each surface independently. Support layout selection, modifiers, repeat, click, secondary click, drag, scroll and zoom. Reject through-table hits and unintended palm contact. Verify alignment and remapping after relocalisation. |
| 5. Automatic tiling | Master stack, triple, grid, ultrawide, vertical and spacing. | Solve around a comfortable focal arc with common baselines, preserved aspect ratios, minimum readable sizes, adjustable gaps and locked surfaces. Preview overflow, paginate if necessary and support undo. Reflow must preserve focus, source IDs and input routing. |
| 6. Workspace presets | Development, School, Design and Gaming scenes. | Version a named snapshot of poses, source preferences, tiling, dock, desk, environment and tool pages. Preview the diff, resolve unavailable apps as placeholders and apply atomically. Switching back must recover unsaved host work without launching duplicate processes. |

## Tools and context

| Feature | Browser today | Production contract and acceptance |
| --- | --- | --- |
| 7. Contextual dock | Palm cue, app picker, focus, pinning and auto-hide. | Place a short strip within reach under the relevant screen. Derive running and pinned entries from approved host adapters. Highlight the destination, confirm launches and dismiss on loss of intent. Test expired targets and accidental reactivation. |
| 8. Quick Actions | Pageable, editable, movable and anchorable panel with local actions including PNG capture. | Store typed actions and parameters by page, with accessible labels, icons and edit previews. Reorder, resize, anchor, undo and show failures. Authorise each host capability. Reject unknown actions and arbitrary shell input. Confirm consequential actions. |
| 9. Gesture editor | Remap five gestures by hand, check conflicts, test and persist. Two-hand simulator has separate settings. | Record hand, context, pose, movement, dwell, sensitivity, cooldown and intent. Preview recognition without side effects. Detect conflicts including OS reservations, offer reset and preserve manual alternatives. Validate with deliberate and ordinary movement trials. |
| 10. Notification centre | Sample alert, expand, swipe, history, clear and Focus. | Use opt-in sources, minimise metadata, redact previews, group repeats and expire history. Keep dismissal local unless explicitly authorised. Hide on lock. Verify Focus, clearing and unsupported host integration. |
| 11. Immersion | Procedural room, alpine lake, penthouse and garden with immersion blend. | Blend passthrough and a budgeted world without moving tracked geometry. Keep desk, hands and safety UI visible. Provide immediate return to passthrough. Test frame pacing across the blend and on resume. |
| 12. Room memory | One local saved desk and scripted recognition. | Store a local anchor reference with versioned relative poses. Check location confidence and desk bounds before restore. Offer realignment, manual fallback, per-room deletion and invalid-anchor recovery. Verify a different room cannot silently restore a placement. |

## Signature interactions

**13. Unfold.** The browser implements a two-palm recogniser against simulated samples, manual scrubbing and reversible spring movement. Bind [the same measurements](GESTURES.md) to native joints, keep stream textures updating and add quiet spatial cues. Check slow, fast, interrupted and reversed trials. Confirm final transforms against the saved layout and confirm that collapse leaves host applications alive.

**14. Jarvis.** [The interactive study](JARVIS.md) implements ten states, procedural rings and a waveform, analysis of a local voice sample and display-aware placement. Wake and conversation are simulated. Production requires opt-in local detection, visible mic state, manual entry, interrupt, mute and end, authenticated Realtime audio, controlled cost and stereo-safe placement. Demonstrate zero idle cloud audio and revocation before enabling real users.

## Delivery sequence

First establish a standalone headset build and an independently testable portal source. Join them through one authenticated, view-only stream. Add input only after validating focus and revocation. Prove distinct source support before scaling display count. Then add desk interaction, tools, gestures, environments and room restoration. Voice remains optional and separable. Measure heat, clarity, latency and comfort throughout. [Testing](TESTING.md) defines the evidence to record.
