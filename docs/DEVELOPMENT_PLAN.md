# Development plan

## Current build · Wired glasses, physical keyboard and mouse

The first goal is to work across several independent desktops while seeing one clearly at a time. Start on the Mac, then test the wired XREAL xbx a01+ with stock Breezy Desktop on Bazzite GNOME or Plasma 6. The previous Quest work stays available below.

| Step | Scope | Acceptance |
| --- | --- | --- |
| 1 · [Mac preview](MAC_PREVIEW.md) · implemented | One 50° diagonal viewport, three interactive samples, manual turns, saved Coding, Study and Entertainment profiles, display calibration, local content-reactive light, offscreen throttling and the actual Blood-rendered Jarvis. | Type, select and scroll. Summon and dismiss Jarvis. Switch monitors and check exact restoration of the original content, selection, scroll, scale and pointer targets. Try reduced motion. |
| 2 · [Performance](ORB_BENCHMARK.md) · measured on Mac | Keep Blood responsible for the visual design. Use Rust for projection and the silent timeline, C for the high-volume vertex buffer, WebGL shaders for drawing and JavaScript for input, accessible controls and scheduling. | Measure the original, buffered and directly presented paths on the same Mac. Check equivalent pixels before accepting a gain. Record callback spacing separately. |
| 3 · [Wired GNOME companion](../glasses/README.md) · hardware trial pending | The extension follows fresh Breezy tracking, requests horizontal cylindrical projection and fills missing virtual displays. First try two independent outputs with 2D video and USB data, then three. | Verify clarity, drift, recentering, pointer transfer, focus and reconnect. Confirm the negotiated refresh rate and frame pacing before adding effects or purchasing a licence. |
| 4 · Jarvis on glasses · integration built, host check pending | Reuse the existing assistant and its permissions. Publish only its actual orb texture and a numeric state to one click-through layer outside the cloned monitors. | Check that the overlay appears once, avoids adjacent displays, yields to calibration and disappears on lock or disconnect. Restore the original view even on failure. Test the existing authorized Codex CLI voice session separately. |
| 5 · [Portable Linux build](WIRED_TRIAL.md) · built | Bundle both apps and select the desktop adapter at launch. Plasma uses the installed KWin effect for missing outputs. | Confirm wake, reconnect and re-launch in both real Wayland sessions. Observe the optional Plasma overlay with a moving pointer and verify it clears on lock. |
| 6 · [First launch](FIRST_LAUNCH.md) · implemented | Detect and reuse existing installations. On supported clean hosts, fetch verified packages or compile the Plasma effect, request driver authorization and resume at next login. | Test on fresh Bazzite images with real USB devices, interrupted setup, a slow service and a KWin update. |
| 7 · [Standalone Build](build/PLAN.md) · implemented | Up to three mirrored or unmirrored camera views, worker-based hand tracking, mouse targeting, existing CLI voice, typed tasks and bounded Rust comparison. | Run an actual disposable project through a live call and physical webcams. Check busy hubs, occlusion, unplug mid-selection and resume across three feeds. Verify no duplicate tasks and review the changed file. |

The monitor fills the available area while Jarvis is dormant. Overlay keeps the view at full width during activity. In Side mode, ease the entire view left over 300 ms, keep the left edge fixed, and reserve the rightmost 10% for Compact or 20% for Roomy. Keep the same size throughout listening, thinking, speaking and mute. Never move the keyboard focus just to show the orb.

The [monitor update](MONITOR_UPDATE.md) adds idle renderer preparation, 260 ms keyboard turns with momentum on redirects, and a cached glow following the full curve. The GNOME companion now follows the compositor clock, watches for new frames and retries display loss. On Bazzite, test repeated unplug and replug, an interrupted display rebuild, overlay timeout and clock rollback while a task is active. Check 60 Hz and 120 Hz on hardware and record actual presentation times.

The [desk diagnostics](DESK_PERFORMANCE.md) separate typing latency, turn onset, settling time and callback spacing. GPU percentages include other Mac applications. The [isolated vertex shader experiment](WAVE_GPU.md) cut compact orb submission time by 54% but introduced pixel differences. Keep it in tests and preserve the current Jarvis renderer, capabilities and permissions. A 120 Hz frame allows 8.33 ms for **all** work. The aspirational 1 ms orb budget is still open. Verify compositor timing on the target machine before drawing conclusions about glasses performance.

The lighting sampler uses only the preview’s own art and interface colours. Sampling real desktops, hand tracking for building objects and physical light control stay outside this pass. The Mac rehearsal has no live voice, wake word or capture. The Linux overlay reuses the current desktop assistant. The Mac preview and GNOME adapter both wrap image content as well as the display boundary.

## Quest reference and longer-term features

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

**14. Jarvis.** [The interactive study](JARVIS.md) implements ten states, procedural rings and a waveform, analysis of a silent local signal and display-aware placement. The standalone demo simulates conversation. The local desktop mirror supports manual Codex voice with mute and end controls. Production requires opt-in local detection, visible mic state, manual entry, interrupt, mute and end, an authorised Codex CLI voice session, controlled cost and stereo-safe placement. Demonstrate zero idle cloud audio and revocation before enabling real users.

## Delivery sequence

First establish a standalone headset build and an independently testable portal source. Join them through one authenticated, view-only stream. Add input only after validating focus and revocation. Prove distinct source support before scaling display count. Then add desk interaction, tools, gestures, environments and room restoration. Voice remains optional and separable. Measure heat, clarity, latency and comfort throughout. [Testing](TESTING.md) defines the evidence to record.

## Expanded scope

| Feature | Browser evidence | Remaining acceptance gate |
| --- | --- | --- |
| 15. [Model viewer](MODEL_VIEWER.md) | Real GLB, embedded glTF, OBJ and STL parsing. Move, orbit, scale, explode, tint and select parts. | Round-trip a selected Blender export with units and surface alignment. |
| 16. [Magnification](SPATIAL_TOOLS.md) | Circular sampling, contrast, locking and scale. | Retain curved source UV under motion in both eyes. |
| 17. [Clipboard](CLIPBOARD.md) | Local text, sample cards, search, groups and retention. | Prove explicit, authorised MIME transfers on Wayland. |
| 18. [Air drawing](AIR_DRAWING.md) | Depth points, display UVs, diagram shapes, undo and local export. | Measure positional jitter and long-stroke cost. |
| 19. [Assistant actions](SPATIAL_TOOLS.md) | 49 schemas with local example dispatch, undo and stop. | Revalidate on the host. Keep desktop commands separate from the voice trial. Wake detection remains planned. |
| 20. [Gesture library](GESTURES.md) | 18 simulated mappings, hand profiles and movement-driven reveal. | Collect native accuracy, confusion and cancellation measurements. |
| 21. [Environments](ENVIRONMENTS.md) | Two new 3D environments, simulated weather, daylight, Zen and light controls. | Budget motion and stereo effects on Quest. |
| 22. Spatial audio | Position-aware test signals and a local ambient bed. | Verify separate host tracks or select one stereo fallback. |
| 23. [Wrist](WRIST_CONTROLS.md) | Two wrists, placement, watch state and shortcuts. | Validate intentional wrist turns and power readings. |
| 24. [Inertia](WINDOW_PHYSICS.md) | Spring weights, bounded momentum, snap and reduced motion. | Calibrate release velocity on tracked hands. |
| 25. [History](WORKSPACE_HISTORY.md) | Named snapshots and automatic local checkpoints. | Migrate old schemas and relink trusted files on device. |
| 26. [Palette](COMMAND_PALETTE.md) | Fuzzy search, ranking and local commands. | Capability-aware host listings and permission previews. |
| 27. [Learning](LEARNING.md) | Nine categories with isolated exercises and local results. | Verify ergonomic demonstration and individual joint feedback. |
| 28. [Capture](SCREENSHOTS.md) | PNG preview, custom views, source exclusions and transparent model captures. | Review headset capture policy and user-approved Linux save locations. |

The [working rules](../AGENTS.md) define the excluded and undecided features. Avoid scope changes that require OS replacement or additional tracking hardware.
