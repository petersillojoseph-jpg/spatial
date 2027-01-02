#!/usr/bin/env python3
"""Package the prebuilt renderer and offline preview with stock Linux Electron.

Build first with npm run build:mac and npm --prefix desktop run build.
Use --electron-zip FILE to package without downloading anything.
"""
import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import stat
import tarfile
import tempfile
from urllib.request import urlopen
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "build" / "Wired-Workspace-linux-x64.tar.gz"
VERSION = "45.8.2"
ARCHIVE = f"electron-v{VERSION}-linux-x64.zip"
URL = f"https://github.com/electron/electron/releases/download/v{VERSION}/{ARCHIVE}"
EXPECTED = "fac4e412c83c71d4fe78c098aba46486db84e76e7511bce28dfe914ee2c737a3"
TOP = "Wired Workspace"
RUNTIME = TOP + "/.runtime"
APP = RUNTIME + "/resources/app"

README = """Wired Workspace | Bazzite Desktop Mode | Linux x86-64

Extract the whole folder onto a local Linux filesystem. Open Workspace.
Keep the hidden .runtime folder beside it. You can move the entire folder.
Use Setup and shortcuts to add or remove the Applications shortcut.

Try preview works without glasses. On a clean Bazzite Wayland desktop choose
Install & start. The launcher checks the upstream archives. Plasma uses
a temporary Distrobox to compile against your KWin and Qt versions. Allow
the XR driver through your terminal's sudo prompt. Save your work and sign
out and back in once. Open Workspace again if it does not reopen by itself.
Keep the entire folder in place until setup finishes.

Existing Breezy installations and access are reused. Check the access and
calibration prompts in Breezy. Connect XREAL video and USB data. Choose an
extended 1920 x 1080 display in normal 2D mode with built-in anchoring off.
Start with two monitors. Save your work before disconnecting.

Open Jarvis uses a separately installed, signed-in Codex CLI for tasks
and voice. Its tools can change files with your account permissions.
Press Ctrl+B in the regular Jarvis window to open Build. To add cameras,
enable Camera gestures in Settings and select your preferred views.

If the launcher does not open, check that extraction preserved executable
permissions and symbolic links. Do not run it as root or disable the sandbox.

GNOME and Plasma guidance is in .runtime/resources/app/glasses.
Third-party notices are in .runtime/resources/app/notices, .runtime/LICENSE
and .runtime/LICENSES.chromium.html.
"""


def file_at(name):
    path = ROOT / name
    if not path.is_file() or path.resolve() != path:
        raise ValueError(f"Missing, linked or invalid build input: {name}")
    return path


def validated_zip(stream):
    if hashlib.file_digest(stream, "sha256").hexdigest() != EXPECTED:
        raise ValueError(f"Checksum mismatch for {ARCHIVE}")
    stream.seek(0)
    return zipfile.ZipFile(stream)


def download(stream):
    with urlopen(URL, timeout=90) as response:
        while chunk := response.read(1024 * 1024):
            if stream.tell() + len(chunk) > 160 * 1024 * 1024:
                raise ValueError("Unexpected Electron download size")
            stream.write(chunk)
    stream.seek(0)


def notices():
    # React and the other bundled JS libraries are compiled into the renderer.
    # Keep their license texts without copying development dependencies.
    modules = json.loads(file_at("desktop/package-lock.json").read_text())["packages"]
    summary = ["Renderer dependency notices", ""]
    for name, dep in sorted(modules.items()):
        if not name or dep.get("dev"):
            continue
        folder = "desktop/" + name
        label = name.removeprefix("node_modules/")
        if label == "@mediapipe/tasks-vision":
            # This package declares Apache-2.0 but omits the standard text.
            # Reuse an unmodified copy from the locked build dependencies.
            license_file = file_at("desktop/node_modules/baseline-browser-mapping/LICENSE.txt")
            summary.append("MediaPipe Vision Tasks, Google. Hand model from the ADA V2 distribution.")
        else:
            license_file = next((file_at(folder + "/" + filename)
                                 for filename in ("LICENSE", "LICENSE.md", "LICENSE.txt")
                                 if (ROOT / folder / filename).is_file()), None)
            if not license_file:
                raise ValueError("Missing renderer notice for " + label)
        summary.extend([label + " " + dep["version"], license_file.read_text(), ""])
    return "\n".join(summary).encode()


def payload():
    meta = json.loads(file_at("launcher/package.json").read_text())
    if meta["name"] != "wired-workspace" or meta["productName"] != TOP:
        raise ValueError("Unexpected launcher metadata")
    meta["main"] = "entry.cjs"
    sources = {
        "package.json": (json.dumps(meta, sort_keys=True, indent=2) + "\n").encode(),
        "entry.cjs": file_at("launcher/entry.cjs"),
        "preview/Spatial-Mac.html": file_at("build/Spatial-Mac.html"),
        "notices/renderer.txt": notices(),
    }
    # Retain the original relative links to the licensed 3D assets.
    provenance = file_at("prototype/threejs/LIMITATIONS.md").read_text()
    assets = provenance.split("## Assets and provenance\n", 1)[1].split("## Expansion", 1)[0]
    sources["desktop/dist/room/ASSETS.md"] = ("# Assets and provenance\n" + assets +
        "\nOrbital image: [NASA Blue Marble](https://commons.wikimedia.org/wiki/File:BlueMarble-2001-2002.jpg).\n").encode()
    fixed = (
        "launcher/main.cjs", "launcher/host.cjs", "launcher/install.cjs", "launcher/package.json", "launcher/preload.cjs",
        "launcher/index.html", "launcher/ui.js", "launcher/style.css", "launcher/art/mark.svg",
        "launcher/art/orb.png", "desktop/package.json", "desktop/LICENSE", "glasses/README.md",
        "glasses/first_run.py", "glasses/breezy_assets.py", "glasses/kwin_build.py",
        "glasses/KDE.md", "glasses/monitors.py", "glasses/setup.py", "glasses/kde.py",
        "prototype/threejs/glasses/alps.jpg", "prototype/threejs/glasses/dunes.jpg",
    )
    for name in fixed:
        sources[name] = file_at(name)
    for folder, allowed in (
        ("glasses/extension", {".js", ".json"}),
        ("desktop/electron", {".js", ".py"}),
        ("desktop/dist", {".html", ".css", ".js", ".json", ".svg", ".png", ".jpg", ".glb",
                          ".task", ".txt", ".wasm", ".wav"}),
    ):
        for file in (ROOT / folder).rglob("*"):
            name = file.relative_to(ROOT)
            if file.is_symlink():
                raise ValueError(f"Refusing symlink: {name}")
            if file.is_dir() or file.name == ".DS_Store":
                continue
            if any(p.startswith(".") or p in {"node_modules", "__pycache__"} for p in name.parts):
                raise ValueError(f"Unexpected local build state: {name}")
            if file.suffix not in allowed and file.name not in {"LICENSE", "hands-LICENSE", "icons-LICENSE"}:
                raise ValueError(f"Unexpected runtime file: {name}")
            sources[name.as_posix()] = file_at(name)
    for name in ("desktop/dist/index.html", "desktop/dist/desktop-hud.html", "desktop/dist/hand_landmarker.task",
                 "desktop/dist/room/assets/three/LICENSE", "desktop/electron/main.js", "desktop/electron/build.js",
                 "glasses/extension/extension.js", "glasses/extension/metadata.json"):
        if name not in sources:
            raise ValueError(f"Missing build artifact: {name}")
    return sources


def package(electron, tar, sources):
    if electron.read("version") != VERSION.encode():
        raise ValueError("Unexpected runtime version")
    seen = set()

    def add(name, stream=None, size=0, mode=0o644, link=""):
        path = PurePosixPath(name)
        if (name in seen or path.parts[0] != TOP or ".." in path.parts or path.as_posix() != name
                or "\\" in name or any(ord(char) < 32 for char in name)):
            raise ValueError(f"Unsafe or duplicate archive path: {name}")
        if name != TOP and str(path.parent) not in seen:
            add(str(path.parent), mode=0o755)
        seen.add(name)
        # New TarInfo records start with a zero timestamp and anonymous ownership.
        info = tarfile.TarInfo(name)
        info.mode = mode
        info.size = size
        if link:
            info.type = tarfile.SYMTYPE
            info.linkname = link
        elif stream is None:
            info.type = tarfile.DIRTYPE
        tar.addfile(info, stream)

    for item in sorted(electron.infolist(), key=lambda item: item.filename):
        if item.is_dir() or item.filename == "resources/default_app.asar":
            continue
        permissions = item.external_attr >> 16
        if not stat.S_ISREG(permissions):
            raise ValueError(f"Unexpected runtime entry: {item.filename}")
        name = "Workspace" if item.filename == "electron" else item.filename
        with electron.open(item) as stream:
            add(RUNTIME + "/" + name, stream, item.file_size, 0o755 if permissions & 0o111 else 0o644)

    for name, src in sorted(sources.items()):
        if isinstance(src, bytes):
            add(APP + "/" + name, io.BytesIO(src), len(src))
        else:
            with src.open("rb") as stream:
                add(APP + "/" + name, stream, src.stat().st_size)
    readme = README.encode()
    add(TOP + "/README.txt", io.BytesIO(readme), len(readme))
    add(TOP + "/Workspace", mode=0o777, link=".runtime/Workspace")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--electron-zip", type=Path, help="Local copy of " + ARCHIVE)
    args = parser.parse_args()
    if OUTPUT.parent.is_symlink():
        raise ValueError("Refusing linked build directory")
    sources = payload()
    with tempfile.TemporaryDirectory(dir=OUTPUT.parent) as work:
        archive = Path(work) / OUTPUT.name
        with (args.electron_zip.open("rb") if args.electron_zip else tempfile.TemporaryFile()) as stream:
            if not args.electron_zip:
                download(stream)
            with validated_zip(stream) as electron, archive.open("wb") as out:
                with gzip.GzipFile(filename="", fileobj=out, mode="wb", mtime=0, compresslevel=6) as gz:
                    with tarfile.open(fileobj=gz, mode="w|", format=tarfile.PAX_FORMAT) as tar:
                        package(electron, tar, sources)
        with archive.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        checksum = archive.with_suffix(".gz.sha256")
        checksum.write_text(f"{digest}  {OUTPUT.name}\n")
        archive.replace(OUTPUT)
        checksum.replace(OUTPUT.parent / checksum.name)
    print(f"Created build/{OUTPUT.name} with {len(sources)} app files and Electron {VERSION}")
    print(f"SHA-256 {digest}")


if __name__ == "__main__":
    main()
