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


class Login(dbus.service.Object):
    @dbus.service.signal("org.freedesktop.login1.Manager", signature="b")
    def PrepareForSleep(self, sleeping):
        pass


class Portal(dbus.service.Object):
    @dbus.service.method(PROPS, in_signature="ss", out_signature="v")
    def Get(self, interface, key):
        return dbus.UInt32({"version": 5, "AvailableSourceTypes": 7, "AvailableCursorModes": 7}[key])

    @dbus.service.method(PROPS, in_signature="s", out_signature="a{sv}")
    def GetAll(self, interface):
        return {k: self.Get(interface, k) for k in ("version", "AvailableSourceTypes", "AvailableCursorModes")}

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
        return self.respond(options, {"session_handle": path})

    @dbus.service.method(CAST, in_signature="oa{sv}", out_signature="o")
    def SelectSources(self, session, options):
        assert not options["multiple"] and not options["persist_mode"]
        assert options["types"] == 3 and options["cursor_mode"] == 2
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
        GLib.timeout_add(40, self.link)
        with socket.socket(socket.AF_UNIX) as sock:
            sock.connect(os.environ["PIPEWIRE_RUNTIME_DIR"] + "/pipewire-0")
            return dbus.types.UnixFd(sock.fileno())

    def link(self):
        # No host session manager. Wire only the synthetic source to this reader.
        inputs = sp.check_output(["pw-link", "-i"], text=True).splitlines()
        if not inputs:
            return True
        sp.run(["pw-link", "fixture:capture_1", inputs[0]], check=True)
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
        with process(["node", "tests/stream.cjs", mode], cwd=BINARY.parents[2],
                     env={**os.environ, "GIO_USE_VFS": "local", "BRIDGE": str(BINARY), "TEST_BIND": "",
                          "PATH": str(directory) + os.pathsep + os.environ["PATH"],
                          "FIXTURE_BUS": os.environ["DBUS_SESSION_BUS_ADDRESS"]}) as child:
            deadline = time.monotonic() + (82 if mode == "stream-voice" else 32)
            while child.poll() is None:
                GLib.MainContext.default().iteration(False)
                time.sleep(0.003)
                assert time.monotonic() < deadline, "Stream did not stop"
            assert child.returncode == 0 and self.opened and self.session.closed, mode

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
        for name in (PORTAL + "Desktop", SAVER, "org.freedesktop.login1"):
            assert bus.request_name(name) == 1
        portal = Portal(bus, DESKTOP)
        portal.login = Login(bus, "/org/freedesktop/login1")
        portal.screen = Screen(bus, "/org/gnome/ScreenSaver")
        run("pipewire")
        for _ in range(100):
            if Path(directory, "pipewire-0").exists():
                break
            time.sleep(0.02)
        run("gst-launch-1.0", "-q", "videotestsrc", "pattern=ball", "is-live=true", "!",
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
        if len(sys.argv) == 2:
            portal.stream(sys.argv[1])
            return
        for mode in ("cancel", "normal", "lock", "revoke", "sleep", "interrupt"):
            portal.check(mode)
        print("PASS isolated screen capture")


if __name__ == "__main__":
    main()
