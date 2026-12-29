"""Exercise the two launcher scripts on Linux with a synthetic TLS stream."""
import os
from pathlib import Path
import signal
import subprocess as sp
import tempfile

ROOT = Path(__file__).resolve().parents[1]
BRIDGE = Path(os.environ.get("BRIDGE", ROOT / "target/debug/screen-bridge")).resolve()
IP = os.environ["TEST_BIND"]


def check(home):
    env = {**os.environ, "HOME": str(home)}
    stub = home / ".local/bin/screen-bridge"
    stub.parent.mkdir(parents=True)
    stub.write_text('#!/bin/bash\nprintf "%s\\n" "$@"\n')
    stub.chmod(0o700)
    output = sp.check_output([ROOT / "screen-viewer-share"], text=True, env=env)
    assert output.splitlines()[-4:] == ["stream", "--control", "--bind", IP]

    # Extract the exact script bundled by osacompile. Substitute a browser
    # which only reports its arguments. Check those using headless Chromium.
    client = home / "client.sh"
    source = (ROOT / "install-screen-viewer.sh").read_text()
    client.write_text(source.split("<<'CLIENT'\n")[1].split("\nCLIENT\n")[0])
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
            args = call("open", IP, pin)
            assert args.returncode == 0, args.stderr
            url = f"https://{IP}:8477/"
            flags = args.stdout.splitlines()
            assert flags.pop() == "--app=" + url
            assert "--ignore-certificate-errors-spki-list=" + pin in flags
            # Keep the test profile entirely inside the fixture.
            flags[0] = "--user-data-dir=" + str(home / "profile")
            result = sp.run([os.environ["BROWSER"], "--headless", "--dump-dom", *flags, url],
                            capture_output=True, timeout=18)
            assert result.returncode == 0 and b"8-digit pairing code" in result.stdout
            print("PASS launcher route, address validation, certificate match and pinned Chromium page")
        finally:
            host.send_signal(signal.SIGINT)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        check(Path(directory))
