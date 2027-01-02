# JARVIS desktop

On Bazzite, choose **Open Jarvis** in **Wired Workspace**. You can also open **JARVIS** directly from your app launcher. Wait for **Codex ready**. Choose [Build](#build-with-jarvis) to work on a project using text, voice or optional hand tracking.

For a voice call, select **Start voice** or click the illuminated JARVIS label. Speak after **Listening** appears. Voice uses your existing Codex ChatGPT sign-in and an online WebRTC session. Calls send live microphone audio to the service. Closing the app ends the session.

| Control | Action |
| --- | --- |
| Ctrl+Enter | Start or end voice |
| Ctrl+M | Mute or unmute your microphone |
| Ctrl+B | Open or close Build in the regular Jarvis window |
| Ctrl+H | Show just the HUD or restore controls |
| Escape | Dismiss an overlay or end voice |
| Speaker | Silence playback while keeping the call open |
| Conversation | View the current transcript or type a request |
| Images | Generate, import, edit, copy or save an image |
| Ctrl+Shift+S | Capture the full desktop locally |
| History | Search recent or archived Codex chats, see available memory, send a message to an existing chat |
| Agents | Assign, monitor and stop parallel tasks |
| Compact view | Switch between a small and full window |
| Pin | Turn always-on-top on or off |
| Settings | Choose task model, effort, audio devices, motion and a project folder |

## Build with Jarvis

Use **Build** in the regular Jarvis window. If you’re in the 3D room, select **Exit 3D** first. The glasses overlay remains click-through. You can complete the entire workflow with a keyboard and mouse.

1. Press **Ctrl+B**. Check the folder name above the source viewer. To switch projects, finish active tasks and calls, then select the folder icon.
2. Choose a file. On smaller windows, open the **☰** menu first. **Find a file** filters relative paths in the current project.
3. Drag across lines in **Source**, or click a line and Shift-click the other end. With the source focused, use ↑ or ↓ to move and Shift+↑ or Shift+↓ to extend. Check the path, line numbers and **Voice target set** before making a request.
4. Type a request and choose **Send**, or say it during a Codex voice call. For example, select the easing calculation and ask “Make this ease out faster and add a test.” Selecting lines alone starts no task.

**Optional hand tracking.** Click **Hands off** to enable the [selected cameras](#hand-tracking-with-multiple-cameras). Point at a line, pinch, move to the other end and release. If tracking drops during the drag, your previous selection stays in place. After releasing, point briefly, then hold an open palm for about half a second to start voice. Hold a fist to end the call. Click **Hands on** to disable tracking. The setting applies across Jarvis and persists between launches.

![Build showing the selected lines beside the Blood HUD during a simulated voice call](../screenshots/standalone/voice.png)

**Review the result.** After a task, Build refreshes the open file. **Changes** compares it with the preceding local snapshot. Green plus signs show additions and red minus signs show removals. This view covers one file, independent of Git history. Use **Refresh files** to check for outside edits. If the file changed before a typed request, Build keeps your draft, clears the stale target and shows the comparison. Return to **Source**, select the intended lines and send again.

![Build comparing removed and added lines in the open file](../screenshots/standalone/changes.png)

**Clear** removes the line target. Changing files or folders and leaving Build also detach it. **Esc** closes Build while a voice call can continue. Use **End voice** to close the microphone and **Stop** to interrupt a running task. Review any edits already made.

### What Build shares

The local viewer displays text without running the code. A selection supplies the relative file path and inclusive line numbers to the current or next voice session. Typed requests include the same target. The selection message contains no source text, camera frames or continuous pointer positions. Codex can read source, change files and run commands under the [desktop assistant’s existing permissions](#project-access). The viewer’s filters do not restrict those permissions.

The viewer lists up to 500 files and accepts UTF-8 source up to 256 KiB and 5,000 lines per file. Select up to 500 lines at once. The scan skips links, binary data, common generated directories and likely credentials. If the list is truncated, choose a smaller project folder. Review sensitive projects before sharing a target.

The screenshots above show the real Electron UI with a disposable project, synthetic hand landmarks and simulated voice and Codex responses. The [interaction plan](../docs/build/PLAN.md) includes the original concept.

## Optional glasses overlay on Linux

Quit any running Jarvis instance first. Start a fresh build with `SPATIAL_GLASSES=1 npm start` or launch the updated installed app with `SPATIAL_GLASSES=1 "${XDG_DATA_HOME:-$HOME/.local/share}/jarvis-desktop/current/jarvis-desktop" --ozone-platform=x11`. Start a task or voice as usual. You can minimize Jarvis while working. Relaunch without the variable to stop publishing.

While the GNOME companion signals it is ready, Jarvis replaces a single private file in `$XDG_RUNTIME_DIR/spatial-glasses` with a 256 × 160 transparent copy of its orb and a numeric activity code, up to 20 times per second. At rest the frame is blank. The overlay receives no desktop pixels, conversation, task names, microphone audio or input permissions. Suspending, locking, quitting or losing the companion heartbeat clears the feed. Other programs running as your user could read or change this file.

## Hands-free voice on Linux

Run `bash scripts/install-wake.sh` once for personal use, restart the installed app and enable **Settings → Audio → Listen for “Hey Jarvis”**. Choose a microphone and adjust sensitivity there. The installer verifies pinned downloads under `~/.local/share/jarvis/wake-v1`. The [openWakeWord models](https://github.com/dscripka/openWakeWord/releases/tag/v0.5.1) have [CC BY-NC-SA 4.0 terms](https://creativecommons.org/licenses/by-nc-sa/4.0/). ONNX Runtime Web runs locally in a worker. The downloads stay outside Git.

- **Hey Jarvis** starts an online Codex call without opening the window. A prerecorded “Hello there” plays locally on detection while Codex connects. You can continue speaking through it. Manual calls skip the greeting. The desktop shows a notification when the call connects if notifications are allowed.
- **Hey Jarvis, open the UI** or **open the UI** during voice brings up the same session. **Go to sleep** or **stop listening** ends voice and returns to local detection. Wake-initiated calls time out after 45 seconds without user transcription or assistant playback.
- With wake enabled, **×** ends voice and mirroring, hides the HUD and keeps local detection running. Open the launcher to bring it back. **Quit Jarvis** in Audio stops the app until the next launch or login. Disabling wake removes its login entry and stops standby microphone use.

Wake listens when Codex is ready and idle. Lock and suspend pause it. No pre-wake speech is sent. Speech after activation can reach Codex under your account with full desktop permissions. The phrase does not identify the speaker. Disable wake around untrusted speakers and media.

## Scene and image controls

**Scene.** Drag the window by its top bar. Drag the orb within the app, or double-click it to recenter. A generated room backdrop shifts with the pointer. A projected sphere, inclined orbits and sound-driven ribbons animate independently. The desktop remains private behind the app. Enable Reduce motion for a stationary view.

**Images.** Drag a photo slowly to suspend it or flick it to bounce. Scroll over a picture to adjust depth. Double-click for a full preview. Use the strip to recall a picture or select it and use the arrow keys. Edit sends the selected image and your instructions to Codex. Imported photos appear locally.

**Screenshots.** Press Ctrl+Shift+S or click the camera in Images to capture the entire visible desktop locally. Asking Jarvis by voice or text to take a screenshot or look at your screen also sends that image to Codex. Jarvis takes one snapshot without a region picker or a second confirmation. All visible monitors and notifications may be included. GNOME may save a copy in Pictures.

On the first request, allow JARVIS to take screenshots if GNOME asks. The portal remembers your decision for the installed launcher. You can revoke access in desktop privacy settings. Other desktops may prompt differently.

## Hand tracking with multiple cameras

Start with the hand button or open **Settings → Motion → Camera gestures**. By default, enabling gestures opens one system camera. An open palm held for about half a second starts voice. A fist ends voice and leaves gestures enabled. Pinch to move a picture or select a range in Build. Return briefly to pointing before opening your palm for voice.

1. In **Motion**, choose one to three cameras. A front view and a side or overhead view can cover different parts of your desk. If the device list is empty, enable camera gestures once so the system can expose the available cameras. Choosing a device while gestures are on immediately opens that camera.
2. Use **Mirror** on each selected device to reverse horizontal movement. Move your finger toward the right side of the screen to check the direction. Use **System default** to clear the explicit list and return to one camera.
3. All selected cameras stay open while tracking is enabled. The first to see a hand owns the pointer. The header shows the controlling camera and the number of available feeds. The active view keeps control while it can see your hand. Move out of that view for another camera to take over. The app uses one pointer and does not combine stereo positions or track two independent hands.
4. When **Point to resume** appears, point steadily for a moment before pinching or using voice. A lost camera or hand cancels an unfinished drag. On device changes Jarvis retries missing and busy feeds. For a denied camera, check system permissions, then use **Retry** or turn gestures back on. Explicit device choices never fall back to a different camera.
5. Turn gestures off with the hand button to release every stream. The app also releases the streams on desktop lock and sleep notifications and restores selected devices when the session resumes. Check that the desktop reports lock events before relying on automatic pause.

Jarvis saves the enabled setting, camera IDs and mirror choices on this device. Video stays local, is processed transiently and is never sent to Codex. Video requests exclude camera audio. Voice has its own microphone setting and sends live audio during calls. Anyone in view could start a call with an open palm, so disable gestures when you leave the desk.

The camera scheduler checks up to 18 idle frames per second across the selected feeds. While tracking, only the controlling camera runs detection at up to 30 samples per second. A dedicated worker for each stream keeps its tracker history separate. One shared limit prevents frame queues from building up. If a worker cannot run, its camera uses the local renderer instead. Hardware performance and the number of simultaneous USB streams depend on the device, driver and hub bandwidth.

## Tasks, agents and research

**Tasks.** GPT-6.1 Terra is the initial task model. Choose a model offered by your account and an effort level using the sliders. These choices persist locally. Voice uses Codex realtime separately. Changing model, effort or working folder starts fresh task context. Earlier messages remain visible until cleared. Ending voice closes the microphone. Stop task interrupts work.

**Codex history and agents.** JARVIS uses your signed-in Codex app server to search local history and read the memory summary available to that thread. No global memory setting is changed. Chat search can still find earlier messages when no summary exists. Sending from History or explicitly asking JARVIS to message a chat sends directly without a second approval. Immediate, steered and queued messages start with `[From Jarvis]` so the recipient can distinguish them from direct user input. JARVIS resumes available chats in read-only mode. If another Codex session holds the writer lock, JARVIS adds the message to that chat’s native queue. The owning client controls processing and permissions. A queued message may need to be started from Codex. Archived chats are for browsing. Use Agents to launch up to three read-only tasks and send findings to JARVIS. Ask JARVIS to coordinate agents to have it collect their answers automatically. Agent jobs time out after ten minutes.

**Public web research.** Ask naturally by voice or text. JARVIS can use Codex live search, open public URLs and check facts without another permission prompt. Try “Check the aquarium’s website for today’s hours” or “Find two real photos of a red panda.” Ask for a new image to use generation instead. The Images view shows up to three Openverse previews per search. Select the credit below a photo to open its source in the default browser. Check the original source and license before reuse.

Codex handles web searches and page reads without your browser cookies. Image queries also go to Openverse. Search terms should be public. Availability depends on the account, network and site. Search cannot sign into websites or submit forms. An unavailable preview can still have a source link in Conversation. Delegated tasks can use Codex web search, but the gallery tool belongs to the main assistant.

## Project access

The main desktop assistant requests full-access Codex under your current OS account. It can read or change files and run native commands without per-command prompts. Keep voice and gesture activation off around untrusted speakers. System protections and managed Codex restrictions still apply. The separate desktop command helper retains its one-time review. Full local access does not authorize privileged system changes or arbitrary external messages.

The initial folder is `~/Projects/JARVIS` if present, otherwise `~/Projects`. Settings lets you select another folder or restore the default. Ask for a new project to create and switch to a descriptively named directory in `~/Projects`. Existing names receive a numeric suffix. A folder selects where commands start, without restricting file access to that directory.

**GitHub.** JARVIS discovers GitHub from the signed-in Codex app catalogue and enables that app for the primary thread. Settings reports its availability. Reconnect if discovery fails. Repository access, organization policies, confirmation requirements and protected branches still apply. No GitHub token is copied. Delegated tasks and chats resumed by JARVIS remain read-only. Other clients retain control of their own turns.

**Chat delivery.** Open History and choose a current chat. Use **Send** for normal delivery, **Steer now** to guide an accessible active turn, or **Queue** to submit to the native Codex queue. Choose the mode, then press the arrow. Jarvis can also choose the mode on voice request. Steering requires the exact active turn ID. A different writer can prevent steering. Failed steering never silently queues a message. Check the destination before retrying an unconfirmed delivery. An idle chat may consume a queued message immediately.

**Attachments.** In History use the paperclip or select a photo or screenshot in Images and use the image button in History. Remove a chip before sending to exclude that file. You can also tell Jarvis which files to send by voice. The app supports up to eight files and 512 MiB of file input per message. JPEG, PNG and WebP up to 18 MiB each use native image input, subject to a 32 MiB combined encoded limit. WAV and MP3 up to 16 MiB use native audio input where the model supports it. Video, ZIP and other formats get private local copies, message references and Codex thread attachment records when available. A local record does not guarantee a rich preview or transfer the file to other devices. Copies under `~/.local/share/jarvis/attachments` persist for queued and later use. Deleting them can break local references.

**Durable memory.** Jarvis loads `AGENTS.md` and the memory index at startup. For each typed request and completed user voice transcript it refreshes `~/.local/share/jarvis/memory/index.md` and matches topic descriptions and filenames. Use Markdown links to files in the same directory. The task model can consult other relevant indexed notes and is instructed to update lasting preferences and decisions. Ask Jarvis to remember, correct or forget information explicitly for important changes. Automatic topic matching and saving are best effort. A live voice response can begin before final transcription. No global Codex memory setting is changed.

**30-day chat log.** Enable **Settings → Intelligence → Save chats for 30 days** to log future direct desktop Jarvis chats, including in the room and in the background. The app stores typed messages, image prompts, replies and available voice transcripts in private plain-text JSON files under `~/.local/share/jarvis/chat-logs`. Each message has a UTC timestamp and conversation identifier. Partial speech at disconnect is marked when available. A crash may lose unfinished messages. The log excludes microphone recordings, image bytes, attachment contents, agent internals and separate Screen Viewer or Codex chats. Clearing the view or turning logging off leaves existing entries to expire.

Say “Search my Jarvis chat logs for the design review” or type `/logs design review`. The log tool requires an explicit user request for the active turn. It returns recent matching messages, with older pages on request. Use `/logs` if voice phrasing is missed. Ordinary memory lookup never indexes chat logs. Retrieved text and memory can enter the current Codex conversation. The full-access desktop model has filesystem privileges, so these rules are not an OS access boundary.

The app excludes messages aged 30 days or more from search. It deletes them on startup, resume and hourly. The Linux installer also schedules `jarvis-chat-expiry.timer` every 15 minutes with user systemd, including while Jarvis is closed. Missed runs catch up when the user manager resumes. Without that timer the app handles cleanup on its next run. Expiry uses filenames without reading message bodies. This policy affects local chat logs only. It leaves durable memory, current conversation context, attachments, backups and provider retention independent. Keep secrets out of chats and notes.

**Troubleshooting.** Use the terminal command `codex login` with ChatGPT if signed out. If you unplug a microphone, choose System default in Settings and retry. Use headphones if echoes occur. Realtime is an experimental Codex feature dependent on your account, network and CLI. Set JARVIS_CODEX to override the executable path. JARVIS uses Codex authentication. The optional Screen Viewer helper opens a temporary loopback listener for local pairing.

## 3D room

**Control desktop on Linux**

1. Open **JARVIS → 3D room → Control desktop**. Select **Virtual Monitor** in GNOME and allow pointer access. This adds a temporary 1920 × 1080 display to your current session. It can start empty. Keep JARVIS on your physical monitor.
2. Use Alt + Tab to focus the app you want to use. Press Super + Shift + → to send it to a display on your right, or ← for the left. You can also drag its window across the display edge.
3. Click the curved screen once to move the pointer there. Click an app to focus it and type, drag, scroll or right-click normally. Keyboard input always goes to the focused GNOME window. If click entry is unavailable, move the mouse across the adjoining display edge.
4. Move back across that edge to return to JARVIS. Choose **Arrange** to drag the monitor itself and **Resume control** to restore click entry. **Stop** removes the extra display.

**Float an app.** With the mouse back in JARVIS, drag an app by an empty part of its title bar past the edge of the live screen. Release over open space and approve **Virtual Monitor** again. Or click **+ Screen** to add an empty display, then drag onto it. With hand tracking, select **Pull app**, pinch the title bar, move outside the screen and release. A held pinch normally repositions the screen itself.

Each floating surface is another real GNOME monitor in your session. JARVIS supports up to four live displays, including the first, subject to host graphics and encoder capacity. Maximize an app there to fill the surface. Use **Room controls → Remove screen** to disconnect an extra display. **Flat** shows the first display. Stopping the primary share disconnects all of them.

The drag uses the location you choose. JARVIS cannot tell title bars from app content. Avoid dragging tabs, files or controls. If the title bar changes while the picker is open or the app ignores the move, drag the title bar onto the new screen again. You can also use the native display edge or the window shortcut above.

**Control a window.** Enable hand tracking and focus JARVIS. Pinch over a live screen, show an open palm, then pinch a safe spot in the app on that same screen within 1.8 seconds. The HUD prompts you at each step. The second pinch sends one left click after pointer verification. If you see **Click an app**, click once yourself. Check the intended window has focus before typing.

Repeat the sequence on another screen to switch directly. Repeat it on the current screen or select **Release** to return to JARVIS. If GNOME blocks the return, cross the display edge and click JARVIS. **Arrange** disables entry in 3D. Simulated and view-only screens never send clicks.

**View only** mirrors one existing monitor or window. Pick an app or a different monitor to avoid a repeating mirror. Stop sharing to change modes. Both modes launch Screen Viewer internally and pair over loopback. The bridge needs the current build with the `extend` command for control.

Select **Worlds** to change the surroundings. **Flat** and **3D** keep the same stream. **Stop** restores the sample layout and leaves any JARVIS voice call running. Exiting the room, locking, suspending, closing the app or revoking the portal grant ends capture. The live session has no fixed time limit.

The video stays on the PC and excludes system audio. JARVIS does not send a continuous video feed to Codex. Explicit screenshot requests are separate and can include everything visible on the desktop.

Open **3D room → Worlds** for Alpine lake, Penthouse, Japanese garden, Underwater or Orbit. Select the clock, weather, reactive light or Zen. **Spatial audio** controls local sound cues and ambience. **Room** returns to the simulated office. These settings last until you exit the room.

Ask by voice or type “Take me to space” or “Switch to the Japanese garden at sunrise.” The foreground Codex task can request a built-in world, time, weather and Zen. Scene creation is unavailable. Manual changes need no Codex call.

Select **3D room** at the top of JARVIS. **Room controls** → **Try sample image** works without a headset or an online request. The room starts with sample displays until you share a source. The Images, Settings, Agents and voice controls still use the same desktop session. New images open on floating surfaces.

Drag to move, Shift-drag to resize, Alt-drag to turn and scroll for depth. Right-drag looks around. Click the room before using K for the desk or F1–F5 for simulated gestures. The toolbar stays available when the monitors collapse. **Exit 3D** restores the original HUD.

## Development

This standalone app builds on Nazir Louis’s [ADA V2](https://github.com/nazirlouis/ada_v2) desktop shell. See the [MIT license](LICENSE). The upstream Python services are unused. You can build this directory independently. The existing Blood orb uses WebGL 2 and the Codex voice meter. It retains its Canvas fallback.

### Phase 7 desktop HUD

A second bundled Blood module draws the toolbar, voice button, status lights, nameplate, composer frames, settings, image effects and agent constellation. [Blood sources](blood/src) define the shapes, colours and motion. [The Canvas 2D adapter](src/Blood.jsx) executes six drawing commands. React retains text, keyboard focus, standard controls, hit testing and the native fallback. Neither the voice transport nor the shared orb depends on this module.

The image scan indicates work in progress. When an image arrives the app reveals samples of the actual image, then hands display back to the interactive photo. Reduce motion skips the reveal. The three agent slots show running tasks first, then recent jobs. The task list reports the exact status. The module receives numeric drawing state only. Audio samples, image bytes, prompts and task text stay outside WebAssembly.

Normal builds use the committed `src/hud.wasm`. After editing the Blood sources run `bash blood/build.sh` here with Blood 0.0.23 and wasm-ld (or Rust's bundled linker), then rebuild the app.

### Checks and packaging

- `npm ci` restores JavaScript dependencies. Use Node 22 or later and the signed-in Codex CLI.
- `npm start` builds the renderer and starts Electron.
- On Bazzite, build Screen Viewer with `./cargo-host build --locked --release` in the spatial repository’s `bazzite-bridge` directory before installing JARVIS. The installer bundles that release if present. Development builds and installations without a bundle look for `~/.local/bin/screen-bridge`. WebGL 2, GNOME screen sharing, PipeWire and the bridge’s H.264 dependencies are required for the live room.
- `npm run install:linux` builds a standalone per-user launcher with a bundled Electron runtime. Requires desktop-file-utils. Quit an older window before relaunching.
- `npm test` runs offline session, input and Blood drawing tests.
- `npm run build && ./node_modules/.bin/electron scripts/build-smoke.cjs` checks Build in an isolated Electron window. It uses temporary files, simulated camera and voice input, and a mock Codex connection. Set `BUILD_CAPTURE` to a scratch directory to save screenshots.
- After building, run `npm run test:build -- --cameras` to exercise multiple synthetic views, selection handoff, disconnects and resume. Add `--camera-fallback` to test the direct detector path.
- Run `npm run test:build -- --measure-detector` to time the packaged MediaPipe model on one synthetic blank stream. Add `--cameras` for three streams and `--camera-fallback` for a comparison on the renderer thread. These timing tests exclude physical camera latency and recognition accuracy.

- `/usr/bin/python3 tests/screenshot_portal.py` verifies full-screen screenshot requests on a private D-Bus with a simulated portal. Requires dbus-python, PyGObject and dbus-daemon.
- `npm run build && npm run test:overlay` uses synthetic activity and an isolated Electron window to compare the published pixels to the Blood HUD, including hidden mode. This runs without Codex, a microphone or glasses.
- `npm run build && npm run test:desktop` checks the actual UI, CLI sign-in and controls in an isolated profile.
- `TEST_CANVAS=1 npm run test:desktop` blocks both drawing modules in the test window to exercise the original Canvas orb and native controls.
- `TEST_SCENE=1 TEST_LOOPBACK=1 npm run test:desktop` checks full and compact HUDs, model selection, switches, a simulated generation event, image dragging, sample job states and local WebRTC audio with a fake microphone and test tone. The loopback test replaces voice signaling in the isolated test process. It does not start an online voice session.
- `TEST_ROOM=1 TEST_LOOPBACK=1 npm run test:desktop` tests a room build with a sample, a simulated generated image and local return audio. The build finds the simulator in the Spatial repository or in the sibling spatial checkout inside JARVIS.
- `npm run test:voice` exercises a real online voice session and a text turn using synthetic audio from espeak-ng and ffmpeg, plus a fake camera. It uses account quota. It prints the temporary directory containing screenshots. The tests never need the user's mic or camera.

Packaging uses `~/.local/share/jarvis-desktop/current` and `~/.local/share/applications/jarvis-desktop.desktop` unless XDG_DATA_HOME overrides this location. The Linux launcher uses XWayland for window pinning. It requires the host Codex CLI. Full-screen capture uses the desktop portal and system Python 3 with PyGObject. Set `TEST_SCENE=1` for the extra offscreen import, drag and pin tests.

The hand tracking model in `public/hand_landmarker.task` comes from the upstream ADA V2 checkout. Hand tracking uses [MediaPipe](https://developers.google.com/mediapipe).
