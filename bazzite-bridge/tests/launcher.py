"""Exercise the two launcher scripts on Linux with a synthetic TLS stream."""
import os
from pathlib import Path
import signal
import subprocess as sp
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
BRIDGE = Path(os.environ.get("BRIDGE", ROOT / "target/debug/screen-bridge")).resolve()
IP = os.environ["TEST_BIND"]


def install(home, env):
    # Exercise the update path with stand-ins for the macOS-only commands.
    script = home / "install.sh"
    source = (ROOT / "install-screen-viewer.sh").read_text()
    script.write_text("""uname() { echo Darwin; }
osacompile() { cat >/dev/null; mkdir -p "$2/Contents/Resources"; }
plutil() { :; }
codesign() { :; }
open() { :; }
""" + source)
    app = home / "Applications/Screen Viewer.app"
    client = app / "Contents/Resources/client.sh"
    client.parent.mkdir(parents=True)
    args = ["bash", script]
    client.write_text("unrelated")
    assert sp.run([*args, "--update"], env=env, capture_output=True).returncode != 0
    assert client.read_text() == "unrelated"
    legacy = "# screen-viewer.XXXXXXXX"
    client.write_text(legacy)
    assert sp.run(args, env=env, capture_output=True).returncode != 0
    sp.check_output([*args, "--update"], env=env)
    previous, = app.parent.glob(".screen-viewer-backup.*/previous")
    assert (previous / "Contents/Resources/client.sh").read_text() == legacy
    return client


def check(home):
    env = {**os.environ, "HOME": str(home)}
    stub = home / ".local/bin/screen-bridge"
    stub.parent.mkdir(parents=True)
    stub.write_text('#!/bin/bash\nprintf "%s\\n" "$@"\n')
    stub.chmod(0o700)
    output = sp.check_output([ROOT / "screen-viewer-share"], text=True, env=env)
    assert output.splitlines()[-4:] == ["stream", "--control", "--bind", IP]

    client = install(home, env)
    # Record the Launch Services invocation and exercise its flags in Chromium.
    opener = home / "mock-open"
    opener.write_text('#!/bin/bash\nprintf "%s\\n" "$@" >"$HOME/args"\ntouch "$HOME/ready"\n')
    opener.chmod(0o700)
    client.write_text(client.read_text().replace('/usr/bin/open ', '"$HOME/mock-open" '))
    chrome = home / "Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    chrome.parent.mkdir(parents=True)
    chrome.symlink_to(stub)

    def call(*args):
        return sp.run(["bash", client, *args], text=True, capture_output=True, env=env, timeout=12)

    for bad in ["127.0.0.1", "10.0.0.999", "10.1.1.1:8477", "8.8.8.8", "10.2.3.4;exit"]:
        assert call("check", bad).returncode != 0
    with sp.Popen([BRIDGE, "stream", "--pattern", "--bind", IP], stdout=sp.PIPE, text=True) as host:
        try:
            expected = next(line.split("SHA-256 ")[1].strip() for line in host.stdout if "SHA-256 " in line)
            cert = call("check", IP)
            assert cert.returncode == 0, cert.stderr
            actual, pin = cert.stdout.splitlines()
            assert expected == actual and len(pin) == 44
            wrong = ("A" if pin[0] != "A" else "B") + pin[1:]
            stale = call("open", IP, wrong)
            assert stale.returncode != 0 and "session changed" in stale.stderr
            assert not (home / "ready").exists()
            args = call("open", IP, pin)
            assert args.returncode == 0, args.stderr
            url = f"https://{IP}:8477/"
            for _ in range(100):
                if (home / "ready").exists():
                    break
                time.sleep(0.02)
            flags = (home / "args").read_text().splitlines()
            assert flags[:5] == ["-n", "-W", "-a", str(chrome.parents[2]), "--args"]
            flags = flags[5:]
            assert flags[0].startswith("--user-data-dir=") and flags[0].endswith("/profile")
            assert flags.pop() == "--app=" + url
            assert "--ignore-certificate-errors-spki-list=" + pin in flags
            # Keep the test profile entirely inside the fixture.
            flags[0] = "--user-data-dir=" + str(home / "profile")
            result = sp.run([os.environ["BROWSER"], "--headless", "--dump-dom", *flags, url],
                            capture_output=True, timeout=18)
            assert result.returncode == 0 and b"8-digit pairing code" in result.stdout
        finally:
            host.send_signal(signal.SIGINT)
    unavailable = call("open", IP, pin)
    assert unavailable.returncode != 0 and "PC unavailable" in unavailable.stderr
    print("PASS update, route, address validation, changed and closed sessions and pinned Chromium page")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        check(Path(directory))
