"""Simulated sysfs, KScreen and busctl responses. No live session or commands."""
import importlib.util
import io
import json
from pathlib import Path
from types import SimpleNamespace
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("kde", Path(__file__).resolve().parents[1] / "kde.py")
kde = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kde)


def screen(name):
    return dict(name=name, connected=True, enabled=True, currentModeId="0", replicationSource=0,
                size=dict(width=1920, height=1080))


class Plasma(unittest.TestCase):
    def setUp(self):
        env = dict(XDG_CURRENT_DESKTOP="KDE", KDE_SESSION_VERSION="6", WAYLAND_DISPLAY="wayland-0",
                   XDG_SESSION_TYPE="wayland", XDG_SESSION_CLASS="user")
        self.enterContext(patch.dict(kde.os.environ, env))
        self.enterContext(patch.object(kde.sys, "platform", "linux"))
        self.enterContext(patch.object(kde.os, "geteuid", return_value=1000))
        self.lock = self.enterContext(patch.object(kde.socket, "socket")).return_value.__enter__.return_value
        self.enterContext(patch.object(kde.time, "sleep"))
        self.ports = self.enterContext(patch.object(kde, "physical_outputs", return_value=["DP-1"]))
        self.usb = self.enterContext(patch.object(kde, "wired", return_value=True))
        self.enterContext(patch.object(kde.subprocess, "run", side_effect=self.command))
        self.outputs = [screen("eDP-1"), screen("DP-1")]
        self.effects = ["breezy_desktop"]
        self.locked = False
        self.requests = 0
        self.rows = []
        self.on_add = self.create

    def create(self):
        name = "BreezyDesktop_" + str(len(self.rows) + 1)
        self.rows.append({"type": "a{sv}", "data": {"id": {"type": "s", "data": name}}})
        self.outputs.append(screen("Virtual-" + name))

    def command(self, cmd, **kwargs):
        self.assertGreater(kwargs["timeout"], 0)
        self.assertLessEqual(kwargs["timeout"], 2)
        if cmd == ["/usr/bin/kscreen-doctor", "--json"]:
            data = dict(outputs=self.outputs)
        else:
            self.assertEqual(cmd[:3], ["/usr/bin/busctl", "--user", "--json=short"])
            if cmd[-1] == "activeEffects":
                self.assertEqual(cmd[-5:-1], ["get-property", *kde.EFFECTS])
                data = dict(type="as", data=self.effects)
            elif cmd[-1] == "GetActive":
                self.assertEqual(cmd[-5:-1], ["call", *kde.LOCK])
                data = dict(type="b", data=[self.locked])
            else:
                self.assertEqual(cmd[5:9], ["call", *kde.BREEZY])
                if cmd[9:] != ["ListVirtualDisplays"]:
                    self.assertEqual(cmd[9:], ["AddVirtualDisplay", "ii", "1920", "1080"])
                    self.requests += 1
                    self.on_add()
                data = dict(type="av", data=[self.rows])
        return SimpleNamespace(stdout=json.dumps(data))

    def test_real_parser_uses_only_valid_connected_display_names_and_usb_ids(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            port = root / "card1-DP-1"
            port.mkdir()
            (port / "status").write_text("connected\n")
            edid = bytearray(128)
            edid[:8] = b"\0\xff\xff\xff\xff\xff\xff\0"
            edid[72:90] = b"\0\0\0\xfc\0xbx a01+\n    "
            edid[-1] = -sum(edid) % 256
            (port / "edid").write_bytes(edid)
            self.assertEqual(list(self.ports_original(root)), ["DP-1"])
            edid[-1] ^= 1
            (port / "edid").write_bytes(edid)
            self.assertEqual(list(self.ports_original(root)), [])
            (port / "idVendor").write_text("3318\n")
            (port / "idProduct").write_text("0442\n")
            self.assertTrue(self.usb_original(root))
            (port / "idProduct").write_text("ffff\n")
            self.assertFalse(self.usb_original(root))

    ports_original = staticmethod(kde.physical_outputs)
    usb_original = staticmethod(kde.wired)

    def test_read_only_and_idempotent_fill(self):
        state = kde.run("check", 3)
        self.assertTrue(state["connected"] and state["canStart"])
        self.assertEqual(state["screens"], 1)
        self.assertEqual(self.requests, 0)
        self.assertEqual(kde.run("start", 3)["state"], "ready")
        self.assertEqual(kde.run("start", 2)["screens"], 3)
        self.assertEqual(self.requests, 2)

    def test_one_missing_and_disabled_outputs(self):
        self.create()
        self.outputs[-1]["enabled"] = False
        self.assertFalse(kde.run("start", 3)["canStart"])
        self.assertEqual(self.requests, 0)
        self.outputs[-1]["enabled"] = True
        self.assertEqual(kde.run("start", 3)["screens"], 3)
        self.assertEqual(self.requests, 1)

    def test_no_additions_without_all_signals(self):
        self.locked = True
        self.assertFalse(kde.run("start", 3)["canStart"])
        self.locked = False
        self.effects.clear()
        self.assertFalse(kde.run("start", 3)["canStart"])
        self.effects.append("breezy_desktop")
        self.usb.return_value = False
        self.assertFalse(kde.run("start", 3)["canStart"])
        self.usb.return_value = True
        self.outputs[1]["replicationSource"] = 1
        self.assertFalse(kde.run("start", 3)["canStart"])
        self.outputs[1]["replicationSource"] = 0
        self.outputs[1]["size"]["width"] = 3840
        self.assertFalse(kde.run("start", 3)["canStart"])
        self.ports.return_value = []
        self.assertFalse(kde.run("start", 3)["connected"])
        self.assertEqual(self.requests, 0)

    def test_unplug_mid_request(self):
        def unplug():
            self.create()
            self.ports.return_value = []
        self.on_add = unplug
        self.assertFalse(kde.run("start", 3)["connected"])
        self.assertEqual(self.requests, 1)

    def test_no_blind_retry_or_malformed_response(self):
        self.on_add = lambda: None
        self.assertFalse(kde.run("start", 3)["canStart"])
        self.rows.append({"type": "a{sv}", "data": {}})
        self.assertEqual(kde.run("start", 3)["state"], "blocked")
        self.assertEqual(self.requests, 1)

    def test_no_duplicate_request_while_busy(self):
        self.lock.bind.side_effect = OSError()
        self.assertFalse(kde.run("start", 3)["canStart"])
        self.assertEqual(self.requests, 0)

    def test_timeout_and_privacy(self):
        def fail():
            raise kde.subprocess.TimeoutExpired("private-path", 2)
        self.on_add = fail
        with patch.object(kde.sys, "argv", ["kde.py", "start", "--screens", "3"]), \
                patch.object(kde.sys, "stdout", io.StringIO()) as out:
            kde.main()
        self.assertNotIn("private-path", out.getvalue())
        self.assertEqual(json.loads(out.getvalue())["state"], "blocked")
        self.assertEqual(self.requests, 1)

    def test_require_host_session(self):
        with patch.dict(kde.os.environ, XDG_SESSION_TYPE="x11"):
            self.assertEqual(kde.run("start", 3)["state"], "blocked")
        self.ports.assert_not_called()
        self.assertEqual(self.requests, 0)
