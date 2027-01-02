#!/usr/bin/env python3
"""Check Plasma's active XREAL workspace or ask Breezy for missing outputs."""
import argparse
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import time

# Same KWin service, object and methods as Breezy's settings panel.
BREEZY = ("org.kde.KWin", "/com/xronlinux/BreezyDesktop", "com.xronlinux.BreezyDesktop")
EFFECTS = ("org.kde.KWin", "/Effects", "org.kde.kwin.Effects")
LOCK = ("org.freedesktop.ScreenSaver", "/ScreenSaver", "org.freedesktop.ScreenSaver")
MODELS = {"xbx a01+", "xbx a01", "xreal one", "xreal one pro", "xreal 1s", "one", "one pro",
          "nreal air", "air", "air 2", "air 2 pro", "air 2 ultra"}
PRODUCTS = {"0424", "0428", "0432", "0426", "0435", "0436", "0437", "0438", "043e", "043d", "0440", "0442"}
SETUP = "Enable Breezy Desktop in KDE Desktop Effects. For first setup on Bazzite, follow Breezy's Distrobox guide."
MISSING = "Connect the XREAL glasses with video and USB data. In KDE Display Configuration, extend the desktop."
SYNC = "Wait for KDE to finish updating. Check that every Breezy display is enabled and extended."


class Unavailable(Exception):
    """Only fixed messages are returned to the app. Never expose command output."""


def physical_outputs(drm=Path("/sys/class/drm")):
    """Match the base EDID display-name descriptor to a DRM connector. No serials are retained."""
    for port in drm.glob("card[0-9]*-*"):
        try:
            if (port / "status").read_text().strip() != "connected":
                continue
            with (port / "edid").open("rb") as stream:
                edid = stream.read(128)
        except OSError:
            continue
        if len(edid) != 128 or edid[:8] != b"\0\xff\xff\xff\xff\xff\xff\0" or sum(edid) % 256:
            continue
        for offset in (54, 72, 90, 108):
            if edid[offset:offset+5] == b"\0\0\0\xfc\0":
                name = edid[offset+5:offset+18].decode("ascii", "replace").strip("\0 \n").lower()
                if name in MODELS:
                    yield port.name.split("-", 1)[1]
                    break


def wired(usb=Path("/sys/bus/usb/devices")):
    for vendor in usb.glob("*/idVendor"):
        try:
            if (vendor.read_text().strip() == "3318" and
                    vendor.with_name("idProduct").read_text().strip() in PRODUCTS):
                return True
        except OSError:
            continue
    return False


def read_json(command, deadline, guidance):
    timeout = min(2, deadline - time.monotonic())
    if timeout <= 0:
        raise Unavailable("KDE did not respond in time. Check the display count before trying again.")
    try:
        result = subprocess.run(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                stderr=subprocess.DEVNULL, timeout=timeout, check=True)
        return json.loads(result.stdout)
    except (subprocess.SubprocessError, OSError, ValueError, RecursionError) as exc:
        raise Unavailable(guidance) from exc


def variant(value, kind):
    if not isinstance(value, dict) or value.get("type") != kind or "data" not in value:
        raise Unavailable("Unexpected desktop response. Check the installed KDE and Breezy versions.")
    return value["data"]


def bus(deadline, verb, service, method, kind, guidance, *args):
    reply = read_json(["/usr/bin/busctl", "--user", "--json=short", "--auto-start=no",
                       "--allow-interactive-authorization=no", verb, *service, method, *args],
                      deadline, guidance)
    data = variant(reply, kind)
    # A method returns a tuple of results. A property is already unwrapped.
    if verb == "call":
        if not isinstance(data, list) or len(data) != 1:
            raise Unavailable(guidance)
        return data[0]
    return data


def display_ids(items):
    ids = set()
    if not isinstance(items, list):
        raise Unavailable(SETUP)
    for item in items:
        row = variant(item, "a{sv}")
        if not isinstance(row, dict):
            raise Unavailable(SETUP)
        name = variant(row.get("id"), "s")
        if not isinstance(name, str) or not re.fullmatch(r"BreezyDesktop_[0-9]+", name) or name in ids:
            raise Unavailable(SYNC)
        ids.add(name)
    return ids


def extended(output):
    # New KScreen omits enabled for outputs which cannot be disabled.
    return (output.get("connected") is True and output.get("enabled", True) is True
            and output.get("replicationSource") == 0 and bool(output.get("currentModeId")))


def inspect(target, deadline):
    response = dict(connected=False, canStart=False, target=target, screens=0)

    def report(state, message):
        return dict(response, state=state, message=message)

    try:
        ports = list(physical_outputs())
        response["connected"] = bool(ports)
        ids = display_ids(bus(deadline, "call", BREEZY, "ListVirtualDisplays", "av", SETUP))
        if not ports:
            return report("waiting", MISSING)
        if len(ports) != 1:
            return report("blocked", "Connect one pair of XREAL glasses at a time.")
        guidance = "Check kscreen-doctor on the Plasma host, then check Display Configuration."
        config = read_json(["/usr/bin/kscreen-doctor", "--json"], deadline, guidance)
        outputs = config.get("outputs") if isinstance(config, dict) else None
        if not isinstance(outputs, list) or any(not isinstance(o, dict) or not isinstance(o.get("name"), str)
                                                for o in outputs):
            raise Unavailable(guidance)
        glasses = [o for o in outputs if o["name"] == ports[0] and extended(o)]
        if len(glasses) != 1:
            return report("waiting", MISSING)
        size = glasses[0].get("size")
        if not isinstance(size, dict) or (size.get("width"), size.get("height")) != (1920, 1080):
            return report("waiting", "Set the glasses to 1920 × 1080 in normal 2D mode and extend the desktop.")
        virtual = [o for o in outputs if "BreezyDesktop" in o["name"]]
        enabled = [o["name"].removeprefix("Virtual-") for o in virtual if extended(o)]
        response["screens"] = 1 + len(ids.intersection(enabled))
        if len(virtual) != len(ids) or set(enabled) != ids:
            response["updating"] = True
            return report("waiting", SYNC)
        if not wired():
            return report("waiting", "Video detected. Connect USB data directly to the XREAL glasses.")
        active = bus(deadline, "get-property", EFFECTS, "activeEffects", "as", SETUP)
        if not isinstance(active, list) or "breezy_desktop" not in active:
            return report("waiting", "Turn on XR in Breezy Desktop and finish calibration.")
        if bus(deadline, "call", LOCK, "GetActive", "b", "Check the Plasma screen locker.") is not False:
            return report("waiting", "Unlock the Plasma desktop to continue.")
        if response["screens"] >= target:
            return report("ready", "Breezy is active and KDE confirms the displays. Check head tracking in the glasses.")
        response["canStart"] = True
        return report("waiting", "Ready to add the missing displays through Breezy Desktop.")
    except Unavailable as exc:
        return dict(report("blocked", str(exc)), needsSetup=str(exc) == SETUP)


def start(target, deadline):
    # Auto-release on exit, including a timeout. No lock file or background process.
    with socket.socket(socket.AF_UNIX) as lock:
        try:
            lock.bind("\0spatial.breezy." + str(os.getuid()))
        except OSError:
            return dict(inspect(target, deadline), state="waiting", canStart=False,
                        message="Another display request may be running. Check again in a moment.")
        state = inspect(target, deadline)
        for _ in range(target - state["screens"]):
            if not state["canStart"]:
                break
            count = state["screens"]
            if not wired() or len(list(physical_outputs())) != 1:
                return dict(state, state="waiting", connected=False, canStart=False, screens=0, message=MISSING)
            try:
                bus(deadline, "call", BREEZY, "AddVirtualDisplay", "av",
                    "Check the display count in Breezy before trying again.", "ii", "1920", "1080")
            except Unavailable as exc:
                return dict(state, state="blocked", canStart=False, message=str(exc))
            # Ignore the add reply. Require a fresh enabled output in both
            # KScreen and Breezy before allowing the next request.
            for _ in range(8):
                time.sleep(.15)
                state = inspect(target, deadline)
                if not state.get("updating") and not (state["canStart"] and state["screens"] == count):
                    break
            if state["screens"] <= count:
                if state["canStart"]:
                    return dict(state, canStart=False, message=SYNC)
                break
        return state


def run(action, target):
    desktop = os.getenv("XDG_CURRENT_DESKTOP", "").upper().split(":")
    if (sys.platform != "linux" or os.geteuid() == 0 or "KDE" not in desktop
            or os.getenv("KDE_SESSION_VERSION") != "6" or os.getenv("XDG_SESSION_TYPE") != "wayland"
            or os.getenv("XDG_SESSION_CLASS", "user") != "user" or not os.getenv("WAYLAND_DISPLAY")):
        return dict(state="blocked", message="Run as your regular user in Plasma 6 Desktop Mode on Wayland.",
                    connected=False, canStart=False, screens=0, target=target)
    deadline = time.monotonic() + (9 if action == "start" else 4)
    return (start if action == "start" else inspect)(target, deadline)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("check", "start"))
    parser.add_argument("--screens", type=int, choices=(1, 2, 3), default=3)
    args = parser.parse_args()
    print(json.dumps(run(args.action, args.screens)))


if __name__ == "__main__":
    main()
