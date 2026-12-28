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
