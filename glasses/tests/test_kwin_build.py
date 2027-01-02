"""Rootless build tests with fake RPM and Podman responses. No host installs."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
try:
    import kwin_build as k
finally:
    sys.path.pop(0)


def plugin(folder, extra=None):
    path = folder / 'out' / 'breezyKWinPlugin-x86_64.tar.gz'
    path.parent.mkdir(exist_ok=True)
    with tarfile.open(path, 'w:gz') as stream:
        for name in ['kwin/effects/plugins/breezy_desktop.so', 'plasma/kcms/breezy_desktop_config.so']:
            stream.addfile(tarfile.TarInfo('breezy_desktop/usr/lib64/qt6/plugins/' + name))
        if extra:
            stream.addfile(extra)
    return path


real_run = k._run


class Build(unittest.TestCase):
    def setUp(self):
        self.directory = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.box = 'b' * 64
        self.label = 'd' * 32
        self.inspected_label = self.label
        self.versions = {'kwin-devel.x86_64': '6.8.4', 'qt6-qtbase-devel.x86_64': '6.12.1'}
        self.calls = []
        self.failed_create = False
        self.writable = True
        self.rootless = 'true'
        self.enterContext(patch.object(k.os, 'geteuid', return_value=1000))
        self.enterContext(patch.object(k.platform, 'machine', return_value='x86_64'))
        self.enterContext(patch.object(k.platform, 'freedesktop_os_release', return_value={'VERSION_ID': '45'}))
        self.enterContext(patch.object(k, 'token_hex', return_value=self.label))
        self.enterContext(patch.object(k, '_run', side_effect=self.run_command))
        self.enterContext(patch.object(k, '_source', side_effect=self.source))
        self.fetch = self.enterContext(patch.object(k, 'download', side_effect=self.fetch_driver))

    @staticmethod
    def fetch_driver(url, file, digest):
        assert digest in k.DRIVER_FILES.values()
        file.write_bytes(b'validated driver')
        return file

    @staticmethod
    def source(directory, project):
        if project == 'breezy-desktop':
            return [('VERSION', b'2.13.1'), ('kwin/bin/setup', b'pinned setup'),
                    ('kwin/bin/breezy_kwin_uninstall', b'uninstall'), ('kwin/bin/breezy_kwin_logs', b'logs'),
                    ('kwin/src/xrdriveripc/main.cpp', b'ipc'), ('kwin/src/qml/main.qml', b'code')]
        if project == 'sombrero':
            return [('calibrating.png', b'image')]
        if project == 'PyXRLinuxDriverIPC':
            return [('xrdriveripc.py', b'IPC helper')]
        raise AssertionError(project)

    def run_command(self, *args, **kwargs):
        self.calls.append(args)
        if args[0] == k.RPM:
            return '6.8.4' if args[1] == '-qf' else '6.12.1'
        if args[0] == k.DISTROBOX:
            self.assertIn(args[1], ['create', 'enter'])
            if args[1] == 'create' and self.failed_create:
                raise RuntimeError('creation interrupted')
            return ''
        self.assertEqual(args[0], k.PODMAN)
        if args[1] == 'info':
            return self.rootless
        if args[1] == 'container':
            return json.dumps([{'Id': self.box, 'Config': {'Labels': {k.LABEL: self.inspected_label}}}])
        self.assertIn(self.box, args)
        if args[1] == 'rm':
            return ''
        self.assertEqual(args[1], 'exec')
        if k.RPM in args:
            return self.versions[args[args.index('-q') + 1]]
        if '/usr/bin/test' in args:
            if not self.writable:
                raise RuntimeError('mount unavailable')
            return ''
        if '/usr/bin/dnf' in args:
            self.assertIn('HOME=/root', args)
            self.assertIn('kwin-devel-6.8.4', args)
            self.assertIn('qt6-qtbase-devel-6.12.1', args)
            return ''
        self.assertEqual(args[-1], 'bin/package_kwin_plugin')
        source = self.directory / 'plugin'
        self.assertEqual((source / 'src/qml/calibrating.png').read_bytes(), b'image')
        self.assertEqual((source / 'src/xrdriveripc/xrdriveripc.py').read_bytes(), b'IPC helper')
        # A changed build tree must not supply the script used for host privileges.
        (source / 'bin').mkdir()
        (source / 'bin/setup').write_bytes(b'untrusted')
        (self.directory / 'xr_driver_setup').write_bytes(b'untrusted')
        plugin(source)
        return ''

    def compile(self):
        return k.build(self.directory, lambda msg: None)

    def test_matching_versions_and_host_scripts_are_isolated_from_build_output(self):
        path = self.compile()
        self.assertEqual(self.fetch.call_count, 2)
        self.assertEqual(path.name, 'breezyKWin-x86_64.tar.gz')
        self.assertEqual(self.calls[-1], (k.PODMAN, 'rm', '--force', self.box))
        create = next(c for c in self.calls if c[1] == 'create')
        self.assertIn('registry.fedoraproject.org/fedora-toolbox:45', create)
        self.assertIn('--no-entry', create)
        self.assertFalse(any('sudo' in c or '--root' in c for c in self.calls))
        with tarfile.open(path) as package:
            self.assertEqual(package.extractfile('breezy_kwin/bin/setup').read(), b'pinned setup')
            self.assertEqual(package.extractfile('breezy_kwin/bin/xr_driver_setup').read(), b'validated driver')
            self.assertTrue(package.getmember('breezy_kwin/bin/xr_driver_setup').mode & 0o100)

    def test_inaccessible_bind_mount_stops_before_install_and_cleans_up(self):
        self.writable = False
        with self.assertRaisesRegex(RuntimeError, 'mount unavailable'):
            self.compile()
        self.assertEqual(self.calls[-1], (k.PODMAN, 'rm', '--force', self.box))
        self.assertFalse(any('/usr/bin/dnf' in c for c in self.calls))

    def test_kwin_patch_mismatch_cleans_up_and_aborts_before_build(self):
        self.versions['kwin-devel.x86_64'] = '6.8.5'
        with self.assertRaisesRegex(RuntimeError, 'Matching KWin'):
            self.compile()
        self.assertEqual(self.calls[-1], (k.PODMAN, 'rm', '--force', self.box))
        self.assertFalse(any('bin/package_kwin_plugin' in c for c in self.calls))

    def test_qt_mismatch_refuses_packaging(self):
        self.versions['qt6-qtbase-devel.x86_64'] = '6.13.0'
        with self.assertRaisesRegex(RuntimeError, 'Matching KWin'):
            self.compile()
        self.assertFalse((self.directory / 'breezyKWin-x86_64.tar.gz').exists())

    def test_interrupted_creation_only_removes_the_identified_temporary_container(self):
        self.failed_create = True
        with self.assertRaisesRegex(RuntimeError, 'creation interrupted'):
            self.compile()
        self.assertEqual(self.calls[-1], (k.PODMAN, 'rm', '--force', self.box))
        self.assertFalse(any(c[1] == 'enter' for c in self.calls))

    def test_foreign_container_is_never_entered_or_removed(self):
        self.inspected_label = 'unrelated'
        with self.assertRaises(RuntimeError):
            self.compile()
        self.assertFalse(any(c[1] in ('enter', 'exec', 'rm') for c in self.calls))

    def test_rootful_manager_is_rejected_before_download(self):
        self.rootless = 'false'
        with self.assertRaises(RuntimeError):
            self.compile()
        self.fetch.assert_not_called()
        self.assertFalse(any(k.DISTROBOX in c for c in self.calls))

    def test_unexpected_fedora_release_is_never_passed_to_the_container(self):
        with patch.object(k.platform, 'freedesktop_os_release', return_value={'VERSION_ID': '45 --root'}):
            with self.assertRaises(RuntimeError):
                self.compile()
        self.fetch.assert_not_called()

    def test_staging_failure_does_not_create_a_box(self):
        self.fetch.side_effect = RuntimeError('digest mismatch')
        with self.assertRaisesRegex(RuntimeError, 'digest mismatch'):
            self.compile()
        self.assertFalse(any(k.DISTROBOX in c for c in self.calls))

    def test_only_local_rootless_podman_is_selected(self):
        with patch.dict(os.environ, DBX_CONTAINER_MANAGER='docker', CONTAINER_HOST='ssh://example'):
            with patch.object(subprocess, 'run', return_value=subprocess.CompletedProcess([], 0, 'true')) as run:
                real_run(k.PODMAN, 'info', capture=True)
                env = run.call_args.kwargs['env']
                self.assertEqual(env['DBX_CONTAINER_MANAGER'], 'podman')
                self.assertNotIn('CONTAINER_HOST', env)

    def test_archive_rejects_traversal_links_missing_plugins_and_duplicate_names(self):
        symlink = tarfile.TarInfo('breezy_desktop/usr/share/bad')
        symlink.type = tarfile.SYMTYPE
        symlink.linkname = '/etc'
        for extra in (tarfile.TarInfo('breezy_desktop/usr/../bad'),
                      tarfile.TarInfo('breezy_desktop/usr/lib64/qt6/plugins/plasma/kcms/breezy_desktop_config.so'),
                      tarfile.TarInfo('breezy_desktop/usr/share/applications/other.desktop'),
                      symlink):
            plugin(self.directory, extra)
            with self.assertRaises(RuntimeError):
                k._plugin(self.directory)
        with tarfile.open(plugin(self.directory), 'w:gz'):
            pass
        with self.assertRaises(RuntimeError):
            k._plugin(self.directory)
