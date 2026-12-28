# Environments, light and audio

Open **Tools → Environments** for the full list. The original room inspector keeps the first four choices. Immersion blends the virtual room and world. Select **Return to room** to clear weather and day effects. Current passthrough is a rendered office.

| World | Implementation |
| --- | --- |
| Alpine lake | Panoramic mountain field with a procedural reflective water plane. |
| Penthouse | Modelled room and a darkened city panorama. |
| Japanese garden | Photographic environment with a stable horizon. |
| Underwater | Directional scattering approximation, layered light shafts, seabed, instanced rocks and a slowly travelling school of fish. |
| Orbit | Minimal station rails, procedural stars, atmospheric edge and a projected hemisphere from NASA's [Blue Marble composite](https://commons.wikimedia.org/wiki/File:BlueMarble-2001-2002.jpg). |

The orbital asset is an observational composite credited to NASA, distributed as public-domain imagery via Wikimedia Commons. Its apparent motion is a visual study. It does not model a live orbit. Other sources are documented in [asset provenance](../prototype/threejs/LIMITATIONS.md#assets-and-provenance).

Weather provides clear, rain, snow, storm, cloud and fog treatments. Storm uses dark rainfall without flashing. Time adjusts daylight attenuation. Motion controls environmental animation speed and reduced density limits precipitation. Zen uses Focus and hides several transient controls. Full sun trajectories, physical weather, gradual day transitions, dedicated Zen preferences and mobile performance tiers need further work.

Smart light uses a restrained falloff on the composited background, with display-type brightness proxies and Focus or cinema attenuation. Disable Reactive light to remove activity-driven spill. There is no control of real fixtures or music analysis. Production should use smoothed low-frequency luminance summaries, avoiding per-frame readback and flashing.

## Audio graph

**Tools → Spatial audio** exposes per-display test sources, mute, gain, shared gain and a directional toggle. Move a display, then compare its test signal before and after. The [browser mixer](../prototype/threejs/src/acoustics.js) uses camera-relative panners, short local transients and an optional noise bed. Its channels are synthetic. The movie uses a separate offline stereo mix including a left-to-right demonstration.

On Bazzite, enumerate authorised PipeWire playback nodes and map stable app IDs to explicit display bindings. Evaluate [loopback routing](https://docs.pipewire.org/page_module_loopback.html) with a separate monitor and [WirePlumber](https://pipewire.pages.freedesktop.org/wireplumber/) policy. Avoid capturing the receiver or a microphone. When isolated sources exist, synchronise tracks with video and pan once. Otherwise use a single stereo mix and disable per-app control. Never play a mix and its constituent tracks together. Test node replacement, duplicate app windows, mute, A/V offset and feedback after reconnect. No CLI voice audio is routed in the demo.
