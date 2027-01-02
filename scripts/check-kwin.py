#!/usr/bin/env python3
"""Opt-in compile check. Run in a disposable Fedora Toolbox image, not on a host.

docker run --rm -v "$PWD:/repo:ro" -w /repo registry.fedoraproject.org/fedora-toolbox:45 \
  /usr/bin/bash -euc 'dnf install -y -q python3 && python3 -B scripts/check-kwin.py --compile'
"""
import argparse
import hashlib
import os
from pathlib import Path
import platform
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "glasses"))
import first_run
import kwin_build as kwin


def compile_test():
    if (sys.platform != "linux" or platform.machine() != "x86_64" or os.geteuid() != 0
            or platform.freedesktop_os_release().get("ID") != "fedora" or
            not any(Path(name).exists() for name in ("/.dockerenv", "/run/.containerenv"))):
        raise SystemExit("Use an isolated Fedora x86-64 container as shown in the script header.")
    # Only the container package transaction needs UID 0. Simulate a host
    # matching the available devel packages, then exercise versioned DNF specs.
    subprocess.run(["/usr/bin/dnf", "install", "-y", "-q", "kwin-devel", "qt6-qtbase-devel", *kwin.DEPS],
                   timeout=900, check=True)
    versions = {}
    for package in ("kwin-devel", "qt6-qtbase-devel"):
        version = subprocess.check_output([kwin.RPM, "-q", package + ".x86_64", "--qf", "%{VERSION}"],
                                          text=True).strip()
        versions[package] = version
        print(f"{package} {version}", flush=True)
    subprocess.run(["/usr/bin/dnf", "install", "-y", "-q", *(f"{k}-{v}" for k, v in versions.items())],
                   check=True, timeout=120)
    os.setgroups([])
    os.setgid(65534)
    os.setuid(65534)
    with tempfile.TemporaryDirectory(prefix="wired-compile-", dir="/tmp") as tmp:
        directory = Path(tmp)
        os.environ["HOME"] = tmp
        source = directory / "plugin"
        source.mkdir()
        files = kwin._stage(directory, source)
        subprocess.run(kwin.compiler(tmp), cwd=source, check=True, timeout=900)
        files["breezyKWinPlugin.tar.gz"] = kwin._plugin(source)
        archive = kwin._package(directory, files)
        root = first_run.unpack(archive, directory, "breezy_kwin")
        for name, expected in files.items():
            if (root / name).read_bytes() != expected:
                raise RuntimeError("Unexpected output in " + name)
        for name, digest in kwin.DRIVER_FILES.items():
            if hashlib.sha256((root / name).read_bytes()).hexdigest() != digest:
                raise RuntimeError("Unexpected XR driver output")
        print("Compiled both KWin modules and verified the installer package as an unprivileged user.")
        print("No setup, driver installation, Distrobox or live KWin session was run.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--compile", action="store_true", required=True)
    parser.parse_args()
    compile_test()
