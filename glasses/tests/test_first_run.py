"""Disposable state, synthetic desktop responses, no real setup or privileged commands."""
import hashlib
from io import BytesIO
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import Mock, patch
import contextlib

with patch.object(sys,'path',[str(Path(__file__).resolve().parents[1]),*sys.path]):
    import first_run as setup
    import breezy_assets as assets


class FirstRun(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name)
        self.stack = contextlib.ExitStack()
        self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.dict(os.environ,{'HOME':folder.name},clear=True))
        self.eligible=self.stack.enter_context(patch.object(setup,'eligible',return_value=True))
        self.session=self.stack.enter_context(patch.object(setup,'session_id',return_value='session-1'))
        self.run=self.stack.enter_context(patch.object(setup,'run',return_value=Mock(returncode=0,stdout='')))
        self.blockers=self.stack.enter_context(patch.object(setup,'blockers',return_value=None))
        self.stack.enter_context(patch.object(setup,'terminal',return_value='konsole'))
        self.shell=self.stack.enter_context(patch.object(subprocess,'run',return_value=Mock(returncode=0)))

    def existing(self,kind='gnome'):
        _,b,d,_=setup.user_dirs()
        b.mkdir(parents=True,exist_ok=True)
        for name in ['xr_driver_cli','breezydesktop','virtualdisplay','breezy_kwin_uninstall']:
            (b/name).touch(mode=0o700)
        if kind=='gnome':
            ext=d/'gnome-shell/extensions'/setup.GNOME_ID
            ext.mkdir(parents=True)
            (ext/'metadata.json').touch()
        else:
            (d/'kwin/effects/breezy_desktop').mkdir(parents=True)

    def test_new_install_is_not_started_by_probe_and_existing_is_reused(self):
        self.assertEqual(setup.probe('gnome')['phase'],'offer')
        self.existing()
        self.assertEqual(setup.probe('gnome')['phase'],'existing')
        self.assertEqual(setup.finish('gnome')['phase'],'manual')
        self.shell.assert_not_called()
        self.run.assert_not_called()

    def test_off_platform_no_state_or_setup(self):
        self.eligible.return_value=False
        self.assertEqual(setup.probe('kde')['phase'],'unsupported')
        self.assertFalse((self.home/'.local').exists())
        self.shell.assert_not_called()

    def test_no_parallel_install_or_blind_retry(self):
        setup.record('kde','running','Building…',step=2)
        with setup.locked():
            self.assertEqual(setup.probe('kde')['step'],2)
            with self.assertRaises(BlockingIOError), setup.locked():
                self.fail('second lock acquired')
        self.assertTrue(setup.probe('kde')['retry'])
        self.existing('kde')
        self.assertEqual(setup.probe('kde')['phase'],'manual')
        self.assertEqual((setup.state_dir()/'kde.json').stat().st_mode & 0o777,0o600)

    def test_untrusted_state_is_rejected(self):
        f=setup.state_dir()/'gnome.json'
        f.symlink_to(self.home)
        with self.assertRaises(RuntimeError):
            setup.probe('gnome')

    def test_install_requires_interactive_authorization(self):
        with patch.object(sys.stdin,'isatty',return_value=False),self.assertRaises(RuntimeError):
            setup.install('gnome',{})
        self.shell.assert_not_called()

    def test_cancel_before_host_changes(self):
        self.shell.return_value.returncode=1
        with patch.object(setup,'packages',return_value=self.home),patch.object(sys.stdin,'isatty',return_value=True),\
             patch.object(sys.stdout,'isatty',return_value=True),patch.object(setup.tempfile,'TemporaryDirectory',
             return_value=contextlib.nullcontext(str(self.home))),self.assertRaisesRegex(RuntimeError,'cancelled'):
            setup.install('gnome',{})
        self.shell.assert_called_once_with(['/usr/bin/sudo','-v'])
        self.assertTrue(setup.probe('gnome')['retry'])

    def test_gnome_install_sign_in_and_single_activation(self):
        def fake(args,**kwargs):
            if args[0]=='/usr/bin/bash':
                self.assertEqual(args,['/usr/bin/bash','bin/setup'])
                self.assertEqual(kwargs['cwd'],self.home)
                self.existing()
            return Mock(returncode=0)
        self.shell.side_effect=fake
        with patch.object(setup,'packages',return_value=self.home),patch.object(sys.stdin,'isatty',return_value=True),\
             patch.object(sys.stdout,'isatty',return_value=True),patch.object(setup.tempfile,'TemporaryDirectory',
             return_value=contextlib.nullcontext(str(self.home))),patch.object(setup,'stage_companion') as stage:
            setup.install('gnome',{'screens':2})
            stage.assert_called_once_with({'screens':2})
        self.assertEqual(setup.probe('gnome')['phase'],'login')
        self.assertEqual(setup.finish('gnome')['phase'],'login')
        self.session.return_value='session-2'
        self.assertEqual(setup.probe('gnome')['phase'],'finish')
        self.run.return_value.stdout=setup.GNOME_ID
        self.assertEqual(setup.finish('gnome')['phase'],'complete')
        self.assertEqual(self.run.call_args.args[0][1:],['--breezy-desktop','--enable'])
        self.assertEqual(setup.probe('gnome')['phase'],'existing')
        self.assertEqual(setup.finish('gnome')['phase'],'manual')

    def test_plasma_requires_verified_effect_then_starts_driver(self):
        self.existing('kde')
        setup.record('kde','login',setup.LOGIN,session='prev')
        self.assertEqual(setup.finish('kde')['phase'],'retry')
        self.assertFalse(any('xr_driver_cli' in str(c.args) for c in self.run.call_args_list))
        self.run.return_value.stdout='b true'
        self.assertEqual(setup.finish('kde')['phase'],'complete')

    def test_unsafe_nested_archive_does_not_extract(self):
        for name in ('../escape','breezy_gnome/../oops','/root/foo','elsewhere'):
            archive=self.home/'wrong.tar.gz'
            with tarfile.open(archive,'w:gz') as f:
                f.addfile(tarfile.TarInfo(name))
            with self.assertRaises(RuntimeError):
                setup.unpack(archive,self.home,'breezy_gnome')

    def test_script_urls_digests_and_collision(self):
        data=b'verified payload'
        target=self.home/'archive'
        for url in ['file:///tmp/local','http://github.com/test','https://github.com.other.com','https://user@github.com']:
            with self.assertRaises(RuntimeError):
                assets.check_url(url)
        def response(*args,**kwargs):
            r=BytesIO(data)
            r.geturl=lambda:'https://release-assets.githubusercontent.com/blob'
            return r
        with patch.object(assets,'build_opener') as factory:
            factory.return_value.open.side_effect=response
            url='https://github.com/wheaney/breezy-desktop'
            with self.assertRaisesRegex(RuntimeError,'verification'):
                assets.download(url,target,'c'*64)
            self.assertFalse(target.exists())
            digest=hashlib.sha256(data).hexdigest()
            self.assertEqual(assets.download(url,target,digest).read_bytes(),data)
            with self.assertRaises(FileExistsError):
                assets.download(url,target,digest)


class Protection(unittest.TestCase):
    def test_decky_driver_and_partial_install_are_never_overwritten(self):
        with tempfile.TemporaryDirectory() as tmp,patch.dict(os.environ,{'HOME':tmp},clear=True):
            conflict=Path(tmp)/'homebrew/plugins/decky-XRGaming'
            conflict.mkdir(parents=True)
            self.assertIn('Decky',setup.blockers('kde'))
            conflict.rmdir()
            (Path(tmp)/'.local/share/xr_driver').mkdir(parents=True)
            self.assertEqual(setup.blockers('gnome'),setup.PARTIAL)

    def test_unrelated_platform_and_missing_bus_are_ineligible(self):
        with patch.dict(os.environ,{},clear=True):
            self.assertFalse(setup.eligible('gnome'))
            self.assertFalse(setup.eligible('kde'))
