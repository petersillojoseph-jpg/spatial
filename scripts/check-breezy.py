#!/usr/bin/env python3
"""Fetch and verify the actual upstream GNOME payload without running setup."""
from pathlib import Path
import json
import sys
import tempfile
import zipfile

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'glasses'))
from first_run import packages, GNOME_ID
from breezy_assets import release


def check():
    with tempfile.TemporaryDirectory() as temp:
        folder = Path(temp)
        base = packages('gnome',folder,lambda _,s:print(s,flush=True))
        with zipfile.ZipFile(base/(GNOME_ID+'.shell-extension.zip')) as extension:
            assert extension.testzip() is None
            manifest = json.loads(extension.read('metadata.json'))
            assert manifest['uuid']==GNOME_ID
            print('GNOME extension versions',manifest['shell-version'])
        assert 'bin/xr_driver_setup' in (base/'bin/setup').read_text()
        for tool in ('bin/xr_driver_setup','breezy_ui/bin/virtualdisplay','breezy_ui/bin/breezydesktop'):
            assert (base/tool).stat().st_mode & 0o100,tool
        release(folder,'breezyKWin-libs-x86_64.tar.gz')
        print('Verified pinned GNOME archive, permissions and both XR library downloads. No installer executed.')


if __name__=='__main__':
    check()
