# Wired XREAL workspace on Bazzite

This is a first hardware trial for **Bazzite GNOME on Wayland**. You need a working installation of [Breezy Desktop for GNOME](https://github.com/wheaney/breezy-desktop#gnome-setup) with its driver and active access. This companion does not support KDE or Gaming Mode. It runs as your user. The Mac preview is independent.

The companion watches for a live XREAL display and fresh head tracking. It reuses existing virtual outputs and asks Breezy to create the missing ones. Three screens means the glasses desktop plus two independent virtual desktops, each requested at 1920 × 1080 and 60 Hz. The glasses may use a different refresh rate. Turn your head to look between apps and use your normal keyboard and mouse.

**Validation boundary.** The monitor process, protocol and overlay lifecycle passed local tests using stand-in devices and a simulated Shell. The real Blood HUD passed an offscreen Electron test. Physical tracking, actual display creation, optical comfort and GNOME compositing still need the host and glasses. The [upstream driver notes](https://github.com/wheaney/XRLinuxDriver/blob/a1fc5e12b0a71d288c5406c5aaeae98ef3f6c38d/README.md#L28) flag the xbx a01+ for further testing and tuning.

## First connection

1. Connect the glasses with video **and USB data**. Use ordinary 2D mode. Choose **Join** in GNOME Displays. Disable any built-in anchoring or stabilization that would compete with Breezy. Keep a regular display available for setup.
2. Enable Breezy's XR effect in its own app, complete its normal setup and calibration, and verify the image stays put as you turn. Keep the driver, permissions, shortcuts and trial or licence under Breezy's control. Fix any tracking problem there first.
3. In the unzipped folder or repository root, run the following as your normal desktop user.

```sh
python3 glasses/setup.py check
python3 glasses/setup.py install --screens 3
```

For a lighter first trial choose `--screens 2`. With `--screens 1` the companion creates no extra outputs. It never removes any pre-existing displays. To leave curvature alone add `--keep-curve`. Use `--no-overlay` for displays only or `--margin roomy` for a 20% strip instead of 10%. See the plan without installing anything with `python3 glasses/setup.py install --dry-run`.

4. Sign out and back in once so GNOME discovers the extension. In the same folder run

```sh
python3 glasses/setup.py enable
python3 glasses/setup.py status
```

Once enabled, the companion waits for Breezy on each connection. It will never start voice or toggle the XR driver. Existing GNOME and Breezy settings determine whether the XR effect starts automatically. New outputs can take several seconds to appear. Arrange them horizontally in Displays. Move separate windows onto them. Use Breezy's recenter and cursor-to-focused-display shortcuts as configured. The reviewed defaults are **Ctrl+Super+Space** and **Ctrl+Super+period**.

5. Look for `tracking`, `screens 3`, `outputs ready` or `existing` and `curved True`. The status command succeeds only during tracking with at least the requested screen count. The reported Hz comes from Breezy's target mode. It does not measure frame delivery. The status file contains no angles, gaze history, app names or conversations.

## Optional live Jarvis

Use the included desktop build with Node 22.12+ and your existing signed-in Codex CLI. Fully quit any older running instance before starting this one. From the extracted folder run

```sh
cd desktop
npm ci
SPATIAL_GLASSES=1 npm start
```

This starts the real assistant with its existing local permissions and account. Read the [desktop guide](../desktop/README.md) before use. Its task runner can act with your account's local permissions. Its usual camera, wake and voice preferences still apply. The overlay adds no new voice service or wake detector. It never starts a call. Use your existing controls in Jarvis and minimize the main window once active to avoid seeing the regular HUD alongside the glasses layer.

A task or call brings up one transparent Blood orb in a black right margin. The view contracts over 300 ms with its left edge anchored. The animation follows the compositor clock on Breezy's output and snaps into place when GNOME animations are disabled. The cursor and desktop use the same projection. The orb ignores clicks. Idle or stale frames restore the view. Calibration, lock and loss of tracking hide it. If you prefer the regular app, quit and relaunch without the environment variable. Disconnecting the glasses hides the overlay. Calls continue until you end them in Jarvis.

## Troubleshooting and removal

- **Waiting for effect or XREAL.** Check Breezy is enabled and the glasses are an extended output. The adapter rejects dummy devices, debug tracking and widescreen mode.
- **Waiting for tracking or calibration.** Hold still for calibration and verify USB data. A video-only adapter can show a desktop without motion data. The companion rejects samples over one second old.
- **Outputs recovering.** A missing screen drops the ready state on the next sample. The companion allows three seconds for the screen to return. Short gaps in tracking preserve that deadline. A new helper requires 1.5 seconds of continuous tracking. After sustained loss, a helper exit or an 18-second startup timeout, it releases only its own helpers. It waits two seconds before the first retry and four before the second, then recounts the missing displays. A new session or 30 seconds at the target screen count restores the retry allowance.
- **Outputs failed.** Verify a 1080p virtual display works in Breezy's own UI first. Check the GNOME session bus, PipeWire and GStreamer support. Existing screens count toward the target. The companion stops its own helpers on failure. Disable and enable it after fixing the cause.
- **Overlay waiting.** Check you launched the updated Jarvis build with the environment variable. If the status says unsupported, disable this extension and check Breezy compatibility. Never change permissions or disable the Shell's version checks to force it.
- **Rollback.** Save open work before changing displays. GNOME may move windows when outputs disappear. Lock or disable releases temporary displays. Loss of tracking allows a five-second reconnection window so a monitor rebuild can finish. A sudden Shell crash can leave Breezy's wrapping and curved-display preferences set. Restore those in Breezy if necessary.

```sh
python3 glasses/setup.py disable
python3 glasses/setup.py uninstall
```

These commands affect only the companion. To change the screen target, remove it and reinstall with the new options, then sign out and in again.

## Integration and test notes

The tested source interface is [Breezy 2.13.1](https://github.com/wheaney/breezy-desktop/tree/5775d63cdedb696171970cec7d69aacb479ce3d9). The extension targets the GNOME versions in its metadata. Private interfaces may change between releases. No Breezy code or driver is installed by these scripts.

- The adapter reads [Breezy's active effect](https://github.com/wheaney/breezy-desktop/blob/5775d63cdedb696171970cec7d69aacb479ce3d9/gnome/src/extension.js#L222-L275) and only the timestamp of its latest IMU sample. Breezy applies rotations, manages the cursor and owns recentering. The adapter does not read USB data or write driver control files.
- The foreground supervisor runs the installed [virtualdisplay helper](https://github.com/wheaney/breezy-desktop/blob/5775d63cdedb696171970cec7d69aacb479ce3d9/ui/src/virtualdisplaymanager.py#L52-L76). Breezy uses Mutter and local PipeWire streams for virtual outputs. No existing desktop is requested for capture. Nothing is sent across the network by this companion. Only child processes it owns are stopped. Temporary helpers are separate from the Breezy UI's saved list.
- Horizontal wrapping and curved mode select Breezy's [textured cylindrical mesh](https://github.com/wheaney/breezy-desktop/blob/5775d63cdedb696171970cec7d69aacb479ce3d9/gnome/src/virtualdisplayeffect.js#L153-L233). This bends the full image. A reversible adjustment to the effects' projection uniforms reserves space after head rotation. No window moves or input grabs are needed. Normal detach restores the original two preferences if you haven't changed them.
- Only a single 256 × 160 RGBA texture and a fixed activity code cross from Jarvis, at most 20 times per second. The latest frame replaces the prior one in a private runtime directory. Same-user processes can access it. It contains no microphone samples, desktop pixels or user messages. The camera, media capture and remote-input paths are independent. The companion does not sample real displays for lighting.
- A directory watch follows atomic frame replacements and combines duplicate notifications. One read can be in flight at a time. A one-second probe catches missed changes. If the watch is unavailable, a 250 ms tracking check also probes the file. A monotonic clock expires stale frames even if the system clock moves back. The companion reapplies the projection if Breezy rebuilds a rendering pipeline while the margin is open.
- Run `node --test glasses/tests/*.test.mjs` and `python3 -m unittest discover -s glasses/tests` without hardware. The process tests use temporary helper programs. In the desktop folder, `npm test` and `npm run build && npm run test:overlay` exercise the desktop and isolated HUD without a call.
- On hardware check readable edge text, pointer alignment, side-to-side head turns, drift after ten minutes, recentering and negotiated refresh. Test two outputs before three if motion is uneven. Check both margins, lock, unplug, reconnect and restoration with unsaved work kept elsewhere.

## Simulated Shell benchmarks

The same Node 24.14 harness ran the extension from `6551c7201878` and the updated source with an in-memory file system, mocked display helpers and a simulated clock. Each file-count row covers one minute of continuous tracking with evenly spaced publications. Checks count file existence and metadata calls. The status and active markers each received 60 writes per minute in both runs.

| Scenario | Before | After |
| --- | ---: | ---: |
| No publisher | 1,200 checks | 60 checks |
| Idle publisher at 1 Hz | 2,400 checks, 60 reads | 120 checks, 60 reads |
| Active publisher at 20 Hz | 2,400 checks, 1,200 reads | 2,400 checks, 1,200 reads |
| Margin opening with a simulated 60 Hz clock | 19 updates in 304 ms | 18 updates in 300 ms |
| Margin opening with a simulated 120 Hz clock | 19 updates in 304 ms | 36 updates in 300 ms |
| First sample after losing a screen | `ready` | `recovering` |
| Six seconds later with a working replacement helper | `failed`, 1 of 3 | `ready`, 3 of 3 |

The idle case used 95% fewer file checks. The animation probe counts margin updates as a 16 ms timer or simulated compositor ticks advance. Actual frame delivery, CPU load, file notification timing and reconnection times require Bazzite and glasses.

From the repository root, run the current probe with `SPATIAL_SHELL_BENCH=1 node --test glasses/tests/shell.test.mjs`. To repeat the baseline from a clone with history, run

```sh
(
  set -eu
  baseline=$(mktemp -d)
  trap 'rm -r "$baseline"' EXIT
  git archive 6551c7201878 package.json glasses/extension | tar -x -C "$baseline"
  mkdir "$baseline/glasses/tests"
  cp glasses/tests/shell.test.mjs "$baseline/glasses/tests/"
  SPATIAL_SHELL_BENCH=1 node --test "$baseline/glasses/tests/shell.test.mjs"
)
```
