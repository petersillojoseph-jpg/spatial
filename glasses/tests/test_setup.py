"""The installer runs against a temporary user data directory, never a real login."""
import contextlib
import importlib.util
import io
import json
from pathlib import Path
import stat
import sys
import tempfile
import unittest
from unittest.mock import patch

source = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("wired_setup", source / "setup.py")
setup = importlib.util.module_from_spec(spec)
with patch.object(sys, "path", [str(source)] + sys.path):
    spec.loader.exec_module(setup)


class Installer(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        environment = patch.dict(setup.os.environ, XDG_DATA_HOME=temp.name, XDG_RUNTIME_DIR=temp.name)
        self.addCleanup(environment.stop)
        environment.start()
        self.path = setup.destination()
        self.pref = Path(temp.name) / "spatial-glasses/preferences.json"
        self.enabled, self.known, self.version = False, False, 2
        self.actions = []

    def call(self, *args):
        self.output = io.StringIO()
        with patch.object(sys, "argv", ["setup.py", *args]), patch.object(setup, "problems", return_value=[]), \
                contextlib.redirect_stdout(self.output), patch.object(setup.os, "geteuid", return_value=1000):
            return setup.main()

    def fake_shell(self, action, *args):
        out = ""
        if action == "list":
            if self.known and (not args or self.enabled):
                out = setup.UUID
        elif action == "info":
            state = "ACTIVE" if self.enabled else "INACTIVE"
            out = f"  Path: {self.path}\n  State: {state}\n  Version: {self.version}\n"
        else:
            self.actions.append(action)
            self.enabled = action == "enable"
        return setup.subprocess.CompletedProcess([], 0, stdout=out, stderr="")

    def result(self, expected, *args):
        with patch.object(setup, "extensions", side_effect=self.fake_shell):
            self.assertEqual(self.call(*args), int(expected == "blocked"))
        self.assertEqual(json.loads(self.output.getvalue())["state"], expected)

    def test_configure_private_atomic_preferences_without_install(self):
        self.result("configured", "configure")
        self.assertFalse(self.path.exists())
        self.assertEqual(json.loads(self.pref.read_text()), dict(screens=3, curve=True, placement="side",
                                                                  margin="compact"))
        self.assertEqual(stat.S_IMODE(self.pref.stat().st_mode), 0o600)
        self.assertEqual(stat.S_IMODE(self.pref.parent.stat().st_mode), 0o700)
        inode = self.pref.stat().st_ino
        self.result("configured", "configure")
        self.assertEqual(self.pref.stat().st_ino, inode)
        self.result("configured", "configure", "--placement", "overlay", "--keep-curve", "--screens", "2")
        self.assertNotEqual(self.pref.stat().st_ino, inode)
        self.assertEqual(json.loads(self.pref.read_text()), dict(screens=2, curve=False, placement="overlay",
                                                                  margin="compact"))
        self.pref.chmod(0o644)
        self.result("blocked", "configure")
        self.pref.unlink()
        self.pref.symlink_to(source / "setup.py")
        self.result("blocked", "configure")
        self.assertTrue(self.pref.is_symlink())
        self.pref.parent.chmod(0o755)
        self.result("blocked", "configure")

    def test_prepare_fresh_login_enable_reuse_and_refresh(self):
        self.result("login", "prepare", "--placement", "overlay")
        self.assertTrue(self.path.exists())
        self.assertEqual(json.loads(self.pref.read_text())["placement"], "overlay")
        self.known = True
        self.result("enabled", "prepare", "--placement", "overlay")
        directory = self.path.stat().st_ino
        self.result("enabled", "prepare", "--placement", "overlay")
        self.assertEqual(directory, self.path.stat().st_ino)
        self.assertEqual(self.actions, ["enable"])
        old = self.path / "metadata.json"
        old.write_text(json.dumps(dict(setup.META, version=1)))
        self.version = 1
        self.result("login", "prepare")
        self.assertEqual(json.loads(old.read_text()), setup.META)
        self.result("login", "prepare")
        self.version = 2
        self.result("enabled", "prepare")
        self.assertEqual(self.actions, ["enable"])

    def test_prepare_stages_our_extension_during_breezy_first_login_without_enabling_either(self):
        config = dict(placement="side", margin="compact", screens=3, curve=True)
        with patch.object(setup, "problems", return_value=[setup.BREEZY_DISABLED]), \
                patch.object(setup, "extensions", side_effect=self.fake_shell):
            state, message = setup.prepare(self.path, config)
            self.assertEqual(state, "login")
            self.assertIn("Enable Breezy", message)
            self.assertTrue((self.path / "extension.js").is_file())
            self.known = True
            with self.assertRaisesRegex(RuntimeError, "Enable Breezy"):
                setup.prepare(self.path, config)
            self.assertEqual(self.actions, [])

    def test_prepare_rolls_back_after_write_error_and_protects_unknown_files(self):
        self.result("login", "prepare")
        old = (self.path / "config.js").read_bytes()
        self.known = True
        with patch.object(setup.os, "replace", side_effect=OSError("disk full")):
            self.result("blocked", "prepare", "--placement", "overlay")
        self.assertEqual(self.actions, ["enable", "disable"])
        self.assertEqual((self.path / "config.js").read_bytes(), old)
        self.assertEqual(json.loads(self.pref.read_text())["placement"], "side")
        self.assertEqual(list(self.pref.parent.iterdir()), [self.pref])
        extra = self.path / "preserve.txt"
        extra.write_text("keep")
        self.result("blocked", "prepare")
        self.assertEqual(extra.read_text(), "keep")
        self.assertEqual(self.actions, ["enable", "disable"])

    def test_missing_runtime_and_stale_status_give_json_errors(self):
        self.result("blocked", "status", "--json")
        report = self.pref.parent / "status.json"
        report.write_text(json.dumps({"updated": 0}))
        report.chmod(0o600)
        self.result("blocked", "status", "--json")
        with patch.dict(setup.os.environ, XDG_RUNTIME_DIR="relative"):
            self.result("blocked", "configure")
            self.result("blocked", "prepare")

    def test_partial_status_cannot_report_success(self):
        with tempfile.TemporaryDirectory() as runtime, patch.dict(setup.os.environ, XDG_RUNTIME_DIR=runtime):
            status = Path(runtime) / "spatial-glasses/status.json"
            status.parent.mkdir(mode=0o700)
            for count, result in [(2, 1), (3, 0)]:
                status.write_text(json.dumps(dict(updated=setup.time.time() * 1000, phase="tracking",
                                                  screens=count, target=3, outputs="ready", version=2,
                                                  placement="overlay", margin="compact", curve=True)))
                status.chmod(0o600)
                self.assertEqual(self.call("status", "--json"), result)
                self.assertEqual(json.loads(self.output.getvalue())["placement"], "overlay")
                self.assertEqual(self.call("status"), result)

    def test_configuration_install_and_removal(self):
        self.call("install", "--dry-run")
        self.assertFalse(self.path.exists())
        self.call("install", "--screens", "2", "--margin", "roomy", "--keep-curve", "--no-overlay")
        config = json.loads((self.path / "config.js").read_text().removeprefix("export default "))
        self.assertEqual(config, dict(screens=2, margin="roomy", curve=False, placement="off"))
        self.assertEqual((self.path / "monitors.py").read_bytes(), (source / "monitors.py").read_bytes())
        self.assertEqual(json.loads((self.path / "metadata.json").read_text())["uuid"], self.path.name)
        with self.assertRaises(RuntimeError):
            self.call("install")
        with patch.object(setup, "extensions", return_value=setup.subprocess.CompletedProcess([], 0)) as command:
            self.call("enable")
            command.assert_called_once_with("enable", setup.UUID)
            self.call("uninstall")
            command.assert_called_with("disable", setup.UUID)
        self.assertFalse(self.path.exists())

    def test_refuse_unmanaged_file_or_link(self):
        self.path.mkdir(parents=True)
        with self.assertRaises(RuntimeError):
            self.call("uninstall")
        self.path.rmdir()
        self.call("install")
        extra = self.path / "personal"
        extra.write_text("preserve")
        with self.assertRaises(RuntimeError):
            self.call("uninstall")
        self.assertEqual(extra.read_text(), "preserve")
        extra.unlink()
        (self.path / "config.js").unlink()
        (self.path / "config.js").symlink_to(source / "extension/config.js")
        with self.assertRaises(RuntimeError):
            self.call("uninstall")
