# Environments, light and audio

Open **Worlds** in the [room HUD](../shared/worlds/README.md) or **Tools → Environments** in the simulator. The original room inspector keeps the first four choices. Immersion blends the virtual room and world. Select **Return to room** to clear weather and day effects. Current passthrough is a rendered office.

| World | Implementation |
| --- | --- |
| Alpine lake | Cedar landing with illuminated posts, panoramic mountain field with a procedural reflective water plane. |
| Penthouse | Slatted wood screens, pendant lamps, modelled room and a darkened city panorama. |
| Japanese garden | Vermilion gate, stone path and lanterns against a photographic garden. |
| Underwater | Submerged columns, luminous reef, directional scattering approximation, layered light shafts, seabed, instanced rocks and a slowly travelling school of fish. |
| Orbit | Illuminated observation ring, station rails, procedural stars, atmospheric edge and a projected hemisphere from NASA's [Blue Marble composite](https://commons.wikimedia.org/wiki/File:BlueMarble-2001-2002.jpg). |

The orbital asset is an observational composite credited to NASA, distributed as public-domain imagery via Wikimedia Commons. Its apparent motion is a visual study. It does not model a live orbit. Other sources are documented in [asset provenance](../prototype/threejs/LIMITATIONS.md#assets-and-provenance).

Weather provides clear, rain, snow, storm, cloud and fog treatments. Storm uses dark rainfall without flashing. The clock blends daylight, twilight and night across midnight. Weather is artistic and available even in Orbit. Rain and snow use depth-tested particles, with haze applied before the screens. Motion controls environmental animation speed. Reduced motion freezes scenery and reduces particle density. Zen hides the other displays without changing their stored positions. Physical weather and headset performance are unverified.

Reactive lighting follows the active display position and smoothed orb energy, with display-type brightness proxies and Focus or cinema attenuation. Disable Reactive light to remove activity-driven spill. There is no control of real fixtures or music analysis. Production should use smoothed low-frequency luminance summaries, avoiding per-frame readback and flashing.

## Audio graph

**Tools → Spatial audio** exposes per-display test sources, mute, gain, shared gain and a directional toggle. Move a display, then compare its test signal before and after. The [browser mixer](../prototype/threejs/src/acoustics.js) uses camera-relative panners, short local transients and an optional noise bed. In Worlds, enable Selection cues for window selection, keys and app launches. Ambience changes with the world and weather. All these channels are synthetic. The movie uses a separate offline stereo mix including a left-to-right demonstration.

On Bazzite, enumerate authorised PipeWire playback nodes and map stable app IDs to explicit display bindings. Evaluate [loopback routing](https://docs.pipewire.org/page_module_loopback.html) with a separate monitor and [WirePlumber](https://pipewire.pages.freedesktop.org/wireplumber/) policy. Avoid capturing the receiver or a microphone. When isolated sources exist, synchronise tracks with video and pan once. Otherwise use a single stereo mix and disable per-app control. Never play a mix and its constituent tracks together. Test node replacement, duplicate app windows, mute, A/V offset and feedback after reconnect. No CLI voice audio is routed in the demo.
