#!/usr/bin/env python3
"""Install and inspect the optional GNOME companion in this user's session."""
import argparse
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import time

from monitors import breezy_command, check_environment

HERE = Path(__file__).resolve().parent
SOURCE = HERE / "extension"
META = json.loads((SOURCE / "metadata.json").read_text())
UUID = META["uuid"]
BREEZY = "breezydesktop@xronlinux.com"
PARTS = ("metadata.json", "extension.js", "overlay.js", "session.js")
MARKER = ".wired-workspace-install"


def destination():
    root = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share")
    if not root.is_absolute():
        raise RuntimeError("Expected an absolute user data path.")
    return root / "gnome-shell/extensions" / UUID


def extensions(*args):
    return subprocess.run(["gnome-extensions", *args], text=True, capture_output=True, timeout=8)


def problems():
    errors = check_environment(Path(breezy_command()[0]), Path(os.getenv("XDG_RUNTIME_DIR", "")))
    if platform.system() != "Linux" or not Path("/usr/bin/python3").exists():
        errors.append("Use the GNOME host on Linux with /usr/bin/python3.")
    if not shutil.which("gnome-shell") or not shutil.which("gnome-extensions"):
        return errors + ["GNOME Shell or gnome-extensions unavailable."]
    version = subprocess.run(["gnome-shell", "--version"], capture_output=True, text=True, timeout=8)
    number = re.search(r'\b(\d{2})\b', version.stdout)
    if not number or number[1] not in META["shell-version"]:
        errors.append("Unsupported GNOME Shell version. See extension/metadata.json.")
    if BREEZY not in extensions("list", "--enabled").stdout.splitlines():
        errors.append("Install and enable stock Breezy Desktop for GNOME first.")
    return errors


def managed(path):
    marker = path / MARKER
    if (path.is_symlink() or not path.is_dir() or marker.is_symlink() or
            not marker.is_file() or marker.read_text() != UUID):
        raise RuntimeError(f"Refusing to change an unrecognized directory at {path}.")
    expected = {*PARTS, "config.js", "monitors.py", MARKER}
    if any(f.name not in expected or not f.is_file() or f.is_symlink() for f in path.iterdir()):
        raise RuntimeError("Unexpected files in the companion folder. Preserve them before removal.")


def install(path, config):
    if path.is_symlink() or path.exists():
        raise RuntimeError("An installation already exists. Uninstall it before replacing it.")
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        staging = Path(tmp) / "extension"
        staging.mkdir(mode=0o700)
        for name in PARTS:
            shutil.copyfile(SOURCE / name, staging / name)
        shutil.copyfile(HERE / "monitors.py", staging / "monitors.py")
        (staging / "config.js").write_text("export default " + json.dumps(config) + "\n")
        (staging / MARKER).write_text(UUID)
        staging.rename(path)


def status():
    state = Path(os.environ["XDG_RUNTIME_DIR"]) / "spatial-glasses/status.json"
    if not state.is_file():
        raise RuntimeError("Companion inactive. Check GNOME Extensions and sign in again after installation.")
    info = json.loads(state.read_text())
    if abs(time.time() * 1000 - info["updated"]) > 4000:
        raise RuntimeError("Status expired. Check GNOME Extensions for errors.")
    for field in ("phase", "screens", "target", "outputs", "refreshHz", "curved", "overlay"):
        if field in info:
            print(f"{field:10} {info[field]}")
    ready = (info["phase"] == "tracking" and info["outputs"] in ("existing", "ready")
             and info.get("screens", 0) >= info["target"])
    return 0 if ready else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    for name in ("check", "enable", "disable", "status", "uninstall"):
        commands.add_parser(name)
    add = commands.add_parser("install", help="Install for this user. Enable separately after a new login.")
    add.add_argument("--screens", type=int, choices=[1, 2, 3], default=3, help="total including glasses")
    add.add_argument("--keep-curve", action="store_true", help="leave both Breezy curvature settings alone")
    add.add_argument("--no-overlay", action="store_true", help="do not request any Jarvis frames")
    add.add_argument("--margin", choices=["compact", "roomy"], default="compact")
    add.add_argument("--dry-run", action="store_true", help="preview installation offline")
    args = parser.parse_args()
    path = destination()
    if args.action == "install":
        config = dict(screens=args.screens, curve=not args.keep_curve,
                      overlay=not args.no_overlay, margin=0.1 if args.margin == "compact" else 0.2)
        if args.dry_run:
            print(path, json.dumps(config), sep="\n")
            return 0
    if args.action == "status":
        return status()
    if args.action in ("check", "install", "enable"):
        errors = problems()
        if errors:
            print(*errors, sep="\n", file=sys.stderr)
            return 1
    if args.action == "check":
        print("Found GNOME Wayland, enabled Breezy extension and display helper. Check tracking with status.")
    elif args.action == "install":
        install(path, config)
        print("Installed for this user. Sign out and back in, then run python3 glasses/setup.py enable")
    else:
        if os.geteuid() == 0:
            raise RuntimeError("Run in your own desktop session.")
        managed(path)
        enable = args.action == "enable"
        result = extensions("enable" if enable else "disable", UUID)
        if result.returncode and (enable or UUID in extensions("list").stdout.splitlines()):
            raise RuntimeError(result.stderr.strip() or "Could not change the companion. Sign in again.")
        if args.action == "uninstall":
            shutil.rmtree(path)
            print("Removed the companion. Breezy Desktop and Jarvis are unchanged.")
        else:
            print("Enabled. Check tracking with python3 glasses/setup.py status" if enable else "Disabled.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, KeyError, ValueError, RuntimeError, subprocess.TimeoutExpired) as error:
        print(error, file=sys.stderr)
        sys.exit(1)
