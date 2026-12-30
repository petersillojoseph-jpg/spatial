# JARVIS orb

The desktop HUD and the 3D workspace share the Blood orb from the JARVIS Render experiment, including the 12 + 55 × energy wave amplitude from the voiced preview. The browser adapter batches its vertex data for WebGL 2 and composites the transparent result into the existing canvas. The host still owns layout, labels, motion preferences, audio metering and permissions. The module receives only time, normalized energy and the horizontal spread. It cannot start voice, access a device or read screen contents.

The 3D workspace uses the existing demo panel edge profile in its shader for sample screens only. The streamed video still uses the original texture and shader path. Screen Viewer embeds the workspace in its local 3D mode. Flat viewing and remote control have no renderer dependency.

## Rebuilding

Normal desktop, static and Rust builds use the committed orb.wasm and bloodOrb.js in each client. No native renderer process is required. For geometry changes, use Blood 0.0.23 and wasm-ld on PATH, or Rust with the bundled linker. Run from the Spatial repository root.

```sh
bash shared/orb/build.sh
cmp desktop/src/orb.wasm prototype/threejs/src/orb.wasm
cmp desktop/src/bloodOrb.js prototype/threejs/src/bloodOrb.js
```

Edit the adapter in this directory and regenerate both copies. Keep the same two files in the standalone desktop source tree if maintaining a separate checkout. Rebuild the Rust bridge after modifying the workspace because it embeds its assets.

The canvas has data-renderer="blood" when the module is active. The original Canvas path handles loading, missing WebGL or WebAssembly, and GPU context loss. Desktop smoke tests and the simulator test exercise the primary path. The simulator also checks the fallback and compares quiet and loud frames at the same animation time. The isolated mirror test checks the renderer inside the actual viewer iframe without starting a voice session.
