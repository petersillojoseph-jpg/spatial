"""Compile Breezy Desktop's KWin plugin on immutable x86-64 Bazzite.

The official v2.13.1 setup builds the plugin locally on Fedora. Stage the
same inputs as upstream bin/package_kwin, leaving the driver and installer
out of the compile step. Only the plugin comes back from the container.
"""
from io import BytesIO
import json
import os
from pathlib import Path, PurePosixPath
import platform
import re
from secrets import token_hex
import stat
import subprocess
import tarfile

from breezy_assets import download

PODMAN = "/usr/bin/podman"
DISTROBOX = "/usr/bin/distrobox"
RPM = "/usr/bin/rpm"
LABEL = "io.github.wired-workspace.build"
LAYER = "/wired-kwin"
MISMATCH = "Matching KWin and Qt headers are required. Update Bazzite, reboot and retry."
PREP = "Could not prepare a temporary build container. Check rootless Podman, Distrobox and network access."
INVALID = "The KWin package failed verification. No setup script was run."

# v2.13.1 and its two KWin input gitlinks. Source archives are verified
# before reading a member. The 128 MB XR driver source tree is unnecessary.
SOURCES = {
    "breezy-desktop": ("5775d63cdedb696171970cec7d69aacb479ce3d9",
                       "9a5ba7cabcd67620749efdef6edfb7b738decc150ef25b757b2faf280c875c59"),
    "sombrero": ("6d90aa8621bebae07c870940c1a728559bf19141",
                 "74063a505fb92c6ab52c1d27a40233c4fa92d9072e53879d95df2a890297537c"),
    "PyXRLinuxDriverIPC": ("75a3e3ee81f590f22a6dfd07719207f701f9c168",
                           "e248ca701c5b2fd165b5b2d10b28fa949b9cefa347b9005e285c201c0b4e72f4"),
}
DRIVER = "https://github.com/wheaney/XRLinuxDriver/releases/download/v2.12.1/"
DRIVER_FILES = {
    "xrDriver-x86_64.tar.gz": "1cf033f8bb5c96c68b5b692e678e777739b37c4ffb026d8f31853ece9de35c6c",
    "bin/xr_driver_setup": "007b2f95051315e7d924d247ada6e513a70e126544fd250e06ddad640656cbbf",
}
DEPS = """
    cmake make gcc gcc-c++ extra-cmake-modules gettext tar gzip
    kf6-kconfig-devel kf6-kconfigwidgets-devel kf6-kcoreaddons-devel
    kf6-kcmutils-devel kf6-kglobalaccel-devel kf6-ki18n-devel
    kf6-kwindowsystem-devel kf6-kxmlgui-devel qt6-qttools-devel
    qt6-qtdeclarative-devel qt6-qtquick3d qt6-qtquick3d-devel
    wayland-devel libepoxy-devel libdrm-devel libxcb-devel
""".split()


def compiler(home):
    return ["/usr/bin/env", "-i", "PATH=/usr/bin:/bin", f"HOME={home}", "LC_ALL=C.UTF-8",
            "MAKEFLAGS=-j2", "ARCH=x86_64", "/usr/bin/bash", "bin/package_kwin_plugin"]


def _source(directory, project):
    commit, digest = SOURCES[project]
    url = f"https://codeload.github.com/wheaney/{project}/tar.gz/{commit}"
    archive = download(url, directory / (project + ".tar.gz"), digest)
    with tarfile.open(archive, "r:gz") as stream:
        prefix = f"{project}-{commit}/"
        for member in stream:
            if not member.isfile():
                continue
            path = member.name.removeprefix(prefix)
            if path == member.name or path.startswith("/") or ".." in path.split("/"):
                raise RuntimeError(INVALID)
            yield path, stream.extractfile(member).read()


def _stage(directory, source):
    """Read the host scripts into memory before giving the compiler its inputs."""
    scripts = {"bin/setup", "bin/breezy_kwin_uninstall", "bin/breezy_kwin_logs"}
    host = {}
    icon = "com.xronlinux.BreezyDesktop.svg"
    for path, data in _source(directory, "breezy-desktop"):
        relative = path.removeprefix("kwin/")
        if path.startswith("kwin/") and relative in scripts:
            host[relative] = data
            continue
        if path == "ui/data/icons/hicolor/scalable/apps/" + icon:
            relative = "src/kcm/" + icon
        elif not (path in ("VERSION", "kwin/CMakeLists.txt", "kwin/bin/package_kwin_plugin")
                  or path.startswith(("kwin/cmake/", "kwin/src/"))):
            continue
        target = source / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    if set(host) != scripts or (source / "VERSION").read_text().strip() != "2.13.1":
        raise RuntimeError(INVALID)
    for path, data in _source(directory, "sombrero"):
        if "/" not in path and path.endswith(".png"):
            (source / "src/qml" / path).write_bytes(data)
    ipc = dict(_source(directory, "PyXRLinuxDriverIPC"))
    (source / "src/xrdriveripc/xrdriveripc.py").write_bytes(ipc["xrdriveripc.py"])
    for name, digest in DRIVER_FILES.items():
        file = Path(name).name
        host[name] = download(DRIVER + file, directory / file, digest).read_bytes()
    return host


def _run(*args, message=PREP, capture=False, timeout=90):
    # Select local rootless Podman even if the desktop shell has a remote
    # Docker profile. Never run dnf, cmake, or an installation on the host.
    env = {k: v for k, v in os.environ.items()
           if not k.startswith(("DBX_", "CONTAINER_", "DOCKER_", "PODMAN_"))}
    env.update(DBX_CONTAINER_MANAGER="podman", DBX_NON_INTERACTIVE="1",
               PATH="/usr/bin:/bin", LC_ALL="C.UTF-8")
    try:
        result = subprocess.run(args, env=env, text=True, timeout=timeout, check=True,
                                stdout=subprocess.PIPE if capture else None)
    except (OSError, subprocess.SubprocessError) as error:
        raise RuntimeError(message) from error
    return (result.stdout or "").strip()


def _versions():
    if os.geteuid() == 0 or platform.machine() != "x86_64":
        raise RuntimeError("Use a regular desktop account on x86-64 Bazzite.")
    fedora = platform.freedesktop_os_release().get("VERSION_ID", "")
    kwin = _run(RPM, "-qf", "/usr/bin/kwin_wayland", "--qf", "%{VERSION}", capture=True, message=MISMATCH)
    qt = _run(RPM, "-q", "qt6-qtbase.x86_64", "--qf", "%{VERSION}", capture=True, message=MISMATCH)
    if not re.fullmatch(r"[4-9][0-9]", fedora) or not all(
            re.fullmatch(r"6\.\d+\.\d+(?:\.\d+)?", v) for v in (kwin, qt)):
        raise RuntimeError(MISMATCH)
    if _run(PODMAN, "info", "--format", "{{.Host.Security.Rootless}}", capture=True) != "true":
        raise RuntimeError(PREP)
    return fedora, kwin, qt


def _identity(name, nonce):
    # Never reuse or remove a container merely because its name matched.
    try:
        info, = json.loads(_run(PODMAN, "container", "inspect", name, capture=True))
        identity = info["Id"]
        if info["Config"]["Labels"][LABEL] == nonce and re.fullmatch("[a-f0-9]{64}", identity):
            return identity
    except (KeyError, ValueError, TypeError):
        pass
    raise RuntimeError(PREP)


def _compile(source, versions, progress):
    fedora, kwin, qt = versions
    nonce = token_hex(16)
    name = "wired-kwin-" + nonce
    home = source.parent / "builder-home"
    home.mkdir(mode=0o700)
    progress(f"Preparing a temporary Fedora {fedora} build environment")
    box = None
    try:
        _run(DISTROBOX, "create", "--name", name, "--image", "registry.fedoraproject.org/fedora-toolbox:" + fedora,
             "--yes", "--no-entry", "--home", str(home), "--volume", f"{source}:{LAYER}:rw",
             "--additional-flags", f"--label={LABEL}={nonce}", timeout=900)
        box = _identity(name, nonce)
        _run(DISTROBOX, "enter", "--name", name, "--no-tty", "--no-workdir", "--", "/usr/bin/true", timeout=900)
        # Distrobox binds a custom home and source directory under /var/tmp.
        # Verify keep-id mapping and writable access before the large download.
        user = f"{os.getuid()}:{os.getgid()}"
        _run(PODMAN, "exec", "--user", user, "--workdir", LAYER, box, "/usr/bin/test", "-w", ".",
             message="The build directory is not writable inside Distrobox. Check rootless Podman access.")
        progress(f"Installing KWin {kwin} and Qt {qt} build tools inside the container")
        # UID 0 exists only in this rootless container's user namespace.
        # Keep the package manager away from the bind-mounted user home.
        _run(PODMAN, "exec", "--user", "0", "--workdir", "/", "--env", "HOME=/root",
             box, "/usr/bin/dnf", "install", "-y",
             "kwin-devel-" + kwin, "qt6-qtbase-devel-" + qt, *DEPS, timeout=1200,
             message="Build dependencies unavailable. Check Fedora repository access. " + MISMATCH)
        for package, expected in [("kwin-devel.x86_64", kwin), ("qt6-qtbase-devel.x86_64", qt)]:
            version = _run(PODMAN, "exec", "--user", user, "--workdir", LAYER,
                           box, RPM, "-q", package, "--qf", "%{VERSION}",
                           capture=True, message=MISMATCH)
            if version != expected:
                raise RuntimeError(MISMATCH)
        progress("Compiling the Breezy desktop effect and settings panel")
        _run(PODMAN, "exec", "--user", user, "--workdir", LAYER, box,
             *compiler(home),
             timeout=1200, message="The Breezy plugin did not compile. Check the build output for missing dependencies.")
    finally:
        if box is None:
            # Creation may have been interrupted after the container was made.
            try:
                box = _identity(name, nonce)
            except RuntimeError:
                pass
        if box:
            _run(PODMAN, "rm", "--force", box, message="Temporary container cleanup failed. Check Podman before retrying.")


def _plugin(source):
    path = source / "out/breezyKWinPlugin-x86_64.tar.gz"
    if (path.is_symlink() or path.parent.is_symlink() or not path.is_file()
            or path.stat().st_size > 64 * 1024**2):
        raise RuntimeError(INVALID)
    payload = path.read_bytes()
    # Upstream extracts this CPack archive and copies its usr/ into ~/.local.
    # Reject links, special files, escapes, duplicate paths and missing plugins.
    seen, size, plugins = set(), 0, set()
    expected = {"kwin/effects/plugins/breezy_desktop.so", "plasma/kcms/breezy_desktop_config.so"}
    with tarfile.open(fileobj=BytesIO(payload), mode="r:gz") as archive:
        for member in archive:
            entry = PurePosixPath(member.name)
            size += member.size
            if (not (member.isfile() or member.isdir()) or member.name != str(entry)
                    or ".." in entry.parts or entry in seen or len(seen) >= 4096 or size > 128 * 1024**2
                    or entry.parts[:2] != ("breezy_desktop", "usr") or member.mode & 0o7000):
                raise RuntimeError(INVALID)
            seen.add(entry)
            if member.isdir():
                continue
            relative = entry.relative_to("breezy_desktop/usr").as_posix()
            module = re.fullmatch(r"lib(?:64)?/qt6/plugins/(.+)", relative)
            if module and module[1] in expected:
                plugins.add(module[1])
            elif not (relative.startswith("share/kwin/effects/breezy_desktop/")
                      or relative in {"share/applications/breezy_desktop.desktop",
                                      "share/icons/hicolor/scalable/apps/com.xronlinux.BreezyDesktop.svg"}):
                raise RuntimeError(INVALID)
    if plugins != expected:
        raise RuntimeError(INVALID)
    return payload


def _package(directory, files):
    path = directory / "breezyKWin-x86_64.tar.gz"
    with tarfile.open(path, "x:gz", compresslevel=1) as archive:
        for name, data in files.items():
            item = tarfile.TarInfo("breezy_kwin/" + name)
            item.size = len(data)
            item.mode = 0o755 if name.startswith("bin/") else 0o644
            archive.addfile(item, BytesIO(data))
    return path


def build(directory: Path, progress) -> Path:
    """Return a verified package in the caller's private temporary folder."""
    directory = directory.resolve(strict=True)
    info = directory.stat()
    if (not re.fullmatch(r"/[a-zA-Z0-9_./-]+", str(directory))
            or not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077):
        raise RuntimeError("A private build directory with a simple path is required.")
    try:
        versions = _versions()
        progress("Verifying Breezy source, artwork and XR driver")
        source = directory / "plugin"
        source.mkdir(mode=0o700)
        files = _stage(directory, source)
        _compile(source, versions, progress)
        progress("Checking the compiled plugin")
        files["breezyKWinPlugin.tar.gz"] = _plugin(source)
        return _package(directory, files)
    except (OSError, tarfile.TarError, KeyError) as error:
        raise RuntimeError(INVALID) from error
