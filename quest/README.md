# Quest client · planned

There is no Unity project or APK yet. [Foundation](https://github.com/petersillojoseph-jpg/spatial/issues/1) is the first device milestone. Use Quest 3 on the normal Horizon OS runtime.

## First Quest 3 session after the desktop worlds

Phase 9 on the desktop delivered five worlds. The headset version of **Stage 9** brings the worlds, lighting, weather, Zen and spatial audio into stereo around the live desktop. First prove the foundation and streaming stages of the [device roadmap](../docs/ROADMAP.md). Stage 10 is reserved for room memory and capture.

1. Verify a synthetic feed in the headset browser on a trusted LAN. Then share one approved window, check the corners, read small text and measure delay. Revoke the grant and confirm playback stops.
2. Build a standalone OpenXR client with one stereo screen at a comfortable distance. Test passthrough, recentering, pinch to move, two-hand resizing and safe release on tracking loss. Start with a single built-in world and measure frame time, decoder load and heat before adding the others.
3. Connect the headset to the PC's existing assistant session with explicit microphone permission. Keep the desk usable when voice is off. Verify separate stop controls for voice and display sharing, then test reconnect and return to passthrough.

4. For the headset world trials, inspect the Bloodshot sets with both eyes while leaning and turning. Check the Retina light projections at different viewpoints, smooth weather and daylight changes, directional sound when moving a screen, and legibility in Zen. Reduce effect density if needed and verify a comfortable return to passthrough.

The current LAN receiver shows flat video. Running it in the headset browser does not install the native room.

## Browser receiver trial

The [Phase 3 receiver](../bazzite-bridge/README.md) runs on the laptop today. A headset is optional for development. When available, use its browser to try the private LAN test pattern after verifying the host certificate. Follow the [receiver checks](../docs/TESTING.md). Fullscreen browser playback and native OpenXR deployment have separate acceptance tests.

## Build and deploy

1. On a supported development machine install a compatible Unity editor and Android Build Support with its SDK, NDK and JDK. Verify the supported editor/package matrix for [Meta OpenXR](https://docs.unity3d.com/Packages/com.unity.xr.meta-openxr@2.1/manual/index.html) and [Interaction SDK](https://developers.meta.com/vr/documentation/unity/unity-isdk-getting-started/) before choosing versions. Commit ProjectVersion.txt, Packages/manifest.json and packages-lock.json with the first working scene. Exclude Library, user settings, signing files and build output.
2. Configure an Android ARM64 development build with OpenXR, Meta feature support and native hands. Select one XR origin and one hand provider. Begin with a single test card in passthrough. Test legibility, pinch, recentering and tracking loss before adding streams.
3. Use an authorised developer device. Have its owner enable developer access and approve USB debugging explicitly if needed. Never bypass an approval prompt. In Unity select the target headset and use Build And Run. For an already authorised device and a fresh debug build, `adb devices` should show one intended target. Install with `adb install build/quest-debug.apk`. Stop on signature conflicts and preserve existing user data.
4. Launch the development build from the headset library. Verify permission denial paths, pause/resume, controller-free recovery and both hand skeletons. Disable development logging in release builds. Do not commit device identifiers, keystores or raw logs.

## Room integration

Add [spatial anchors](https://developers.meta.com/vr/documentation/unity/unity-sample-starter-spatial-anchor/) and approved scene understanding only after basic input works. Let the user confirm the physical desk, forward vector and extents. Store desk-local transforms and an opaque local anchor reference. Gate restoration on confidence and explicit confirmation if geometry has changed. Offer manual alignment if scene access is denied. Avoid transmitting scans.

## Verification

Capture toolchain versions, selected runtime extensions, graphics API, actual refresh mode, CPU/GPU frame times, thermal behaviour and degraded paths. Compare the stereo view with [design criteria](../docs/DESIGN_SYSTEM.md). Run the [device matrix](../docs/TESTING.md) before claiming support. Browser playback on the headset does not qualify as native deployment.
