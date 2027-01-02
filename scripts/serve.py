"""Serve the local preview and bundled resources on the loopback interface."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import re
import subprocess
import sys
import time
from threading import Lock


class SystemGPU:
    """Optional aggregate Mac counter. Cache only the percentage, never registry output."""
    def __init__(self):
        self.lock = Lock()
        self.last = float("-inf")
        self.percent = None

    def read(self):
        with self.lock:
            if time.monotonic() - self.last >= 0.9:
                self.last = time.monotonic()
                self.percent = self.sample()
            return self.percent

    @staticmethod
    def sample():
        if sys.platform != "darwin":
            return None
        try:
            raw = subprocess.check_output(
                ["/usr/sbin/ioreg", "-r", "-c", "IOAccelerator", "-d", "1", "-l", "-w", "0"],
                timeout=0.75, stderr=subprocess.DEVNULL,
            )
        except (OSError, subprocess.SubprocessError):
            return None
        stats = [line for line in raw.splitlines() if b'"PerformanceStatistics"' in line]
        values = re.findall(rb'"Device Utilization %"\s*=\s*(\d+(?:\.\d+)?)', b" ".join(stats))
        if len(values) == 1 and 0 <= float(values[0]) <= 100:
            return float(values[0])
        return None


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_GET(self):
        if self.path != "/glasses/gpu.json":
            return super().do_GET()
        local = f"127.0.0.1:{self.server.server_port}"
        if (not self.server.gpu or self.headers.get("Host") != local
                or self.headers.get("X-Desk-Diagnostics") != "1"
                or self.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin"
                or self.headers.get("Origin", "http://" + local) != "http://" + local):
            self.send_error(404)
            return
        data = json.dumps({"systemGpuPercent": self.server.gpu.read()}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass

    def handle(self):
        try:
            super().handle()
        except (ConnectionResetError, BrokenPipeError):
            pass


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    os.chdir(root / ("dist" if os.getenv("SERVE_DIST") == "1" else "prototype/threejs"))
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
    ThreadingHTTPServer.request_queue_size = 128
    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        server.gpu = SystemGPU() if "--gpu" in sys.argv[2:] else None
        path = "glasses/?gpu" if server.gpu else ""
        print(f"Preview at http://127.0.0.1:{port}/{path}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
