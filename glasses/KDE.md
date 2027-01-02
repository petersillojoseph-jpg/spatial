# Bazzite with Plasma 6 and Wayland

This adapter asks stock Breezy Desktop to add 1080p displays through KWin. A three-screen workspace includes the wired XREAL display and two virtual outputs. The laptop panel and unrelated external displays do not count. Jarvis can also appear in a small click-through desktop window. Breezy and KWin control its final appearance in the glasses.

## First connection

1. [Download Wired Workspace for Linux x64](https://github.com/petersillojoseph-jpg/spatial/releases/download/wired-v0.3.0/Wired-Workspace-linux-x64.tar.gz). In Desktop Mode on Plasma 6 Wayland, extract the full folder and double-click **Workspace**. Choose **Install & start** if prompted. The [first-launch installer](../docs/FIRST_LAUNCH.md) matches your KWin and Qt versions in a temporary Fedora Distrobox. Authorize the driver in the terminal, then sign out and back in once. Existing installations skip setup.
2. Check Breezy Desktop in KDE’s Desktop Effects and open its settings if needed with the application launcher or `kcmshell6 breezy_desktop_config`. Check access and XR, curvature and spacing. For manual installation see the [Distrobox guide](https://github.com/wheaney/breezy-desktop/wiki/Breezy-KDE-Distrobox-setup) and [Decky conflict notes](https://github.com/wheaney/breezy-desktop#kde-plasma-setup).
3. Connect the glasses with USB data and video. Disable the glasses' own anchoring. Choose **No action** at the initial display prompt and check that the glasses are a separate 1920 × 1080 display in KDE Display Configuration. Finish calibration.
4. In Workspace choose two or three monitors and press **Start workspace** if needed. Keep the launcher open for automatic setup after a reconnect. **Stop workspace** stops automatic setup and leaves existing outputs in place.
5. Arrange the displays in KDE. Use a physical keyboard and mouse. Verify head turns, readable text and cursor position before using the workspace for extended sessions.

The host needs Python 3 at `/usr/bin/python3`, `busctl`, `kscreen-doctor`, a user session bus and access to the necessary connector and USB metadata. No GNOME companion is installed on Plasma.

## Optional desktop Jarvis

Choose **Overlay** and **Compact** or **Roomy**, then **Open Jarvis**. Fully quit an existing Jarvis instance before relaunching. Use the [existing signed-in Codex CLI](../desktop/README.md) for calls and tasks. Read the [permissions and privacy notes](../docs/SECURITY.md) before use. The desktop overlay defaults to **Off**.

The launcher needs XWayland with a usable `DISPLAY` and `/usr/bin/gdbus` to verify KDE's screensaver state. It starts the optional window with `WORKSPACE_DESKTOP_HUD=1` and `--ozone-platform=x11`. If lock state is unavailable, the window stays hidden. Choose **Off** for standalone Jarvis when XWayland is unavailable.

During a task or voice activity, a transparent, non-focusable window shows the original orb and status near the right edge of the display containing the pointer. It ignores clicks and leaves the desktop at full size. The window hides on idle, Off, lock, suspend or 2.5 seconds without a frame. It can also appear on a normal monitor. KWin decides stacking, capture and placement in XR, so visibility in the glasses and fullscreen apps still needs a hardware check. This path has no reserved Side strip. End calls in Jarvis even after disconnecting or stopping automatic setup.

## Commands from source

From the project root in the host session, run the read-only check and then request the desired count.

```sh
python3 glasses/kde.py check --screens 3
python3 glasses/kde.py start --screens 3
```

Use `--screens 1` or `--screens 2` for a smaller target. Check again after reconnecting and rerun Start to fill a gap. Each command exits after one bounded operation. A lower target leaves existing displays alone. Arrange the outputs in KDE and move windows with your keyboard and mouse.

## Reading the result

- **ready** means KWin reports an active Breezy effect and KDE confirms the requested number of independent outputs. Verify the image and head tracking in the glasses. The adapter sees no pose samples.
- **waiting** includes unplugged glasses, inactive XR, a locked desktop or an unsettled monitor list. A true `canStart` means all checks passed and more displays are needed.
- **blocked** means this session or the installed components failed a check. Use the JSON message for the next step. The host needs `busctl`, `kscreen-doctor` and read access to the connector and USB metadata in sysfs.

Save your work before removing displays. To remove an output, use the stock Breezy settings panel. By default, [Breezy removes its virtual outputs on deactivation](https://github.com/wheaney/breezy-desktop/blob/5775d63cdedb696171970cec7d69aacb479ce3d9/kwin/src/breezydesktopeffect.cpp#L346-L375). Start never removes screens or rewrites this preference.

## What the check verifies

The adapter matches [Breezy's XREAL display names](https://github.com/wheaney/breezy-desktop/blob/5775d63cdedb696171970cec7d69aacb479ce3d9/kwin/src/qml/main.qml#L11-L39) to the physical connector's EDID and checks [XREAL driver USB IDs](https://github.com/wheaney/XRLinuxDriver/blob/a1fc5e12b0a71d288c5406c5aaeae98ef3f6c38d/src/devices/xreal.c#L53-L69). Ambiguous, unavailable or unrecognized hardware is left alone. Only status and counts are returned. No identifiers are saved.

KWin exposes [active effects](https://github.com/KDE/kwin/blob/master/src/org.kde.kwin.Effects.xml). The [Breezy settings module](https://github.com/wheaney/breezy-desktop/blob/5775d63cdedb696171970cec7d69aacb479ce3d9/kwin/src/kcm/breezydesktopeffectkcm.cpp#L685-L715) calls the [KWin D-Bus adapter](https://github.com/wheaney/breezy-desktop/blob/5775d63cdedb696171970cec7d69aacb479ce3d9/kwin/src/breezydesktopeffect.cpp#L38-L67). This tool uses the same ListVirtualDisplays and AddVirtualDisplay methods. It compares their IDs against [KScreen's enabled outputs](https://github.com/KDE/libkscreen/blob/Plasma/6.4/src/configserializer.cpp#L63-L85) after each addition. A timeout, disconnect or inconsistent count prevents further additions. If those interfaces change, use Breezy's own controls.

A local offscreen Electron check verified a known RGBA pixel and status in the isolated HUD. Mocked window tests covered pointer-display changes, click-through configuration, private settings, lock and timeout. Run `node --test desktop/tests/desktop-hud.test.cjs` to repeat them.

Run `python3 -m unittest discover -s glasses/tests -p test_kde.py` to exercise simulated host data. Tests use stand-in device metadata and command responses. KWin rendering, actual display creation, USB detection and reconnect behavior still need testing on physical Bazzite hardware.
