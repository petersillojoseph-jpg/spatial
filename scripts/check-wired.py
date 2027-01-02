#!/usr/bin/env python3
"""Verify a freshly packaged portable build with Python 3.12+.

For a Linux runner with an isolated X server:
    dbus-run-session -- xvfb-run -a python3 scripts/check-wired.py --launch --capture build/linux-shots
"""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import platform
import re
import signal
import subprocess
import tarfile
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "build/Wired-Workspace-linux-x64.tar.gz"
TOP = "Wired Workspace"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def extract(folder):
    with ARCHIVE.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    require(ARCHIVE.with_suffix(".gz.sha256").read_text() == f"{digest}  {ARCHIVE.name}\n",
            "Checksum mismatch")
    seen = set()
    with tarfile.open(ARCHIVE, "r:gz") as tar:
        for member in tar:
            name = member.name
            path = PurePosixPath(name)
            require(name not in seen and path.parts and path.parts[0] == TOP and
                    ".." not in path.parts and path.as_posix() == name and
                    not member.mode & 0o7000, f"Unexpected tar entry {name}")
            seen.add(name)
            if member.issym():
                require(name == TOP + "/Workspace" and member.linkname == ".runtime/Workspace",
                        f"Unexpected link {name}")
            else:
                require(member.isfile() or member.isdir(), f"Unexpected file type {name}")
                require(not name.startswith(TOP + "/Workspace/"), "Invalid path below executable link")
            tar.extract(member, folder, filter="data")
    return folder / TOP


def inspect(folder):
    runtime = folder / ".runtime"
    start = folder / "Workspace"
    require({p.name for p in folder.iterdir()} == {"Workspace", "README.txt", ".runtime"},
            "Unexpected top-level files")
    require(start.is_symlink() and start.resolve() == runtime / "Workspace" and
            start.stat().st_mode & 0o111, "Launcher must point to the bundled executable")
    with start.open("rb") as stream:
        header = stream.read(20)
    require(header[:6] == b"\x7fELF\x02\x01" and header[18:] == b"\x3e\x00", "Expected x86-64 Linux ELF")
    require((runtime / "version").read_text().strip() == "45.8.2", "Wrong Electron runtime")
    require(not (runtime / "resources/default_app.asar").exists(), "Default app present")
    for name in ("LICENSE", "LICENSES.chromium.html", "icudtl.dat", "resources.pak", "locales/en-US.pak",
                 "chrome-sandbox", "chrome_crashpad_handler", "libffmpeg.so"):
        require((runtime / name).is_file(), "Missing runtime file " + name)

    app = runtime / "resources/app"
    meta = json.loads((app / "package.json").read_text())
    require((meta["name"], meta["productName"], meta["main"]) == ("wired-workspace", TOP, "entry.cjs"),
            "Invalid app entry")
    require(not (app / "launcher/entry.cjs").exists(), "Duplicate launcher entry")
    for name in ("entry.cjs", "launcher/package.json", "launcher/index.html", "launcher/style.css",
                 "launcher/host.cjs", "launcher/install.cjs", "launcher/main.cjs", "launcher/preload.cjs", "launcher/ui.js",
                 "launcher/art/mark.svg", "launcher/art/orb.png", "desktop/package.json", "desktop/LICENSE",
                 "desktop/electron/main.js", "desktop/electron/build.js", "desktop/electron/preload.js",
                 "desktop/dist/index.html", "desktop/dist/hand_landmarker.task", "desktop/dist/desktop-hud.html",
                 "glasses/first_run.py", "glasses/breezy_assets.py", "glasses/kwin_build.py",
                 "glasses/setup.py", "glasses/monitors.py", "glasses/kde.py", "glasses/extension/metadata.json",
                 "glasses/extension/extension.js", "preview/Spatial-Mac.html", "notices/renderer.txt"):
        require((app / name).is_file() and (app / name).stat().st_size, "Missing app file " + name)
    for name in ("launcher/index.html", "launcher/style.css", "desktop/dist/index.html"):
        file = app / name
        references = re.findall(r'(?:src="|href="|url\()["\x27]?([^"\x27)]+)', file.read_text())
        for ref in references:
            if ref.startswith("#"):
                continue
            resolved = (file.parent / ref).resolve()
            require(resolved.is_relative_to(app) and resolved.is_file(), f"Unresolved {ref} in {name}")
    for image in ("alps.jpg", "dunes.jpg"):
        require((app / "prototype/threejs/glasses" / image).is_file(), "Missing preview " + image)
    require(any((app / "desktop/dist/assets").glob("cameraWorker-*.js")), "Missing hand tracking worker")
    for prefix in ("changes", "orb", "hud"):
        require(any((app / "desktop/dist/assets").glob(prefix + "-*.wasm")), f"Missing {prefix} module")
    print("Verified SHA-256, extraction, Linux x64 ELF, launcher, Jarvis, assets, notices and display adapters.")


def virtual_display(display):
    """Avoid running the check on an interactive desktop by mistake."""
    if not re.fullmatch(r":[0-9]+(?:\.0)?", display):
        return False
    for proc in Path("/proc").glob("[0-9]*"):
        try:
            if proc.stat().st_uid != os.getuid() or (proc / "comm").read_text().strip() != "Xvfb":
                continue
            if display.split(".")[0].encode() in (proc / "cmdline").read_bytes().split(b"\0"):
                return True
        except OSError:
            continue
    return False


def find_window(env, title, proc):
    """Match exact title, originating process and a mapped X11 window."""
    require(proc.poll() is None, title + " exited during startup")
    tree = subprocess.check_output(["xwininfo", "-root", "-tree"], env=env, text=True, timeout=3)
    for window in re.findall(r'(0x[0-9a-fA-F]+) "' + re.escape(title) + '":', tree):
        try:
            pid = subprocess.check_output(["xprop", "-notype", "-id", window, "_NET_WM_PID"],
                                          env=env, text=True, timeout=3)
            if pid.strip() != f"_NET_WM_PID = {proc.pid}":
                continue
            info = subprocess.check_output(["xwininfo", "-id", window], env=env, text=True, timeout=3)
        except subprocess.CalledProcessError:
            continue  # Window replaced during startup.
        if "Map State: IsViewable" in info:
            return window
    return None


def capture_window(env, window, output):
    # Capture just the verified app window. An empty or flat background alone
    # is not evidence that the renderer loaded.
    data = subprocess.check_output(["import", "-silent", "-window", window, "-strip", "PNG24:-"],
                                   env=env, timeout=10)
    width, height, colors = map(int, subprocess.check_output(
        ["identify", "-format", "%w %h %k", "png:-"], input=data, env=env, timeout=10).split())
    require(width >= 350 and height >= 380 and colors >= 64, "Unexpected or blank " + output.name)
    require(not output.is_symlink(), "Refusing to overwrite linked capture")
    output.write_bytes(data)
    print(f"Saved {output.name} ({width} × {height})")


def check_cameras(folder, home, env, capture):
    # Both shipping entry points have already run and exited. In just this
    # disposable extraction, use the test harness as Electron's main module.
    # Keep the shipped preload, renderer, worker, model and runtime intact.
    app = folder / ".runtime/resources/app"
    scripts = app / "desktop/scripts"
    scripts.mkdir()
    for name in ("build-smoke.cjs", "camera-checks.cjs"):
        (scripts / name).write_bytes((ROOT / "desktop/scripts" / name).read_bytes())
    (app / "entry.cjs").write_text("require('./desktop/scripts/build-smoke.cjs')\n")
    for name, flags in [("gestures", []), ("detector", ["--measure-detector"])]:
        destination = (capture or home).resolve() / name
        run_env = dict(env, BUILD_CAPTURE=str(destination))
        subprocess.run([folder / "Workspace", "--ozone-platform=x11", "--use-gl=angle",
                        "--use-angle=swiftshader", "--cameras", *flags],
                       env=run_env, cwd=home, stdin=subprocess.DEVNULL, check=True, timeout=120)
        report = json.loads((destination / "results.json").read_text())
        require(report["network"] == 0 and report["permissions"] == 0, "Unexpected host access")
        if name == "detector":
            metrics = report["measurements"]
            require(metrics["backend"] == "worker" and len(metrics["streams"]) == 3 and
                    all(s["calls"] for s in metrics["streams"]), "Packaged camera workers did not run")
        print("Linux camera check passed:", name)


def launch(folder, capture, cameras):
    require(platform.system() == "Linux" and platform.machine() == "x86_64" and os.getuid() != 0,
            "Run as a regular user in a Linux x86-64 CI session.")
    require(virtual_display(os.getenv("DISPLAY", "")), "Start an isolated X server with xvfb-run.")
    if capture:
        capture.mkdir(parents=True, exist_ok=True)
    # Pass only the isolated test display and session bus through. Jarvis
    # attempts a connection at startup. The executable override always fails
    # locally, even if an actual signed-in CLI exists on the runner.
    home = folder.parent / "home"
    home.mkdir(mode=0o700)
    project = home / "Projects/JARVIS"
    project.mkdir(parents=True)
    (project / "motion.ts").write_text("export const duration = 300\n")
    env = {k: os.environ[k] for k in ("DISPLAY", "XAUTHORITY", "DBUS_SESSION_BUS_ADDRESS") if k in os.environ}
    env.update(HOME=str(home), PATH="/usr/bin:/bin", LC_ALL="C.UTF-8", XDG_SESSION_TYPE="x11",
               XDG_CURRENT_DESKTOP="Xvfb", XDG_RUNTIME_DIR=str(home), XDG_CONFIG_HOME=str(home / ".config"),
               XDG_CACHE_HOME=str(home / ".cache"), XDG_DATA_HOME=str(home / ".local/share"),
               CODEX_HOME=str(home / ".codex"), JARVIS_CODEX="/usr/bin/false")
    helper = folder / ".runtime/resources/app/glasses/first_run.py"
    for kind in ("gnome", "kde"):
        output = subprocess.check_output(["/usr/bin/python3", "-E", "-s", "-B", helper, "probe", kind],
                                         env=env, cwd=home, timeout=8)
        require(json.loads(output)["phase"] == "unsupported", "Setup offered on an unsupported desktop")
        require(not (home / ".local/state/wired-workspace").exists(), "Setup touched an unsupported home")
    print("Both packaged setup probes declined X11 without changing the user profile.")
    common = [folder / "Workspace", "--ozone-platform=x11", "--mute-audio",
              "--use-fake-device-for-media-stream", "--disable-background-networking"]
    processes = {}
    try:
        # Share the disposable HOME. Passing two --user-data-dir switches
        # would hide a regression in the launcher's single-instance routing.
        for title, args, filename in ((TOP, [], "workspace.png"), ("JARVIS", ["--open-jarvis"], "jarvis.png")):
            proc = subprocess.Popen(common + args, cwd=home, env=env,
                                    stdin=subprocess.DEVNULL, start_new_session=True)
            processes[title] = proc
            deadline = time.monotonic() + 25
            while not find_window(env, title, proc):
                if time.monotonic() >= deadline:
                    raise TimeoutError("Could not verify the " + title + " window")
                time.sleep(.25)
            time.sleep(2)
            window = find_window(env, title, proc)
            require(window, title + " disappeared during startup")
            if capture:
                if title == "JARVIS":
                    # Xvfb starts its pointer directly over the draggable orb.
                    # XGetImage cannot capture an obscured area of a window.
                    # Record any covering X11 surfaces and move off the HUD.
                    print(subprocess.check_output(["xwininfo", "-root", "-tree"], env=env,
                                                  text=True, timeout=3))
                    subprocess.run(["xdotool", "mousemove", "1", "1"], env=env, check=True, timeout=3)
                    time.sleep(.5)
                capture_window(env, window, capture / filename)
                if title == "JARVIS":
                    subprocess.run(["xdotool", "windowfocus", window, "key", "ctrl+b"],
                                   env=env, check=True, timeout=4)
                    time.sleep(1)
                    require(find_window(env, title, proc) == window, "Build lost its window")
                    capture_window(env, window, capture / "build.png")
        for title, proc in processes.items():
            require(find_window(env, title, proc), title + " did not stay open alongside the other window")
        print("Both packaged windows are mapped concurrently in Xvfb. Jarvis is offline.")
    finally:
        for proc in reversed(list(processes.values())):
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    os.killpg(proc.pid, signal.SIGKILL)
                    proc.wait()
    if cameras:
        check_cameras(folder, home, env, capture)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--launch", action="store_true", help="Launch both windows on an isolated Linux Xvfb display.")
    parser.add_argument("--cameras", action="store_true", help="Exercise packaged hand controls after --launch.")
    parser.add_argument("--capture", type=Path, help="Save workspace.png and jarvis.png during --launch.")
    args = parser.parse_args()
    if (args.capture or args.cameras) and not args.launch:
        parser.error("--capture and --cameras require --launch")
    with tempfile.TemporaryDirectory() as tmp:
        unpacked = extract(Path(tmp).resolve())
        inspect(unpacked)
        if args.launch:
            launch(unpacked, args.capture, args.cameras)
