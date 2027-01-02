"""Exercise the real supervisor with disposable children and a fake session."""

import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / "monitors.py"
HELPER = """#!/usr/bin/env python3
import json, os, signal, sys, time
from pathlib import Path
root = Path(os.environ["XDG_RUNTIME_DIR"])
if (root / "stubborn").exists():
    signal.signal(signal.SIGTERM, signal.SIG_IGN)
path = root / str(os.getpid())
path.write_text(json.dumps(sys.argv[1:]))
path.rename(path.with_suffix(".pid"))
for _ in range(1000):
    if path.with_suffix(".fail").exists():
        sys.exit(12)
    time.sleep(.02)
"""


@unittest.skipIf(os.geteuid() == 0, "The supervisor requires an unprivileged user")
class MonitorTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="glasses test ")
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.helper = self.root / "virtualdisplay"
        self.helper.write_text(HELPER)
        self.helper.chmod(0o700)
        self.env = dict(PATH=str(Path(sys.executable).parent), XDG_SESSION_TYPE="wayland",
                        XDG_RUNTIME_DIR=tmp.name, XDG_CURRENT_DESKTOP="test:GNOME",
                        DBUS_SESSION_BUS_ADDRESS="test", XDG_BIN_HOME=tmp.name)

    def invoke(self, *args):
        return subprocess.run([sys.executable, SCRIPT, *args], env=self.env, text=True,
                              capture_output=True, stdin=subprocess.DEVNULL, timeout=3)

    def launch(self, count=1):
        process = subprocess.Popen([sys.executable, SCRIPT, "--count", str(count)],
                                   env=self.env, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
        self.addCleanup(process.stderr.close)
        self.addCleanup(process.wait, timeout=5)
        self.addCleanup(process.stdin.close)
        return process

    def wait_for_outputs(self, process, count):
        deadline = time.monotonic() + 4
        while time.monotonic() < deadline:
            if process.poll() is not None:
                self.fail(process.stderr.read())
            markers = list(self.root.glob("*.pid"))
            if len(markers) == count:
                return markers
            time.sleep(.02)
        self.fail("Timed out while waiting for the fake Breezy process")

    def assert_gone(self, markers):
        for marker in markers:
            with self.assertRaises(ProcessLookupError):
                os.kill(int(marker.stem), 0)

    def test_check_dry_run_and_denials_do_not_launch(self):
        self.assertEqual(self.invoke("--check").returncode, 0)
        self.assertEqual(self.invoke("--count", "2", "--dry-run").stdout.count("virtualdisplay"), 2)
        self.assertNotEqual(self.invoke("--count", "3").returncode, 0)
        self.assertIn("pipe", self.invoke().stderr)
        self.env["XDG_SESSION_TYPE"] = "x11"
        self.assertIn("Wayland", self.invoke("--check").stderr)
        self.env["XDG_SESSION_TYPE"] = "wayland"
        self.root.chmod(0o755)
        self.assertIn("XDG_RUNTIME_DIR", self.invoke("--check").stderr)
        self.root.chmod(0o700)
        self.helper.unlink()
        self.assertIn("helper", self.invoke("--check").stderr)
        self.assertEqual(list(self.root.iterdir()), [])

    def test_two_outputs_and_shell_eof(self):
        process = self.launch(2)
        markers = self.wait_for_outputs(process, 2)
        for marker in markers:
            self.assertEqual(json.loads(marker.read_text()),
                             ["--width", "1920", "--height", "1080", "--framerate", "60"])
        process.stdin.close()
        self.assertEqual(process.wait(timeout=4), 0)
        self.assert_gone(markers)

    def test_duplicate_rejected_signal_releases_lock(self):
        session = self.launch()
        markers = self.wait_for_outputs(session, 1)
        duplicate = self.launch()
        self.assertEqual(duplicate.wait(timeout=3), 1)
        self.assertIn(b"already running", duplicate.stderr.read())
        self.assertIsNone(session.poll())
        session.terminate()
        self.assertEqual(session.wait(timeout=4), 0)
        self.assert_gone(markers)
        retry = self.launch()
        self.wait_for_outputs(retry, 2)
        retry.stdin.close()
        self.assertEqual(retry.wait(timeout=4), 0)

    def test_child_failure_stops_owned_sibling_only(self):
        other = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(10)"])
        self.addCleanup(other.wait, timeout=4)
        self.addCleanup(other.terminate)
        session = self.launch(2)
        markers = self.wait_for_outputs(session, 2)
        markers[0].with_suffix(".fail").touch()
        self.assertEqual(session.wait(timeout=4), 1)
        self.assertIn(b"exited (12)", session.stderr.read())
        self.assert_gone(markers)
        self.assertIsNone(other.poll())

    def test_forced_stop_after_grace_period(self):
        (self.root / "stubborn").touch()
        session = self.launch()
        markers = self.wait_for_outputs(session, 1)
        session.stdin.close()
        self.assertEqual(session.wait(timeout=4), 0)
        self.assert_gone(markers)

    def test_lock_symlink_refused(self):
        (self.root / "spatial-glasses-monitors.lock").symlink_to(self.helper)
        session = self.launch()
        self.assertEqual(session.wait(timeout=3), 1)
        self.assertEqual(self.helper.read_text(), HELPER)
        self.assertFalse(list(self.root.glob("*.pid")))


if __name__ == "__main__":
    unittest.main()
