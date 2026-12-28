# Scope and limitations

This prototype runs in a desktop browser. It uses simulated hardware for all twelve feature groups.

- **Streaming and apps.** The connection, desktop, performance values, clock, notifications and app contents are local simulations. Code is a visual approximation of a VS Code workflow. The terminal accepts short text without executing commands. The file manager, article, editor, games and music player have limited demonstration states. There is no remote computer, network discovery, real filesystem access or game launch.
- **Tracking.** Pointer rays, scripted poses and function keys stand in for headset and optical tracking. The film shows articulated two-hand gestures. Free exploration uses pointer and keyboard equivalents. Sensitivity is stored as a setting. There is no camera signal to threshold. The Test command previews recognition. The function keys invoke the mapped actions with the configured delay. No haptics are simulated.
- **Room.** This is a monoscopic seated scene. Daylight and distant views use licensed photographic environment textures. The landscapes have rotational depth cues with limited translation parallax. The plants, hands and furniture are stylised real-time geometry. Wrist seams, occasional hand intersections and approximate remote pointing remain visible in some poses. There is no live passthrough, spatial scan or physical occlusion.
- **Displays.** Up to four screens are supported. The last display can be hidden and restored. Presets and tiling choose screen counts appropriate to the layout. Manually arranged surfaces can overlap. Hit testing uses the underlying plane for curved screens. Reflow can step between aspect ratios during resizing.
- **Desk.** The keyboard is a compact typing demonstration. Character keys, Shift, Space, Return and Delete are modelled. The modifier and navigation keys do not implement a full OS keymap. The pad demonstrates cursor movement, selection, a contextual menu, scrolling, dragging and zoom. The film uses simulated fingers. Interactive scrolling and zoom depend on the browser's wheel events.
- **Quick Actions.** The interactive Capture key downloads a real PNG of the rendered view. Volume and mute affect the prototype's interaction audio. The system volume is untouched. The film shows a staged capture and volume change. The cinematic sound bed is mixed into the MP4. The interactive version plays the event sounds.
- **Memory.** A browser-local snapshot stores one desk on the current origin. Room recognition is scripted. Clearing site data removes the snapshot. Demo playback uses its own state and does not overwrite the saved interactive desk.
- **Performance.** Playback speed depends on browser and GPU load. The film is rendered offline. No standalone headset performance or comfort testing was performed.

## Assets and provenance

The room, furniture, controls, desktop drawings, motion and sound generators are included as source. No generated still image is used as an animated workspace.

- Three.js r187 and the required add-ons are under assets/three with the upstream [MIT license](assets/three/LICENSE).
- [Generic WebXR hand meshes](https://github.com/immersive-web/webxr-input-profiles/tree/main/packages/assets/profiles/generic-hand) from the immersive-web input profile assets package are included with [their license](assets/hands-LICENSE).
- The icon subset comes from [Lucide](https://lucide.dev/) 0.468.0. See [license](assets/icons-LICENSE).
- The environment maps and oak diffuse texture come from [Poly Haven](https://polyhaven.com/license). The maps were resized for local rendering. Sources include [Treetop Balcony](https://polyhaven.com/a/treetop_balcony), [Lago di Isola](https://polyhaven.com/a/lago_disola), [Shanghai Bund](https://polyhaven.com/a/shanghai_bund), [Ninomaru Teien](https://polyhaven.com/a/ninomaru_teien) and [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01).

## Expansion

See the current [feature matrix](../../docs/FEASIBILITY.md#expansion-evidence). Added OBJLoader and STLLoader from the same bundled Three.js distribution. The orbital hemisphere uses [NASA Blue Marble](https://commons.wikimedia.org/wiki/File:BlueMarble-2001-2002.jpg). The underwater scene, model and overlay geometry are procedural. The old speech sample is archived outside the served tree. No voice session, microphone input or wake detector runs in the current build.
