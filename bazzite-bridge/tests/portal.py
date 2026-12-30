#!/usr/bin/python3
"""End-to-end test on private buses. Never connects to the real desktop portal."""
import contextlib
import json
import os
from pathlib import Path
import signal
import socket
import subprocess as sp
import sys
import tempfile
import time

import dbus
import dbus.service
from dbus.mainloop.glib import DBusGMainLoop
from gi.repository import GLib

DESKTOP = "/org/freedesktop/portal/desktop"
PORTAL = "org.freedesktop.portal."
CAST = PORTAL + "ScreenCast"
REMOTE = PORTAL + "RemoteDesktop"
SAVER = "org.gnome.ScreenSaver"
PROPS = "org.freedesktop.DBus.Properties"
BINARY = Path(__file__).resolve().parents[1] / "target/debug/screen-bridge"


class Request(dbus.service.Object):
    @dbus.service.signal(PORTAL + "Request", signature="ua{sv}")
    def Response(self, code, data):
        pass


class Session(dbus.service.Object):
    closed = False

    @dbus.service.method(PORTAL + "Session", in_signature="", out_signature="")
    def Close(self):
        self.closed = True

    @dbus.service.signal(PORTAL + "Session", signature="a{sv}")
    def Closed(self, data):
        pass


class Screen(dbus.service.Object):
    @dbus.service.method(SAVER, in_signature="", out_signature="b")
    def GetActive(self):
        return False

    @dbus.service.signal(SAVER, signature="b")
    def ActiveChanged(self, locked):
        pass


class IdleManager(dbus.service.Object):
    def __init__(self, bus):
        super().__init__(bus, "/org/gnome/SessionManager")
        self.clients = []

    @dbus.service.method("org.gnome.SessionManager", in_signature="ss", out_signature="o")
    def RegisterClient(self, app, startup):
        # The private accessibility bus also registers with GNOME on startup.
        return "/org/gnome/SessionManager/Client1"

    @dbus.service.method("org.gnome.SessionManager", in_signature="susu", out_signature="u", sender_keyword="sender")
    def Inhibit(self, app, window, reason, flags, sender):
        assert app == "Screen Viewer" and flags == 8
        assert not any(self.connection.name_has_owner(client) for client in self.clients)
        self.clients.append(sender)
        return len(self.clients)


class Login(dbus.service.Object):
    @dbus.service.signal("org.freedesktop.login1.Manager", signature="b")
    def PrepareForSleep(self, sleeping):
        pass


class Portal(dbus.service.Object):
    @dbus.service.method(PROPS, in_signature="ss", out_signature="v")
    def Get(self, interface, key):
        return dbus.UInt32({"version": 5, "AvailableDeviceTypes": 3, "AvailableSourceTypes": 7, "AvailableCursorModes": 7}[key])

    @dbus.service.method(PROPS, in_signature="s", out_signature="a{sv}")
    def GetAll(self, interface):
        return {k: self.Get(interface, k) for k in ("version", "AvailableDeviceTypes", "AvailableSourceTypes", "AvailableCursorModes")}

    def respond(self, options, data, code=0):
        path = f"{DESKTOP}/request/{self.owner}/{options['handle_token']}"
        request = Request(self.connection, path)
        GLib.timeout_add(30, request.Response, code, data)
        return path

    @dbus.service.method(CAST, in_signature="a{sv}", out_signature="o", sender_keyword="sender")
    def CreateSession(self, options, sender):
        self.owner = sender[1:].replace(".", "_")
        path = f"{DESKTOP}/session/{self.owner}/{options['session_handle_token']}"
        self.session = Session(self.connection, path)
        if self.mode == "--jarvis-extend":
            self.monitors[path] = self.session
        return self.respond(options, {"session_handle": path})

    @dbus.service.method(CAST, in_signature="oa{sv}", out_signature="o")
    def SelectSources(self, session, options):
        assert not options["multiple"] and not options["persist_mode"]
        assert options["types"] == (4 if self.mode == "--jarvis-extend" else 1 if self.mode.startswith("control") else 3) and options["cursor_mode"] == 2
        return self.respond(options, {})

    @dbus.service.method(CAST, in_signature="osa{sv}", out_signature="o")
    def Start(self, session, parent, options):
        if self.mode == "cancel":
            return self.respond(options, {}, 1)
        props = {} if self.mode == "lock" else {"pipewire-serial": dbus.UInt64(self.serial)}
        streams = dbus.Array([(self.node, props)], signature="(ua{sv})")
        return self.respond(options, {"streams": streams})

    @dbus.service.method(CAST, in_signature="oa{sv}", out_signature="h")
    def OpenPipeWireRemote(self, session, options):
        assert self.mode != "cancel"
        self.opened = True
        if self.mode != "--jarvis-extend": self.linked = set()
        if self.mode == "--jarvis-extend":
            self.write_layout()
        GLib.timeout_add(40, self.link)
        with socket.socket(socket.AF_UNIX) as sock:
            sock.connect(os.environ["PIPEWIRE_RUNTIME_DIR"] + "/pipewire-0")
            return dbus.types.UnixFd(sock.fileno())

    def link(self):
        # No host session manager. Wire only the synthetic source to this reader.
        inputs = sp.check_output(["pw-link", "-iI"], text=True).splitlines()
        index = len(self.monitors) if self.mode == "--jarvis-extend" else 1
        if len(inputs) < index:
            return True
        port = next(line.split()[0] for line in inputs if line.split()[0] not in self.linked)
        self.linked.add(port)
        source = "fixture" if index == 1 else "fixture2"
        sp.run(["pw-link", source + ":capture_1", port], check=True)
        if self.mode == "stream-lock":
            GLib.timeout_add(3200, self.screen.ActiveChanged, True)
        if self.mode == "lock":
            GLib.timeout_add(900, self.screen.ActiveChanged, True)
        if self.mode == "sleep":
            GLib.timeout_add(900, self.login.PrepareForSleep, True)
        if self.mode == "interrupt":
            GLib.timeout_add(900, self.child.send_signal, signal.SIGINT)
        if self.mode == "revoke":
            GLib.timeout_add(900, self.session.Closed, {})
        return False

    def stream(self, mode):
        self.mode, self.opened, self.session = mode, False, None
        # Intercept the launch in this private test directory. Playwright
        # opens the exact URL requested by the bridge, without a real window.
        directory = Path(os.environ["XDG_RUNTIME_DIR"])
        stub = directory / "flatpak"
        stub.write_text('#!/bin/sh\nprintf "%s\\n" "$@" > "$XDG_RUNTIME_DIR/viewer-args"\n')
        stub.chmod(0o700)
        if mode in ("--jarvis", "--jarvis-extend"):
            desktop = BINARY.parents[3] / "desktop"
            cmd = ["node_modules/.bin/electron", "--ozone-platform=x11", "scripts/desktop-smoke.cjs"]
            env = {**os.environ, "GIO_USE_VFS": "local", "TEST_ROOM": "1", "TEST_MIRROR": mode, "TEST_LOOPBACK": "1",
                   "FIXTURE_BUS": os.environ["DBUS_SESSION_BUS_ADDRESS"]}
            with process(cmd, cwd=desktop, env=env) as child:
                deadline = time.monotonic() + 140
                while child.poll() is None:
                    GLib.MainContext.default().iteration(False)
                    time.sleep(0.003)
                    assert time.monotonic() < deadline, "Desktop did not stop"
                assert child.returncode == 0 and self.opened and self.session.closed
            print("PASS private desktop portal opened and released")
            return
        with process(["node", "tests/stream.cjs", mode], cwd=BINARY.parents[2],
                     env={**os.environ, "GIO_USE_VFS": "local", "BRIDGE": str(BINARY), "TEST_BIND": os.environ["TEST_BIND"] if mode.startswith("control") else "",
                          "PATH": str(directory) + os.pathsep + os.environ["PATH"],
                          "FIXTURE_BUS": os.environ["DBUS_SESSION_BUS_ADDRESS"]}) as child:
            deadline = time.monotonic() + int(os.environ.get("SOAK_SECONDS", 0)) + (82 if mode == "stream-voice" else 32)
            while child.poll() is None:
                GLib.MainContext.default().iteration(False)
                time.sleep(0.003)
                assert time.monotonic() < deadline, "Stream did not stop"
            assert child.returncode == 0 and self.opened == (mode != "control-denied") and self.session.closed, mode

    def check(self, mode):
        self.mode, self.opened, self.session = mode, False, None
        seconds = "2" if mode == "normal" else "30"
        with process([BINARY, "capture", "--seconds", seconds], stdout=sp.PIPE, text=True) as child:
            self.child = child
            deadline = time.monotonic() + 13
            while child.poll() is None:
                GLib.MainContext.default().iteration(False)
                time.sleep(0.003)
                assert time.monotonic() < deadline, "Capture did not stop"
            output = child.stdout.read()
            print(mode, output.split("frames decoded locally")[-1].strip(), flush=True)
            assert child.returncode == 0 and self.session.closed
            assert self.opened == (mode != "cancel")
            assert ("1280x720" in output) == self.opened
            assert {"normal": "Capture finished", "cancel": "Selection cancelled",
                    "sleep": "Power state changed", "interrupt": "Stopped.",
                    "lock": "Screen lock changed", "revoke": "Portal session closed"}[mode] in output


class ControlledPortal(Portal):
    def __init__(self, *args):
        super().__init__(*args)
        self.events = []
        self.linked = set()
        self.monitors = {}
        self.cursor = [500, 400]

    def write_layout(self):
        file = Path(os.environ["XDG_RUNTIME_DIR"], "layout.json")
        tmp = file.with_suffix(".tmp")
        tmp.write_text(json.dumps([len(self.monitors), *self.cursor]))
        tmp.replace(file)

    @dbus.service.method(REMOTE, in_signature="a{sv}", out_signature="o", sender_keyword="sender")
    def CreateSession(self, options, sender):
        return super().CreateSession(options, sender)

    @dbus.service.method(REMOTE, in_signature="oa{sv}", out_signature="o")
    def SelectDevices(self, session, options):
        assert options["types"] == (2 if self.mode == "--jarvis-extend" else 3) and not options["persist_mode"]
        return self.respond(options, {})

    @dbus.service.method(REMOTE, in_signature="osa{sv}", out_signature="o")
    def Start(self, session, parent, options):
        if self.mode == "control-denied":
            return self.respond(options, {}, 1)
        props = {"pipewire-serial": dbus.UInt64(self.serial), "source_type": dbus.UInt32(1),
                 "size": dbus.Struct((960, 540), signature="ii")}
        extend = self.mode == "--jarvis-extend"
        if extend:
            if len(self.monitors) == 2:
                self.node, self.serial = self.second
                props["pipewire-serial"] = dbus.UInt64(self.serial)
            props["source_type"] = dbus.UInt32(4)
            del props["size"]  # virtual output negotiated by PipeWire
        streams = dbus.Array([(self.node, props)], signature="(ua{sv})")
        return self.respond(options, {"streams": streams, "devices": dbus.UInt32(2 if extend else 3)})

    @dbus.service.method(REMOTE, in_signature="oa{sv}dd", out_signature="")
    def NotifyPointerMotion(self, session, options, dx, dy):
        if self.mode.startswith("control"):
            assert abs(dx) <= 2048 and abs(dy) <= 2048
            self.events.append(("relative", dx, dy))
            return
        assert self.mode == "--jarvis-extend" and abs(dx) <= 6000 and abs(dy) < 1200
        self.cursor[0] += dx
        self.cursor[1] += dy
        self.write_layout()
        self.events.append(("return" if abs(dx) > 1000 else "drag", round(dx), round(dy)))

    @dbus.service.method(REMOTE, in_signature="oa{sv}udd", out_signature="")
    def NotifyPointerMotionAbsolute(self, session, options, node, x, y):
        w, h = (1920, 1080) if self.mode == "--jarvis-extend" else (960, 540)
        if self.mode == "--jarvis-extend":
            index = list(self.monitors).index(session) + 1
            assert node == (self.first if index == 1 else self.second[0])
            self.cursor = [index*w+x,y]
            self.write_layout()
        else:
            assert node == self.node
        assert 0 <= x < w and 0 <= y < h
        self.events.append(("move", round(x), round(y)))

    @dbus.service.method(REMOTE, in_signature="oa{sv}iu", out_signature="")
    def NotifyKeyboardKeycode(self, session, options, key, state):
        self.events.append(("key", int(key), int(state)))
        if self.mode == "control-lock" and key == 30 and state == 0:
            GLib.timeout_add(300, self.screen.ActiveChanged, True)

    @dbus.service.method(REMOTE, in_signature="oa{sv}iu", out_signature="")
    def NotifyPointerButton(self, session, options, button, state):
        self.events.append(("button", int(button), int(state)))

    @dbus.service.method(REMOTE, in_signature="oa{sv}ui", out_signature="")
    def NotifyPointerAxisDiscrete(self, session, options, axis, steps):
        self.events.append(("wheel", int(axis), int(steps)))

    def verify(self):
        if self.mode == "control-denied":
            assert not self.events and not self.opened
            print("PASS denied control grant")
            return
        if self.mode == "--jarvis-extend":
            assert len(self.monitors) == 2 and all(s.closed for s in self.monitors.values())
            actions = [e[0] for e in self.events]
            click = ["move", "button", "button", "return"]
            drag = ["move", "button"] + ["drag"] * 13 + ["button", "return"]
            assert actions == ["move"] + click + drag + click * 2 + ["move"], self.events
            assert [e for e in self.events if e[0] == "button"] == [("button", 272, 1), ("button", 272, 0)] * 4
            assert self.events[-1] == ("move", 960, 540), self.events
            print("PASS two independent displays, drag, focus switch, palm sequence, return and no keys")
            return
        assert ("move", 480, 270) in self.events, self.events
        actions = [e for e in self.events if e[0] != "move"]
        assert actions == [
            ("relative", 1500, -60),
            ("button", 272, 1), ("button", 273, 1), ("button", 273, 0), ("button", 272, 0),
            ("key", 56, 1), ("key", 29, 1), ("key", 106, 1), ("key", 106, 0),
            ("key", 29, 0), ("key", 56, 0),
            ("key", 29, 1), ("key", 42, 1), ("key", 42, 0), ("key", 29, 0),
            ("key", 17, 1), ("button", 272, 1), ("button", 272, 0), ("key", 17, 0),
            ("button", 272, 1), ("button", 272, 0),
            ("button", 273, 1), ("button", 273, 0),
            ("wheel", 0, 2), ("key", 33, 1), ("key", 33, 0),
            ("key", 42, 1), ("key", 42, 0), ("key", 29, 1), ("key", 29, 0),
            ("key", 30, 1), ("key", 30, 0),
        ], actions
        print("PASS relative motion, overlapping buttons, swipe, lock loss, windowed input and release")


@contextlib.contextmanager
def process(args, **kwargs):
    with sp.Popen(args, **kwargs) as proc:
        try:
            yield proc
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(3)
                except sp.TimeoutExpired:
                    proc.kill()


def main():
    if sys.argv[1:] == ["--stream"]:
        # PipeWire test sinks are single-use. Give each viewer a fresh graph.
        for mode in ("stream-disconnect", "stream-lock"):
            sp.run([sys.executable, __file__, mode], check=True)
        print("PASS isolated portal streaming")
        return
    DBusGMainLoop(set_as_default=True)
    with contextlib.ExitStack() as stack:
        def run(*args, **kw):
            return stack.enter_context(process(args, **kw))

        directory = stack.enter_context(tempfile.TemporaryDirectory())
        # No realtime scheduling or RTKit service on these private test buses.
        for name in ("client", "pipewire"):
            config = Path(directory, "pipewire", name + ".conf.d")
            config.mkdir(parents=True)
            (config / "fixture.conf").write_text("context.properties = { module.rt = false }")
        os.environ.update(XDG_CONFIG_HOME=directory,XDG_RUNTIME_DIR=directory, PIPEWIRE_RUNTIME_DIR=directory, PIPEWIRE_REMOTE="pipewire-0")
        daemon = run("dbus-daemon", "--session", "--nofork", "--print-address=1", stdout=sp.PIPE, text=True)
        address = daemon.stdout.readline().strip()
        assert address.startswith("unix:")
        os.environ.update(DBUS_SESSION_BUS_ADDRESS=address, DBUS_SYSTEM_BUS_ADDRESS=address)
        bus = dbus.bus.BusConnection(address)
        for name in (PORTAL + "Desktop", SAVER, "org.freedesktop.login1", "org.gnome.SessionManager"):
            assert bus.request_name(name) == 1
        idle = IdleManager(bus)
        extension = sys.argv[1:] == ["--jarvis-extend"]
        portal = (ControlledPortal if extension or (len(sys.argv) == 2 and sys.argv[1].startswith("control")) else Portal)(bus, DESKTOP)
        portal.login = Login(bus, "/org/freedesktop/login1")
        portal.screen = Screen(bus, "/org/gnome/ScreenSaver")
        run("pipewire")
        for _ in range(100):
            if Path(directory, "pipewire-0").exists():
                break
            time.sleep(0.02)
        run("gst-launch-1.0", "-q", "videotestsrc", "pattern=ball", "is-live=true", "!",
            "video/x-raw,format=BGRx,width=1920,height=1080,framerate=30/1" if extension else
            "video/x-raw,format=BGRx,width=1280,height=720,framerate=30/1", "!", "pipewiresink",
            "mode=provide", "client-name=fixture", "stream-properties=props,node.name=fixture,media.class=Video/Source")
        for _ in range(50):
            nodes = [n for n in json.loads(sp.check_output(["pw-dump"]))
                     if n["type"].endswith(":Node") and n["info"]["props"].get("node.name") == "fixture"]
            if nodes:
                break
            time.sleep(0.04)
        node, = nodes
        portal.node, portal.serial = node["id"], node["info"]["props"]["object.serial"]
        if extension:
            portal.first = portal.node
            run("gst-launch-1.0", "-q", "videotestsrc", "pattern=smpte", "is-live=true", "!",
                "video/x-raw,format=BGRx,width=1920,height=1080,framerate=30/1", "!", "pipewiresink",
                "mode=provide", "client-name=fixture2", "stream-properties=props,node.name=fixture2,media.class=Video/Source")
            for _ in range(50):
                nodes = [n for n in json.loads(sp.check_output(["pw-dump"]))
                         if n["type"].endswith(":Node") and n["info"]["props"].get("node.name") == "fixture2"]
                if nodes:
                    break
                time.sleep(0.04)
            node, = nodes
            portal.second = node["id"], node["info"]["props"]["object.serial"]
        if len(sys.argv) == 2:
            portal.stream(sys.argv[1])
            if isinstance(portal, ControlledPortal):
                portal.verify()
            assert len(idle.clients) == (2 if sys.argv[1] in ("control", "control-lock") else 0)
            assert not any(bus.name_has_owner(client) for client in idle.clients)
            return
        for mode in ("cancel", "normal", "lock", "revoke", "sleep", "interrupt"):
            portal.check(mode)
        print("PASS isolated screen capture")


if __name__ == "__main__":
    main()
