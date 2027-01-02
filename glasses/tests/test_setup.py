"""The installer runs against a temporary user data directory, never a real login."""
import contextlib
import importlib.util
import io
import json
from pathlib import Path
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
        environment = patch.dict(setup.os.environ, XDG_DATA_HOME=temp.name)
        self.addCleanup(environment.stop)
        environment.start()
        self.path = setup.destination()

    def call(self, *args):
        with patch.object(sys, "argv", ["setup.py", *args]), patch.object(setup, "problems", return_value=[]), \
                contextlib.redirect_stdout(io.StringIO()), patch.object(setup.os, "geteuid", return_value=1000):
            return setup.main()

    def test_partial_status_cannot_report_success(self):
        with tempfile.TemporaryDirectory() as runtime, patch.dict(setup.os.environ, XDG_RUNTIME_DIR=runtime):
            status = Path(runtime) / "spatial-glasses/status.json"
            status.parent.mkdir()
            for count, result in [(2, 1), (3, 0)]:
                status.write_text(json.dumps(dict(updated=setup.time.time() * 1000, phase="tracking",
                                                  screens=count, target=3, outputs="ready")))
                self.assertEqual(self.call("status"), result)

    def test_configuration_install_and_removal(self):
        self.call("install", "--dry-run")
        self.assertFalse(self.path.exists())
        self.call("install", "--screens", "2", "--margin", "roomy", "--keep-curve", "--no-overlay")
        config = json.loads((self.path / "config.js").read_text().removeprefix("export default "))
        self.assertEqual(config, dict(screens=2, margin=0.2, curve=False, overlay=False))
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
