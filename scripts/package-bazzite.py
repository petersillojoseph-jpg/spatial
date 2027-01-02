"""Export the display adapters and Jarvis sources without local build state."""
from pathlib import Path
import subprocess
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
dest = root / 'build' / 'Spatial-Bazzite.zip'
dest.parent.mkdir(exist_ok=True)
tracked = subprocess.check_output(['git', 'ls-files', '-z', '--', 'desktop', 'glasses',
                                  'prototype/threejs', 'shared/orb'], cwd=root).decode().split('\0')
files = sorted(p for p in tracked if p and not p.startswith('prototype/threejs/glasses/'))
for required in ('glasses/README.md', 'glasses/setup.py', 'glasses/monitors.py', 'glasses/extension/extension.js',
                 'glasses/kde.py', 'glasses/first_run.py', 'glasses/breezy_assets.py', 'glasses/kwin_build.py',
                 'desktop/src/cameraWorker.js', 'desktop/package-lock.json', 'desktop/electron/orb-feed.js',
                 'desktop/src/orbFeed.mjs', 'desktop/native/changes.rs', 'desktop/src/changes.wasm'):
    if required not in files:
        raise ValueError('Stage the source first: ' + required)
with ZipFile(dest, 'w') as archive:
    for p in files:
        path = root / p
        if path.is_symlink() or any(i.startswith('.') for i in path.parts[len(root.parts):]):
            raise ValueError(p)
        item = ZipInfo('Spatial-Bazzite/' + p)
        item.create_system = 3
        item.external_attr = (0o100755 if p.endswith('.sh') else 0o100644) << 16
        archive.writestr(item, path.read_bytes(), compress_type=ZIP_DEFLATED)
    archive.writestr(ZipInfo('Spatial-Bazzite/START-HERE.txt'),
                     'Source edition. See glasses/README.md for GNOME or glasses/KDE.md for Plasma 6.\n'
                     'For the portable app with a bundled runtime and launcher, download the Linux x64 release.\n')
print(f'{len(files)} project files packaged in {dest.name}')
