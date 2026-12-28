# Suspended window motion

No vertical gravity is applied. Each translation, dimension and bend follows the damped oscillator in [view.js](../prototype/threejs/src/view.js). A release changes the target once using a short velocity estimate. The spring retains velocity across frames. Clamp the coast to ±124 mm horizontally and ±89 mm vertically, then enforce workspace bounds. Discard velocity older than 100 ms and suppress coasting when snapped or precision resizing.

| Preset | Angular frequency | Velocity multiplier |
| --- | ---: | ---: |
| Light | 14 rad/s | 51 ms |
| Balanced | 9 rad/s | 83 ms |
| Heavy | 6 rad/s | 112 ms |
| Reduced motion | 30 rad/s | zero |
| Custom | 10 rad/s | adjustable coast |

Small contextual surfaces retain their separate, faster response. The current model distinguishes screens from controls. Deriving inertia continuously from area and testing native grab release are open work. Preserve saved targets and anchors. Measure settle time and overshoot at different refresh rates, under dropped frames, on snap and with an interrupted grab. Lost tracking must cancel release momentum.
