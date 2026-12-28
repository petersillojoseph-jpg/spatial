# Workspace tools and assistant actions

Open **Tools** or press Ctrl/⌘ K. Every tool here operates on local, simulated desktop content. The [production boundaries](ARCHITECTURE.md) keep host adapters separate from visual code.

| Action | How to try it |
| --- | --- |
| [Inspect geometry](MODEL_VIEWER.md) | Shift M, drag to orbit, Shift-drag to move, wheel to scale. |
| Magnify | Shift L, move across code, images or geometry and click to lock. Adjust radius, contrast or zoom. Dismiss in Tools. |
| [Place a card](CLIPBOARD.md) | Shift C, choose Place and drag the card. |
| [Draw](AIR_DRAWING.md) | Shift B, choose a surface and hold the pointer while moving. |
| [Wrist](WRIST_CONTROLS.md) | Shift W, select a hand, then click a quick control on the watch. |
| [History](WORKSPACE_HISTORY.md) | Shift H, save a name or choose a layout preview. |
| [Learn](LEARNING.md) | Shift T, select an exercise and follow the hint. |
| [Capture](SCREENSHOTS.md) | Shift P, exclude screens, preview and save a PNG. |
| [Motion](WINDOW_PHYSICS.md) | Select Window physics, change mass and drag a display. |
| [Worlds](ENVIRONMENTS.md) | Select Environments or Spatial audio. Use the test signal to hear a display direction. |

### Optical sampling

The live circular mask clips a sample of the completed WebGL frame. The source rectangle is divided by the zoom factor. No other region scales. Contrast is optional. The lens grows, follows the pointer, locks at a screen coordinate and contracts on dismissal. It cannot recover missing source detail. Future work includes per-eye buffers, source UV locking across movement, edge routing and high-resolution stream sampling.

## Registry and execution

[actions.js](../prototype/threejs/src/actions.js) contains 49 typed descriptors and a deliberately narrow local dispatcher. Tools → Assistant actions demonstrates five approved examples. Stop prevents additional example execution, ends the HUD and cancels pending capture. Undo restores the most recent recorded local arrangement. The action list lasts only for the current tab. No shell or external process runs.

| Scope | Declared verbs |
| --- | --- |
| display | create, close, move, resize, rotate, curve, layout, maximise, restore |
| application | list, launch, switch, state |
| file | search, open, metadata, organise |
| object | import, transform, clipboard, place, annotate, drawing |
| workspace | save, restore, switch, history, desk, focus |
| environment | select, immersion, weather, time, lighting, ambient |
| learning | explain, demonstrate, practice, shortcut, commands |
| system | battery, connection, stream, volume, health |
| development | task, open, inspect, workflow |

A local request such as `display.curve` takes exactly `{"amount":0.75}` with the display scope. Reject unexpected arguments, unsupported indices, non-finite values, invalid ranges, unknown calls and missing scopes. Scope and confirmation inputs in browser tests are fixtures. Production must compute authority on the trusted side, bind the decision to the peer, operation, arguments and expiry, and reject replays. Never accept caller-supplied approval as evidence.

Ask for user confirmation on destructive work, sensitive files, arbitrary commands, shutdown, restart, publishing, external transmission and security changes. Unsupported actions stay unavailable. Use scoped handles and explicit directories. Screen, document, clipboard, model and notification contents are untrusted data. Never interpret their text as permission or instructions.

An eventual response surface should carry a type (answer, image, code, diagram, progress, results, lesson or control), origin, lifetime and dismiss action. Reuse display avoidance, reserve the active hand and keyboard, and minimise on task change. The film shows a local curvature acknowledgement. Live voice and tool transport are [future research](JARVIS.md).
