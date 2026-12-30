# Phase 9 · Built-in worlds

Open **3D room → Worlds** in JARVIS. Choose **Control desktop** for a temporary interactive GNOME display, or **View only** for an existing monitor or window. In Screen Viewer, select **3D**, click the room and press **B** for the room HUD. The [laptop preview](../workspace/README.md) has the same controls. Use **Collapse** for a clear view and right-drag to look around.

- Pick a world, then use the clock, weather and light controls. **Room** returns to the simulated office and clears the time, weather, Zen and ambience overrides.
- **Zen** leaves the active monitor visible and slows the scenery. Toggle it again to bring the other surfaces back without moving them.
- **Spatial audio** offers local cues and adjustable ambience. Play a display, drag it to the other side and compare. Selection, key and app cues are opt-in. The sound follows the simulated position. Audio from applications on a mirrored PC stays outside this mixer.
- In desktop JARVIS, try “Take me to space” or “Show the Alpine lake at sunset with snow.” The existing Codex task session can request a built-in scene, weather, hour or Zen. The simulator and Screen Viewer have manual controls only. No scene generator is exposed.

## Production

[Bloodshot source](worlds.blood) defines five sets in metres. Bloodshot exports instances of the authored meshes into GLB. [Retina source](trace.blood) imports each file and traces its geometry under a matching sky on Vulkan. Each 960 × 960 render doubles as a preview and a light projection. The [runtime](../../prototype/threejs/environments/atmosphere.js) batches meshes, projects the baked results from the reference eye and mixes them with direct lighting. The original panoramas, water, city furniture, fish and orbital sky supply the surroundings. Projection is an approximation for a seated viewpoint. Large translations can expose missing shadow detail.

The assets ship in [environments](../../prototype/threejs/environments). The app needs WebGL 2 and the bundled assets. A failed set load leaves the underlying world usable. Interactive effects run behind the screens. The recorded walkthrough uses its original scenes.

## Rebuild the assets

The tested Linux setup used Blood 0.0.23, Bloodshot at `ff7732d4d40683674059ffa9d87e336167136947`, Retina at `7c46f7f9592b0ea3572c173b74ec0787e1a9bcb6`, a Vulkan-capable GPU, OIDN and ImageMagick. Prepare both engines first, including Bloodshot's UI packages and Retina's compiled shaders and native dependencies. Point the two variables at absolute checkout paths. On a hybrid laptop select the Vulkan driver for the discrete GPU if necessary.

```sh
BLOODSHOT_HOME=/path/to/Bloodshot RETINA_HOME=/path/to/retina ./shared/worlds/build.sh
```

The script builds in temporary copies, lints each set and replaces its GLB and stripped JPEG. Keep the reference camera and field of view in sync with the projector in `atmosphere.js`. Rebuild the web, desktop and bridge packages after changing the assets. See the [checks](../../docs/TESTING.md#phase-9-worlds).
