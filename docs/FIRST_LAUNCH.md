# Wired Workspace 0.3.0

[Linux x86-64 download](https://github.com/petersillojoseph-jpg/spatial/releases/download/wired-v0.3.0/Wired-Workspace-linux-x64.tar.gz) · [SHA-256](../scripts/wired-v0.3.0.sha256) · [GNOME](../glasses/README.md) · [Plasma 6](../glasses/KDE.md) · [Camera controls](../desktop/README.md#hand-tracking-with-multiple-cameras)

**Hardware trial.** The portable app can prepare Breezy Desktop on a clean Bazzite Wayland session. It reuses existing installations. The automatic installation path still needs a live run on each desktop with XREAL glasses.

## From download to first monitor

1. In **Desktop Mode**, extract the entire download to a local Linux folder. Open **Wired Workspace → Workspace** as your regular user. Keep the hidden `.runtime` folder in place. The app checks your session before offering installation. **Try preview** works without driver setup.
2. Choose **Install & start**. Leave the system terminal open. Workspace checks the downloaded files against pinned SHA-256 values. Enter your password at the terminal's sudo prompt for the XR driver. [Read what changes](SECURITY.md#wired-workspace).
3. Wait for **Ready for sign-in**. Save your work, sign out and sign back in once. Workspace requests automatic reopening for that sign-in. If your desktop blocks autostart, double-click **Workspace** again. Keep the extracted folder in place until setup finishes.
4. Workspace checks the extension or effect and driver, requests XR mode and opens Breezy. Check access there. No purchase is made. Connect the XREAL glasses with **video and USB data**, use standard 2D mode and turn off competing built-in anchoring. Keep a normal monitor available. Extend the desktop at 1920 × 1080, then finish calibration.
5. Use **Monitors** to choose the total, including the glasses. Try two before three. Arrange outputs horizontally in Display Settings. Leave Workspace running on Plasma for reconnects. Open standalone Jarvis separately if desired. Its tasks and voice use your signed-in Codex CLI.

| GNOME Shell 46–51 | KDE Plasma 6 |
| --- | --- |
| ![GNOME first launch](../screenshots/wired/setup/gnome-first.png) | ![Plasma first launch](../screenshots/wired/setup/kde-first.png) |
| Downloads the [Breezy GNOME release](https://github.com/wheaney/breezy-desktop/releases/tag/v2.13.1) with its driver libraries. Stages both GNOME extensions before sign-in. | Builds Breezy 2.13.1 against the host KWin and Qt versions in a temporary Fedora Distrobox using rootless Podman. Downloads can take several minutes. |
| [Sign-in screen](../screenshots/wired/setup/gnome-login.png) | [Compilation screen](../screenshots/wired/setup/kde-running.png) |

These captures show the actual launcher with simulated system responses. The [dependency check](https://github.com/petersillojoseph-jpg/spatial/actions/runs/53313036172) separately fetched and verified the upstream packages and built both Plasma modules in a Fedora 45 container with KWin 6.8.4 and Qt 6.12.1. It did not modify a Bazzite host.

## Recovery and removal

- **Setup guide appears.** Use Bazzite x86-64, GNOME or Plasma 6 on Wayland, a standard home folder and the host desktop session. Gaming Mode, a nested container and Flatpak are unsuitable for installing the host driver. The installer stops for detected Decky XR Gaming conflicts, partial installations, unsafe paths or missing tools. Resolve those through [Breezy's setup notes](https://github.com/wheaney/breezy-desktop#gnome-setup) or its [Plasma Distrobox guide](https://github.com/wheaney/breezy-desktop/wiki/Breezy-KDE-Distrobox-setup).
- **Download interrupted.** Restore connectivity and press **Retry setup**. A second installation cannot start while the first holds the setup lock. If files are already present, inspect the terminal and the upstream installation before continuing. Avoid deleting driver folders by hand.
- **Plasma version mismatch.** Check for Bazzite updates and matching Fedora development packages. Retry when the installed KWin and Qt versions are available. Use the same check if a system update breaks the effect.
- **Waiting after sign-in.** The launcher retries a slow XR driver for up to 24 seconds. Check the extension or Desktop Effects, open Breezy to check access, then press **Check again**. Existing installations can use **Start workspace**.
- **Remove Workspace.** Save work, choose **Stop workspace**, remove the Applications shortcut and, on GNOME, remove the managed companion. If abandoning an unfinished setup, remove the matching “Finish Wired Workspace setup” entry from Autostart. The portable folder can then be removed. Use Breezy's own removal instructions for its software, system USB rules and driver service.

## Hand tracking

In standalone Jarvis, open **Settings → Motion → Camera gestures**. Select up to three views and set **Mirror** for each. Only one camera owns the pointer. If the active view loses a hand during a pinch, the drag cancels. Briefly point in the new view before pinching or opening your palm for voice. This is view switching, without stereo reconstruction. All frames are processed locally. Turn gestures off to release every camera.

| Choose and mirror cameras | Recover a selection in Build |
| --- | --- |
| ![Three camera settings](../screenshots/standalone/cameras/cameras.png) | ![Build camera handoff](../screenshots/standalone/cameras/handoff.png) |

The [18 interaction checks](../screenshots/standalone/cameras/results.json) used simulated cameras, landmarks and voice. The direct fallback passed 17 checks. The standalone Build regression passed 16. The original Blood renderer and Codex voice path remain in place.

### UI frame timing on Apple M3

| Idle scan | Detector calls | Median detection time | UI frame gap p95 | Gaps over 25 ms |
| --- | ---: | ---: | ---: | ---: |
| One camera, previous release | 177 | 17.4 ms | 33.7 ms | 176 |
| One camera, worker | 89 | 23.8 ms | 17.9 ms | 0 |
| Three cameras, direct fallback | 89 | 23.1 ms | 40.3 ms | 89 |
| Three cameras, workers | 88 | 23.6 ms | 16.8 ms | 0 |

The worker path reduced the three-camera 95th-percentile frame gap by **58%** in this run. A single detection took about as long on either path. Idle scans share a limit of 18 samples per second across cameras. When a hand has control, only that view is analysed, at up to 30 samples per second. Lower idle sampling can delay initial acquisition. One frame at a time bounds the processing queue.

[Raw measurements](benchmarks/cameras-m3.json) used the real packaged MediaPipe model in Electron 45.4.1 on macOS arm64. Each run used a two-second warm-up and six seconds of blank 480 × 360 synthetic streams with no hand present. UI gaps come from animation callbacks. They exclude physical camera exposure, USB transfer, display latency and accuracy with moving hands. The historical renderer came from [2285d8c](https://github.com/petersillojoseph-jpg/spatial/commit/2285d8c). The one-camera comparison also changes sampling rate. The three-camera comparison isolates the detector path in the same build.

## Reproduce the checks

At the repository root, run `npm run test:glasses` for installer, launcher and display logic. With Playwright available, `node tests/first-launch.cjs` checks setup states at three window sizes. Run the two manual GitHub workflows for [upstream packages and compilation](../.github/workflows/breezy-check.yml) and the [downloadable Linux archive](../.github/workflows/wired-smoke.yml).

From `desktop` with dependencies installed, run the following in an isolated test session. Set `BUILD_CAPTURE` to a different absolute folder for each run to retain results.

```sh
npm test
npm run build
npm run test:build
npm run test:cameras
npm run test:cameras -- --camera-fallback
npm run test:build -- --measure-detector
npm run benchmark:cameras -- --camera-fallback
npm run benchmark:cameras
```

For the hardware trial, verify a fresh install, one sign-out, first calibration, head turns, pointer transfer and reconnect on both desktops. Try an overlapping view, cover one camera, unplug it mid-selection, then reconnect and suspend. Verify one pointer, no duplicate calls and that turning gestures off releases all cameras. Check USB bandwidth with the glasses connected. Keep a keyboard and mouse available.
