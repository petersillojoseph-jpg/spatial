"""Bundle only the offline desk and published M3 chart, without local metadata."""
import json
from pathlib import Path
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
data = root / "docs" / "benchmarks"
chart = data / "Spatial-Mac-Benchmarks.html"
embedded = json.loads(chart.read_text().split("const all=", 1)[1].splitlines()[0])
for key, file in [("mac", "preview-m3.json"), ("orb", "orb-m3.json"),
                  ("wave", "wave-gpu-m3.json"), ("desk", "desk-m3.json")]:
    if embedded[key] != json.loads((data / file).read_text()):
        raise ValueError(f"Chart data differs from {file}")

subprocess.run(["node", "scripts/mac-preview.mjs"], cwd=root, check=True)
output = root / "downloads" / "Spatial-Mac.zip"
output.parent.mkdir(exist_ok=True)
with ZipFile(output, "w") as archive:
    for file in [root / "build" / "Spatial-Mac.html", chart]:
        entry = ZipInfo(file.name)
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, file.read_bytes(), compress_type=ZIP_DEFLATED)
print("Offline preview and chart ready in downloads/Spatial-Mac.zip")
