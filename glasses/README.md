# Wired XREAL workspace on Bazzite

[Download Wired Workspace for Linux x64](https://github.com/petersillojoseph-jpg/spatial/releases/download/wired-v0.3.0/Wired-Workspace-linux-x64.tar.gz). Extract the entire archive, open **Wired Workspace** and double-click **Workspace**. Choose **Install & start** if offered. The [first-launch guide](../docs/FIRST_LAUNCH.md) explains the driver prompt, sign-in and automatic resume. Keep the extracted files together. The portable app includes the launcher and Jarvis. Codex CLI is separate.

Use Bazzite **Desktop Mode on Wayland**. The launcher detects your session. This page covers GNOME. For **KDE Plasma 6**, use the [KWin setup and desktop overlay guide](KDE.md). Gaming Mode is unsupported. The [Mac preview](../docs/MAC_PREVIEW.md) runs independently.

| Capability | GNOME | Plasma 6 |
| --- | --- | --- |
| Add missing displays | Temporary Breezy helpers | Breezy's KWin interface |
| Curvature | Workspace switch or Breezy | Breezy settings |
| Jarvis beside the screen | Side | Unavailable |
| Jarvis over the screen | Click-through layer on the XR output | Optional XWayland desktop window |
| Stop workspace | Releases the companion's temporary outputs | Stops automatic setup and leaves displays in Breezy |

**Hardware testing is pending.** Local checks used simulated Shell and display responses, real disposable helper processes and an offscreen Electron HUD. A ready status cannot verify optical comfort, tracking accuracy or frame delivery through the glasses. The [upstream driver notes](https://github.com/wheaney/XRLinuxDriver/blob/a1fc5e12b0a71d288c5406c5aaeae98ef3f6c38d/README.md#L28) flag the xbx a01+ for further testing and tuning.

## First GNOME connection

1. Use your regular desktop account with [Breezy Desktop for GNOME](https://github.com/wheaney/breezy-desktop#gnome-setup), its driver and active access. The host needs GNOME Shell 46–51, `gnome-extensions`, `/usr/bin/python3`, the desktop session bus, PipeWire, GStreamer and Breezy's `virtualdisplay` helper. Use the bundled installer on a clean host or the upstream guide for manual setup. Breezy manages trial and licence access.
2. Connect the glasses with **video and USB data**. Choose **Join** in GNOME Displays and standard 2D mode on the glasses. Disable any competing built-in anchoring. Keep a regular display available during setup.
3. If setup did not already enable the Breezy extension, enable it in GNOME Extensions or use **Setup & shortcuts → Enable installed Breezy extension**. Turn on XR and complete calibration in Breezy. Check that content stays in place as you turn your head.
4. In Workspace choose **Monitors** and **Start workspace**. The first run installs the companion under your user account. If GNOME needs to discover the extension or reload updated code, save your work, sign out and back in once, then open Workspace again. The launcher never signs you out. It can stage the companion in the same login cycle as an installed but disabled Breezy extension.
5. Start with two displays and verify text, cursor alignment and comfortable motion before trying three. The count includes the glasses. A target of three adds up to two independent virtual desktops at 1920 × 1080 and 60 Hz. Your glasses can use a different refresh rate. Arrange the outputs horizontally and move app windows with your keyboard and mouse. The reviewed Breezy defaults for recenter and cursor-to-focused-display are **Ctrl+Super+Space** and **Ctrl+Super+period**.

The companion waits for fresh tracking and reuses existing outputs on reconnect. Switching the monitor count can temporarily release its own helpers while it recounts the deficit. Save open work before changing the layout. **Curved display** requests horizontal cylindrical wrapping. Turning it off releases that request and restores the previous Breezy preferences where possible. Workspace remembers your choices and whether to resume when you open it again.

## Jarvis placement

Choose **Open Jarvis** separately. Fully quit any earlier Jarvis instance first. Voice and tasks require your signed-in Codex CLI and use the existing desktop permissions. Read the [desktop guide](../desktop/README.md) and [security notes](../docs/SECURITY.md) before use. Opening the workspace never starts a call. The regular Jarvis window can be minimized.

- **Side** is the GNOME default. It reserves the right 10% in Compact or 20% in Roomy. The cursor and desktop share a left-anchored projection.
- **Overlay** shows the same Blood orb and status on a dark, click-through backdrop over the right edge. At full size, the desktop and cursor keep their original projection. Compact and Roomy control the size of the layer.
- **Off** removes the additional HUD and stops requesting frames. The regular Jarvis app remains available.

Switch placement during activity. The GNOME transition follows the compositor clock over 300 ms and respects reduced motion. Idle, stale frames, calibration, lock or loss of tracking remove the layer. Disconnecting the glasses or turning the overlay off leaves calls running. End a call in Jarvis.

## GNOME commands from source

Run as your desktop user from the repository root. The portable launcher already performs these steps.

```sh
python3 glasses/setup.py prepare --screens 3 --placement side --margin compact
python3 glasses/setup.py status --json
```

`prepare` checks the host, installs or refreshes only a recognized managed directory and enables the companion when possible. Its JSON response reports `enabled`, `login` or `blocked` with a message. Follow the login instruction once if needed, then repeat the same command. The script leaves unfamiliar directories alone and keeps the previous installation during replacement so it can roll back on failure.

To change preferences during the session, supply the complete set. Omitted values return to the defaults of three screens, Side, Compact and curvature enabled.

```sh
python3 glasses/setup.py configure --screens 2 --placement overlay --margin roomy --keep-curve
```

`configure` atomically writes `$XDG_RUNTIME_DIR/spatial-glasses/preferences.json`. The companion picks it up on its next settings check, normally within one second. Use `--placement off` or the older `--no-overlay` for displays only. `--keep-curve` leaves curvature to Breezy. To persist new installation defaults use `prepare` again. Separate `check`, `install --dry-run`, `install` and `enable` commands remain available.

`status` prints a readable report. Add `--json` for the version 2 report with phase, actual and target counts, output state and placement. The command succeeds only while tracking with enough screens in `ready` or `existing` state. Refresh Hz describes the negotiated target mode. Counts and mode may be absent while waiting.

For an optional Jarvis launch from source, use Node 22.12+ and your normal Codex account.

```sh
cd desktop
npm ci
SPATIAL_GLASSES=1 npm start
```

## Troubleshooting and removal

- **Waiting for effect or XREAL.** Check Breezy is enabled and the glasses are an extended output. The adapter rejects dummy devices, debug tracking and widescreen mode.
- **Waiting for tracking or calibration.** Hold still for calibration and verify USB data. A video-only adapter can show a desktop without motion data. The companion rejects samples over one second old.
- **Outputs recovering.** A missing screen drops the ready state on the next sample. The companion allows three seconds for the screen to return. Short gaps in tracking preserve that deadline. A new helper requires 1.5 seconds of continuous tracking. After sustained loss, a helper exit or an 18-second startup timeout, it releases only its own helpers. It waits two seconds before the first retry and four before the second, then recounts the missing displays. A new session or 30 seconds at the target screen count restores the retry allowance.
- **Outputs failed.** Verify a 1080p virtual display works in Breezy's own UI first. Check the GNOME session bus, PipeWire and GStreamer support. Existing screens count toward the target. The companion stops its own helpers on failure. Disable and enable it after fixing the cause.
- **Overlay waiting.** Fully quit Jarvis and use **Open Jarvis** or the source command above. If the status says unsupported, disable this extension and check Breezy compatibility. Never change permissions or disable the Shell's version checks to force it.
- **Rollback.** Save open work before changing displays. GNOME may move windows when outputs disappear. Lock or disable releases temporary displays. Loss of tracking allows a five-second reconnection window so a monitor rebuild can finish. A sudden Shell crash can leave Breezy's wrapping and curved-display preferences set. Restore those in Breezy if necessary.

```sh
python3 glasses/setup.py disable
python3 glasses/setup.py uninstall
```

The launcher also offers **Stop workspace** and **Remove workspace companion** under **Setup & shortcuts**. These affect the GNOME companion only. Remove the optional Applications shortcut separately before moving or deleting the portable folder.

## Integration and test notes

The tested source interface is [Breezy 2.13.1](https://github.com/wheaney/breezy-desktop/tree/5775d63cdedb696171970cec7d69aacb479ce3d9). The extension targets the GNOME versions in its metadata. Private interfaces may change between releases. The companion commands leave Breezy and the driver alone. The separate first-launch installer runs the upstream setup when requested.

- The adapter reads [Breezy's active effect](https://github.com/wheaney/breezy-desktop/blob/5775d63cdedb696171970cec7d69aacb479ce3d9/gnome/src/extension.js#L222-L275) and only the timestamp of its latest IMU sample. Breezy applies rotations, manages the cursor and owns recentering. The adapter does not read USB data or write driver control files.
- The foreground supervisor runs the installed [virtualdisplay helper](https://github.com/wheaney/breezy-desktop/blob/5775d63cdedb696171970cec7d69aacb479ce3d9/ui/src/virtualdisplaymanager.py#L52-L76). Breezy uses Mutter and local PipeWire streams for virtual outputs. No existing desktop is requested for capture. Nothing is sent across the network by this companion. Only child processes it owns are stopped. Temporary helpers are separate from the Breezy UI's saved list.
- Horizontal wrapping and curved mode select Breezy's [textured cylindrical mesh](https://github.com/wheaney/breezy-desktop/blob/5775d63cdedb696171970cec7d69aacb479ce3d9/gnome/src/virtualdisplayeffect.js#L153-L233). This bends the full image. In Side mode, a reversible adjustment to the projection uniforms reserves space after head rotation. No window moves or input grabs are needed. Normal detach restores the original two preferences if you haven't changed them.
- Only a single 256 × 160 RGBA texture and a fixed activity code cross from Jarvis, at most 20 times per second. The latest frame replaces the prior one in a private runtime directory. Same-user processes can access it. It contains no microphone samples, desktop pixels or user messages. The camera, media capture and remote-input paths are independent. The companion does not sample real displays for lighting.
- A directory watch follows atomic frame replacements and combines duplicate notifications. One read can be in flight at a time. A one-second probe catches missed changes. If the watch is unavailable, a 250 ms tracking check also probes the file. A monotonic clock expires stale frames even if the system clock moves back. The companion reapplies the projection if Breezy rebuilds a rendering pipeline while the margin is open.
- Run `node --test glasses/tests/*.test.mjs` and `python3 -m unittest discover -s glasses/tests` without hardware. The process tests use temporary helper programs. In the desktop folder, `npm test` and `npm run build && npm run test:overlay` exercise the desktop and isolated HUD without a call.
- On hardware check readable edge text, pointer alignment, side-to-side head turns, drift after ten minutes, recentering and negotiated refresh. Test two outputs before three if motion is uneven. Check both margins, lock, unplug, reconnect and restoration with unsaved work kept elsewhere.

## Simulated Shell benchmarks

The same Node 24.14 harness ran the extension from `6551c7201878` and the updated source with an in-memory file system, mocked display helpers and a simulated clock. Each file-count row covers one minute of continuous tracking with evenly spaced publications. Checks count orb file existence and metadata calls. The separate preferences check runs about once per second and after a settings change. The status and active markers each received 60 writes per minute in both runs.

| Scenario | Before | After |
| --- | ---: | ---: |
| No publisher | 1,200 checks | 60 checks |
| Idle publisher at 1 Hz | 2,400 checks, 60 reads | 120 checks, 60 reads |
| Active publisher at 20 Hz | 2,400 checks, 1,200 reads | 2,400 checks, 1,200 reads |
| Margin opening with a simulated 60 Hz clock | 19 updates in 304 ms | 18 updates in 300 ms |
| Margin opening with a simulated 120 Hz clock | 19 updates in 304 ms | 36 updates in 300 ms |
| First sample after losing a screen | `ready` | `recovering` |
| Six seconds later with a working replacement helper | `failed`, 1 of 3 | `ready`, 3 of 3 |

The idle case used 95% fewer orb file checks. The animation probe counts margin updates as a 16 ms timer or simulated compositor ticks advance. Actual frame delivery, CPU load, file notification timing and reconnection times require Bazzite and glasses.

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
