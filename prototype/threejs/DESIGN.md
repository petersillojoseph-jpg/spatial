# Design and motion

## A seated workspace

The desk is the primary reference plane. Its top sits 0.75 m above the floor. The default eye height is 1.295 m, with a small fore-and-aft offset for the wider camera. The centre display sits about 1.4 m from the origin. A side display turns toward the viewer. The physical keyboard and pad positions are represented independently on the tabletop, 4 mm above the surface to prevent depth flicker.

The room uses an oak desk, plaster, folded linen, slatted wood, a framed paper study and a small reading area. Directional daylight, a warm hemisphere fill, practical lamps, a static shadow map and local contact shading separate furniture from the floor. The physical objects remain visible in gaps between displays. An environment shader reconstructs a view direction per pixel. The alpine scene reflects the mountain field in animated water. The night scene combines a city panorama with a second modelled interior.

## Surfaces

The compositor first renders the room or immersive world. A soft sampling kernel slightly reduces background detail. Desktop textures remain sharp. When contextual panels are visible, a mipmapped render target captures the world and desktops together. The glass shader samples a lower detail level, adds a small view-dependent offset, mixes in charcoal and draws a restrained rim using a rounded-rectangle distance field. The user can still see changes behind a panel.

| Role | Treatment |
| --- | --- |
| Body and controls | System sans, 16–23 logical pixels at the normal panel scale |
| Desktop editor | Menlo or monospace, syntax accents on graphite |
| Reading material | Georgia with charcoal text on warm paper |
| Primary glass text | #F9FAF8 |
| Secondary labels | #D0D4D4 |
| Selection and progress | #BCF0D7 with #192222 text |
| Secondary actions | Low-opacity white, with a stronger hover fill |

Desktop surfaces use a fixed 2304 × 1152 texture allocation. Layout is calculated against the changing aspect ratio. The ultrawide code view adds a live-preview pane. The outer edge of the mesh bends toward the viewer on a quadratic profile. The desktop and headset controls have independent draw passes. Playback controls live in HTML outside the headset canvas.

## Motion

The fixed film clock advances in 1/60-second ticks. A cue changes a desired state. The view then solves a damped oscillator separately for each translation, dimension, angle and opacity. The solver retains velocity as the target changes. Direct manipulation and film actions share that solver. Tiling reuses the indexed display surfaces and animates the new poses.

| Element | Angular frequency, rad/s | Damping ratio |
| --- | ---: | ---: |
| Display | 9 | 0.837 |
| Small surface | 15 | 0.837 |
| Opacity | 17 | 0.998 |
| Camera | 4.4 | 0.967 |
| Immersion | 3.8 | 0.997 |

The camera has a millimetre-scale breathing offset. Large shifts are reserved for changes of task, such as looking down to type. A gesture resolves to the actual panel hit rectangle or a location on a curved monitor. Distant targets use a shortened reach along the eye-to-target line. Direct desk gestures reach the surface. Finger chains are reconstructed from the hand mesh's rest transforms. The pinch uses a short iterative thumb alignment pass. A separate rig shows the chosen hand in the editor.

The score stores press, hover, move, release and sound events independently. Seeking backwards reconstructs the state from the beginning. A fixed 60 fps export is independent of real-time playback speed. The interaction mix uses short filtered transients for key presses, taps, opening and confirmation. The stereo bed combines filtered air, changing wind and distant synthetic bird calls. It contains no recorded music or speech.

## Review notes

1. The first room and desk captures revealed reversed tabletop text, mirrored hand orientation and cropped side monitors. The desk normal, hand basis and wide camera were corrected. Contact shading, the ceramic rim, lighting and background filtering were refined.
2. Timeline frames showed wrist seams, a thumb missing the pinch, a clipped right-click menu and a message over the browser. The sleeve, thumb solver, camera pitch, preview scale and message position were changed.
3. A full-sequence check exposed invalid GPU copies when canvas textures changed allocation. The fixed texture allocation was checked in the ultrawide and gaming views. A terrain pane now uses the extra width and the gaming companion screen has additional clearance.
