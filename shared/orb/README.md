# JARVIS orb

The desktop HUD and the 3D workspace share the Blood orb from the JARVIS Render experiment, including the 12 + 55 × energy wave amplitude from the voiced preview. The browser adapter batches its vertex data for WebGL 2 and composites the transparent result into the existing canvas. The host still owns layout, labels, motion preferences, audio metering and permissions. The module receives only time, normalized energy and the horizontal spread. It cannot start voice, access a device or read screen contents.

The 3D workspace uses the existing demo panel edge profile in its shader for sample screens only. The streamed video still uses the original texture and shader path. Screen Viewer embeds the workspace in its local 3D mode. Flat viewing and remote control have no renderer dependency.

## Screen Viewer startup

The embedded 3D workspace calls `preloadBloodOrb()` alongside its room assets. The local asset listener closes at pairing, so waiting for the first visible voice frame can miss the download. The request is shared with the first draw. It never delays pairing or video. The normal desktop and standalone simulator still load the module on first draw.

## Batched drawing

[Blood](src/orb.blood) generates every vertex and colour. The [web adapter](bloodOrb.js) links its drawing imports directly to a small [C module](buffer.c) compiled to WebAssembly. That module applies the original matrix transforms and packs seven floats per vertex in a fixed buffer. JavaScript views that memory directly for one WebGL upload per frame. When available, `WEBGL_multi_draw` groups consecutive batches of the same primitive type without connecting separate strips or changing blend order. The standard draw loop still works without that extension.

The [packer](pack.mjs) preserves the Blood binary as the beginning of `orb.wasm` and appends the helper in a custom section called `spatial.orb.buffer.v1`. Keep the section when deploying. The desktop, preview and embedded viewer still need just two files. No native process, extra URL, shared-memory permissions or changes to microphone access are required.

`orbStats()` reports the last frame's vertices, primitive batches, GL draw submissions and callbacks from Wasm to JavaScript. Four rotations account for eight sine and cosine callbacks. The old adapter made 129,374 callbacks on the reference frame. These counts measure how much work crosses the language boundary. For timing and pixel comparisons run `node tests/orb-perf.cjs` from the repository root with Playwright installed and the baseline commit available. Set `BROWSER` to your Chromium-family executable if needed.

## Rebuilding

Normal desktop, static and Rust builds use the committed orb.wasm and bloodOrb.js in each client. No native renderer process is required. Rebuilding requires Node, Clang with the wasm32 target and either wasm-ld on PATH or Rust with the bundled linker. Use Blood 0.0.23 for geometry changes. Run from the Spatial repository root.

```sh
# Full rebuild, including Blood geometry
bash shared/orb/build.sh

# Alternatively, keep the existing Blood geometry and rebuild just the buffer
bash shared/orb/build.sh --buffer-only

node tests/orb-batch.mjs
cmp desktop/src/orb.wasm prototype/threejs/src/orb.wasm
cmp desktop/src/bloodOrb.js prototype/threejs/src/bloodOrb.js
```

Edit the adapter in this directory and regenerate both copies. Keep the same two files in the standalone desktop source tree if maintaining a separate checkout. Rebuild the Rust bridge after modifying the workspace because it embeds its assets.

The canvas has data-renderer="blood" when the module is active. The original Canvas path handles loading, missing WebGL or WebAssembly, and GPU context loss. Desktop smoke tests and the simulator test exercise the primary path. The simulator also checks the fallback and compares quiet and loud frames at the same animation time. The isolated mirror tests check that the module request starts before pairing and exercise both renderers in the viewer iframe without starting a voice session. The flat viewer test checks that neither orb asset is requested.
