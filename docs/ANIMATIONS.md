# Motion and sound

The [original motion notes](../prototype/threejs/DESIGN.md#motion) specify the spring frequencies and damping. The film advances at 60 fixed ticks per second. Interactive updates use elapsed time. Keep velocity when a target changes. Input ownership and hit testing must follow the visible surface.

## Unfold and collapse

1. Capture the resting desk-relative poses and active app. The browser [target mapper](../prototype/threejs/src/unfold.js) works on temporary render targets, leaving stored poses intact.
2. Feed the [two-hand progress](GESTURES.md) into the target mapper every sample. Index `i` starts at zero. The local fraction is `clamp((p − 0.036i) / (1 − 0.036i), 0, 1)`. This small spatial stagger is independent of playback time.
3. Move from a low central origin near the desk into each saved position. Interpolate yaw into a fan. Scale from 16% to full size and reveal opacity early. Keep source textures attached during travel. The display spring follows the target, so pauses hold and faster motion advances it faster.
4. On completion let springs settle at the exact saved targets. In reverse, sweep down and inward to bring everything back. Suppress hidden hits. Collapse never sends a host quit command. A cancelled sweep returns to the prior endpoint.
5. The button uses a roughly 0.81 s demonstration drive. The slider allows scrubbing and settles to the nearer endpoint. Neither duration constrains tracked motion.

The current cue is a short synthesised opening sound. For Quest, locate a low-level cue at the layout centre, subtly widen as screens separate and soften on collapse. Honour mute and reduced motion. Offer a short opacity transition with manual controls. Avoid particles, forced camera motion and sustained sound.

## Other transitions

Tiling and preset changes reuse surfaces where possible. A grabbed item should prioritise the hand, then settle on release. Dock magnification stays local. Use a single short contact sound per committed key. Keep immersion changes slow and world-locked. Preserve the live desktop through environment changes. See [Jarvis](JARVIS.md) for the voice envelope.

Test repeated interruption, reversal, seek, uneven frame times and dropped tracking. Compare display poses before and after a round trip, verify source continuity and measure input-to-visible-response on hardware.

## Expanded score

The [second score](../prototype/threejs/animations/expansion.js) retains the original clock for the opening sequence, adds an Unfold motion during connection and inserts the new studies at 232 s. It resumes the original desk sequence at 374 s and folds the workspace at 402 s. New shots combine camera movement, hand rigs, short eased transitions and deliberate cuts. Seeking reconstructs a demonstration state independently of live input.

Models expand from a small preview and separate along a local axis. A reference grid remains under the model. Lens growth and dismissal take roughly 0.2 s. Cards travel from the source, while strokes track sampled points immediately. Wrist scale follows a quick reveal. HUD motion yields to occupied surfaces. The camera never follows physical gravity. Window weights and overshoot are specified in [physics](WINDOW_PHYSICS.md). The current reduced-motion setting applies to display springs and momentum. Full-system reduced motion remains a device requirement.
