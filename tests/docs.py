"""Check repository-relative documentation links, headings and active gallery images."""
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit
import subprocess

root = Path(__file__).resolve().parents[1]
files = set(subprocess.check_output(["git", "ls-files", "-z"], cwd=root).decode().split("\0"))
files.discard("")
count = 0
for name in sorted(files):
    if not name.endswith(".md"):
        continue
    source = root / name
    for image, url in re.findall(r"(!?)\[[^\]]*\]\(([^)]+)\)", source.read_text()):
        link = urlsplit(url)
        if link.scheme:
            continue
        target = (source.parent / unquote(link.path)).resolve() if link.path else source
        path = target.relative_to(root).as_posix()
        assert path in files or any(f.startswith(path + "/") for f in files), (name, url)
        assert target.exists(), (name, url)
        if image:
            assert not path.startswith('mockups/archive/'), (name, url)
        if link.fragment:
            headings = re.findall(r'^#+ (.+)$', target.read_text(), re.M)
            anchors = {re.sub(r'[^\w -]', '', h.lower()).replace(' ', '-') for h in headings}
            assert unquote(link.fragment) in anchors, (name, url)
        count += 1
for asset in re.findall('src="(.*?)"', (root / "screenshots/index.html").read_text()):
    assert "screenshots/" + asset in files, asset
    count += 1
assert len([f for f in files if f.startswith("mockups/archive/superseded/") and f.endswith(".png")]) == 4
print(f"{count} local links, anchors and images checked")
