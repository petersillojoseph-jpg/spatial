#!/usr/bin/env python3
"""Own temporary GNOME outputs while the extension holds the stdin pipe open."""

import argparse
import fcntl
import os
from pathlib import Path
import select
import shlex
import signal
import stat
import subprocess
import sys
import time


def breezy_command():
    # Match Breezy's get_bin_home(). Do not run a similarly named tool on PATH.
    directory = os.getenv("BINDIR") or os.getenv("XDG_BIN_HOME")
    helper = Path(directory or "~/.local/bin").expanduser() / "virtualdisplay"
    system = Path("/usr/bin/virtualdisplay")
    if not directory and not helper.exists() and system.is_file():
        helper = system
    return [str(helper), "--width", "1920", "--height", "1080", "--framerate", "60"]


def check_environment(helper, runtime):
    errors = []
    if os.geteuid() == 0:
        errors.append("Run as the signed-in desktop user.")
    if "GNOME" not in os.getenv("XDG_CURRENT_DESKTOP", "").upper().split(":"):
        errors.append("Use a GNOME desktop session.")
    if os.getenv("XDG_SESSION_TYPE") != "wayland":
        errors.append("Sign into GNOME on Wayland.")
    if not os.getenv("DBUS_SESSION_BUS_ADDRESS"):
        errors.append("The desktop session bus is missing.")
    try:
        info = runtime.lstat()
        valid = (runtime.is_absolute() and stat.S_ISDIR(info.st_mode)
                 and info.st_uid == os.geteuid() and not info.st_mode & 0o077)
    except OSError:
        valid = False
    if not valid:
        errors.append("A private, user-owned XDG_RUNTIME_DIR is required.")
    try:
        info = helper.stat()
        valid = (helper.is_absolute() and stat.S_ISREG(info.st_mode)
                 and info.st_uid in (0, os.geteuid()) and not info.st_mode & 0o022
                 and os.access(helper, os.X_OK))
    except OSError:
        valid = False
    if not valid:
        errors.append(f"Check the installed Breezy GNOME helper and permissions at {helper}.")
    return errors


def release(children):
    # Use only our own Popen handles. Never read or change Breezy's PID list.
    for child in children:
        child.terminate()
    deadline = time.monotonic() + 1.5
    for child in children:
        try:
            child.wait(timeout=max(0, deadline - time.monotonic()))
        except subprocess.TimeoutExpired:
            child.kill()
            child.wait()


def supervise(command, count):
    stopping = False

    def stop(*_):
        nonlocal stopping
        stopping = True

    for sig in (signal.SIGHUP, signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, stop)

    # An open, silent pipe is the lease. EOF includes a Shell crash. No input
    # protocol or session IDs are needed, and the helpers never inherit it.
    children = []
    try:
        while not stopping:
            wait = 0.2 if children else 0
            if select.select([0], [], [], wait)[0] or stopping:
                break
            for child in children:
                if child.poll() is not None:
                    raise RuntimeError(f"Breezy virtualdisplay exited ({child.returncode}). "
                                       "Check the Breezy GNOME log and PipeWire.")
            if len(children) < count:
                children.append(subprocess.Popen(
                    command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                    start_new_session=True,
                ))
    finally:
        release(children)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--count", type=int, choices=[1, 2], default=1,
                        help="additional outputs to create (default 1)")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="check session and helper without launching")
    mode.add_argument("--dry-run", action="store_true", help="print the planned commands offline")
    args = parser.parse_args()
    command = breezy_command()
    if args.dry_run:
        for _ in range(args.count):
            print(shlex.join(command))
        return 0
    runtime = Path(os.getenv("XDG_RUNTIME_DIR", ""))
    errors = check_environment(Path(command[0]), runtime)
    if errors:
        print(*errors, sep="\n", file=sys.stderr)
        return 1
    if args.check:
        print(f"GNOME Wayland session and executable found at {command[0]}.")
        return 0
    if not stat.S_ISFIFO(os.fstat(0).st_mode):
        raise RuntimeError("Start temporary monitors using the extension's stdin pipe.")
    # Keep the inode in the user runtime directory. Unlinking a live lock
    # could let a competing extension instance lock a second inode.
    flags = os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK
    lock = os.open(runtime / "spatial-glasses-monitors.lock", flags, 0o600)
    try:
        if not stat.S_ISREG(os.fstat(lock).st_mode):
            raise RuntimeError("Invalid monitor lock.")
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise RuntimeError("A monitor session is already running.") from None
        supervise(command, args.count)
    finally:
        os.close(lock)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, RuntimeError) as error:
        print(error, file=sys.stderr)
        sys.exit(1)
