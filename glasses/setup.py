#!/usr/bin/env python3
"""Install and inspect the optional GNOME companion in this user's session."""
import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import platform
import re
import shutil
import stat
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
BREEZY_DISABLED = "Enable Breezy Desktop in GNOME Extensions, then try again."
PARTS = ("metadata.json", "extension.js", "overlay.js", "session.js")
MARKER = ".wired-workspace-install"


def destination():
    root = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share")
    if not root.is_absolute():
        raise RuntimeError("Expected an absolute user data path.")
    return root / "gnome-shell/extensions" / UUID


def extensions(*args):
    return subprocess.run(["gnome-extensions", *args], text=True, capture_output=True, timeout=8,
                          env={**os.environ, "LC_ALL": "C"})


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
    if BREEZY not in shell("list", "--enabled").splitlines():
        # Stage our companion in the same login cycle as a newly installed
        # Breezy. Never enable another extension or change global settings.
        locations = (destination().parent, Path("/usr/share/gnome-shell/extensions"),
                     Path("/usr/local/share/gnome-shell/extensions"))
        installed = BREEZY in shell("list").splitlines() or any(
            (directory / BREEZY / "metadata.json").is_file() for directory in locations)
        errors.append(BREEZY_DISABLED if installed else "Install and enable stock Breezy Desktop for GNOME first.")
    return errors


def managed(path):
    marker = path / MARKER
    if (path.is_symlink() or not path.is_dir() or marker.is_symlink() or
            not marker.is_file() or marker.read_text() != UUID):
        raise RuntimeError(f"Refusing to change an unrecognized directory at {path}.")
    expected = {*PARTS, "config.js", "monitors.py", MARKER}
    if path.stat().st_uid != os.getuid() or path.stat().st_mode & 0o022:
        raise RuntimeError("Expected a user-owned companion folder without shared write access.")
    if any(f.name not in expected or f.is_symlink() or not f.is_file() or
           f.stat().st_uid != os.getuid() or f.stat().st_mode & 0o022 for f in path.iterdir()):
        raise RuntimeError("Unexpected files in the companion folder. Preserve them before removal.")


def runtime_folder():
    runtime = Path(os.environ.get("XDG_RUNTIME_DIR", ""))
    if not runtime.is_absolute():
        raise RuntimeError("Start in your signed-in desktop session with XDG_RUNTIME_DIR set.")
    folder = runtime / "spatial-glasses"
    for path in (runtime, folder):
        if path == folder:
            path.mkdir(mode=0o700, exist_ok=True)
        info = path.lstat()
        if (not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or
                stat.S_IMODE(info.st_mode) != 0o700):
            raise RuntimeError(f"Expected a private user runtime directory at {path}.")
    return folder


def private_file(path):
    try:
        info = path.lstat()
    except FileNotFoundError:
        return False
    if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or
            stat.S_IMODE(info.st_mode) != 0o600 or info.st_nlink != 1):
        raise RuntimeError(f"Expected a private user file at {path}.")
    return True


def configure(config):
    folder = runtime_folder()
    path = folder / "preferences.json"
    data = (json.dumps(config) + "\n").encode()
    if private_file(path) and path.stat().st_size == len(data) and path.read_bytes() == data:
        return
    fd, tmp = tempfile.mkstemp(prefix=".preferences-", dir=folder)
    try:
        with os.fdopen(fd, "wb") as stream:
            os.fchmod(stream.fileno(), 0o600)
            stream.write(data)
        os.replace(tmp, path)
    finally:
        Path(tmp).unlink(missing_ok=True)


@contextmanager
def deployment(path, config, refresh=False):
    """Replace only our own managed files. Retain the old tree until setup succeeds."""
    if path.parent.is_symlink() or path.parent.parent.is_symlink():
        raise RuntimeError("Refusing to install through a linked GNOME extension directory.")
    exists = path.is_symlink() or path.exists()
    if exists:
        if not refresh:
            raise RuntimeError("An installation already exists. Use prepare to update it.")
        managed(path)
    package = {name: (SOURCE / name).read_bytes() for name in PARTS}
    package["monitors.py"] = (HERE / "monitors.py").read_bytes()
    package[MARKER] = UUID.encode()
    updated = exists and any(not (path / k).exists() or (path / k).read_bytes() != v
                             for k, v in package.items())
    package["config.js"] = ("export default " + json.dumps(config) + "\n").encode()
    if exists and not updated and (path / "config.js").exists() and (
            path / "config.js").read_bytes() == package["config.js"]:
        yield False
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix=".wired-", dir=path.parent))
    staging, previous = work / "extension", work / "previous"
    committed = False
    try:
        staging.mkdir(mode=0o700)
        for name, data in package.items():
            (staging / name).write_bytes(data)
            (staging / name).chmod(0o600)
        if exists:
            path.rename(previous)
        try:
            staging.rename(path)
            yield updated
            committed = True
        finally:
            if not committed:
                if not staging.exists():
                    path.rename(staging)
                if exists:
                    previous.rename(path)
    finally:
        # If restoration itself failed, retain the original directory for recovery.
        if committed or not previous.exists():
            shutil.rmtree(work)


def install(path, config):
    with deployment(path, config):
        pass


def shell(*args):
    command = extensions(*args)
    if command.returncode:
        raise RuntimeError(command.stderr.strip() or "GNOME Extensions did not respond.")
    return command.stdout


def extension_info(path):
    details = shell("info", UUID)
    fields = dict(re.findall(r"^\s*(Path|Version|State):\s*(.+)$", details, re.MULTILINE))
    if fields.get("Path") and Path(fields["Path"].strip()).resolve() != path.resolve():
        raise RuntimeError("GNOME loaded another installation of this extension.")
    return fields


def prepare(path, config):
    errors = problems()
    disabled = errors == [BREEZY_DISABLED]
    if errors and not disabled:
        raise RuntimeError(" ".join(errors))
    private_file(runtime_folder() / "preferences.json")
    known = UUID in shell("list").splitlines()
    fields = extension_info(path) if known else {}
    old_version = fields.get("Version", "").split()
    login = ("login", "Sign out and back in once. " +
             (BREEZY_DISABLED if disabled else "Then start the workspace again."))
    with deployment(path, config, refresh=True) as updated:
        # GNOME caches already-loaded ES modules across enable/disable cycles.
        if updated or not known or (old_version and old_version[0] != str(META["version"])):
            configure(config)
            return login
        if disabled:
            raise RuntimeError(BREEZY_DISABLED)
        was_enabled = UUID in shell("list", "--enabled").splitlines()
        try:
            if not was_enabled:
                shell("enable", UUID)
            result = extension_info(path)
            for _ in range(5):
                if result.get("State", "").strip() not in ("ACTIVATING", "INITIALIZED", "INACTIVE"):
                    break
                time.sleep(0.1)
                result = extension_info(path)
            if (UUID not in shell("list", "--enabled").splitlines() or
                    result.get("State", "").strip() not in ("ACTIVE", "ENABLED")):
                raise RuntimeError("Check GNOME Extensions and enable user extensions for this session.")
            configure(config)
        except Exception:
            if not was_enabled:
                extensions("disable", UUID)
            raise
    return "enabled", "Companion enabled. Connect the glasses and finish Breezy calibration."


def status(as_json=False):
    state = runtime_folder() / "status.json"
    if not private_file(state):
        raise RuntimeError("Companion inactive. Check GNOME Extensions and sign in again after installation.")
    info = json.loads(state.read_text())
    if abs(time.time() * 1000 - info["updated"]) > 4000:
        raise RuntimeError("Status expired. Check GNOME Extensions for errors.")
    ready = (info["phase"] == "tracking" and info["outputs"] in ("existing", "ready")
             and info.get("screens", 0) >= info["target"])
    if as_json:
        print(json.dumps(info))
    else:
        for field in ("version", "phase", "screens", "target", "outputs", "refreshHz", "curved",
                      "placement", "margin", "overlay"):
            if field in info:
                print(f"{field:10} {info[field]}")
    return 0 if ready else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    for name in ("check", "enable", "disable", "uninstall"):
        commands.add_parser(name)
    commands.add_parser("status").add_argument("--json", action="store_true")
    for name in ("install", "configure", "prepare"):
        add = commands.add_parser(name)
        add.add_argument("--screens", type=int, choices=[1, 2, 3], default=3, help="total including glasses")
        add.add_argument("--keep-curve", action="store_true", help="leave Breezy curvature settings alone")
        add.add_argument("--margin", choices=["compact", "roomy"], default="compact")
        mode = add.add_mutually_exclusive_group()
        mode.add_argument("--placement", choices=["side", "overlay", "off"], default="side")
        mode.add_argument("--no-overlay", action="store_const", const="off", dest="placement")
        if name == "install":
            add.add_argument("--dry-run", action="store_true", help="preview installation offline")
    args = parser.parse_args()
    if args.action in ("configure", "prepare", "install"):
        config = dict(screens=args.screens, curve=not args.keep_curve,
                      placement=args.placement, margin=args.margin)
    if args.action in ("configure", "prepare") or (args.action == "status" and args.json):
        try:
            if args.action == "status":
                return status(as_json=True)
            if os.geteuid() == 0:
                raise RuntimeError("Run in your own desktop session.")
            if args.action == "configure":
                configure(config)
                state, message = "configured", "Updated preferences for this session."
            else:
                state, message = prepare(destination(), config)
        except (OSError, KeyError, ValueError, TypeError, RuntimeError, subprocess.TimeoutExpired) as error:
            state, message = "blocked", str(error)
        print(json.dumps(dict(state=state, message=message)))
        return 1 if state == "blocked" else 0
    path = destination()
    if args.action == "install" and args.dry_run:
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
