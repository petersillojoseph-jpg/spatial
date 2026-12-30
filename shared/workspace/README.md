# Phase 8 · Blood workspace

## Try it on a laptop

- **JARVIS** → **3D room** opens three simulated monitors behind the desktop assistant. Select **Room controls** → **Try sample image** for a local test. Select **Images** to import a picture or request one from Codex. A returned picture becomes a movable surface. The normal voice, agent and model controls still belong to the desktop app. Exiting the room discards its arrangements. Conversation images remain in the normal gallery.
- **Screen Viewer** → **3D** shows the selected live source on the first monitor after normal host consent. Click the room and press **B**, or use **Tools** → **Room HUD**. **Jarvis** opens the existing local voice controls. **Agents** is an explicitly simulated preview here. **Images** accepts local files or the built-in sample. The mirror has no path to desktop task tools. Flat viewing and Mac control are unchanged.
- **Browser simulator** runs without a headset, account, camera or microphone. Run `npm ci` if needed and `npm start` at the repository root. Open the [room preview](http://127.0.0.1:4173/?workspace). Select **Jarvis** for silent states, **Images** → **Sample image**, **Lighting** for rim brightness and fingertip feedback, or **Agents** to rehearse job states. The sample is an existing panorama, not an online generation. The regular simulator also has a **Room HUD** button and the **B** shortcut.

## Controls

Drag a monitor or image, Shift-drag to resize, Alt-drag to turn and scroll to adjust depth. Hold the mouse down during a drag to simulate a pinch. A selected image also accepts arrow keys and Page Up or Page Down with the room focused. Right-drag to look around. Recenter restores the camera and the selected image. Use Collapse and Unfold to test layout retention. Click the scene before pressing K for the desk or F1–F5 for simulated gestures. Desktop camera tracking, when enabled, can use the same photo grip. No physical hand tracking is needed for the mouse tests.

## Rendering and scope

[The workspace Blood source](workspace.blood) supplies edge geometry, highlights, pinch rings and the transition curve. The [Three.js adapter](../../prototype/threejs/src/space.js) projects an independent curved edge layer, handles texture lifetime, ray casting and spring motion, and attaches feedback to the thumb and index bones. Screen content and audio never enter this module. It reuses the [desktop drawing services](../../desktop/blood/src) for the dock, slider, agent routes and photo reveal. The [existing orb](../orb/README.md) ships independently. The desktop assistant keeps its accessible controls in the foreground. Room settings and photos are transient. The simulator does not implement native Quest tracking, passthrough or stereo rendering.

Run `bash shared/workspace/build.sh` from the repository root with Blood 0.0.23 and wasm-ld or Rust's bundled linker after editing Blood or the desktop Ink adapter. Commit the resulting `workspace.wasm` and `ink.js`. Normal builds use these files directly. Both desktop checkouts package the simulator when present. A desktop-only checkout still supports the flat HUD. Rebuild the Rust bridge to update its embedded assets.

The document reports `data-workspace="blood"` when compiled. If loading fails the monitors, ordinary controls and movable images remain available without the light effects. In the test harness, use the [simulator checks](../../docs/TESTING.md), [desktop checks](../../desktop/README.md) and [private stream fixtures](../../bazzite-bridge/README.md). The static renderer and private video fixtures need no real workspace capture.
