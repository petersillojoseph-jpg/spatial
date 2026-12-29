"""Exercise the real helper on a private D-Bus, without access to the desktop."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time

import dbus
import dbus.service
from dbus.mainloop.glib import DBusGMainLoop
from gi.repository import GLib


class Portal(dbus.service.Object):
    sender = None
    requests = 0

    @dbus.service.method('org.freedesktop.host.portal.Registry', in_signature='sa{sv}',
                         out_signature='', sender_keyword='sender')
    def Register(self, app_id, options, sender):
        assert app_id == 'jarvis-desktop'
        self.sender = sender

    @dbus.service.method('org.freedesktop.portal.Screenshot', in_signature='sa{sv}',
                         out_signature='o', sender_keyword='sender')
    def Screenshot(self, parent, options, sender):
        assert sender == self.sender
        assert not options['interactive']
        self.requests += 1
        token = options['handle_token']
        name = sender[1:].replace('.', '_')
        path = f'/org/freedesktop/portal/desktop/request/{name}/{token}'
        # Respond even before the method returns to test the subscription race.
        signal = dbus.lowlevel.SignalMessage(path, 'org.freedesktop.portal.Request', 'Response')
        signal.append(self.code, {} if self.code else {'uri': 'file:///fixture.png'}, signature='ua{sv}')
        self.connection.send_message(signal)
        return path


def check(helper):
    DBusGMainLoop(set_as_default=True)
    with tempfile.TemporaryDirectory() as tmp, subprocess.Popen(
            ['dbus-daemon', '--session', '--nofork', '--print-address=1'],
            stdout=subprocess.PIPE, text=True) as daemon:
        try:
            address = daemon.stdout.readline().strip()
            assert address.startswith('unix:')
            bus = dbus.bus.BusConnection(address)
            assert bus.request_name('org.freedesktop.portal.Desktop') == 1
            portal = Portal(bus, '/org/freedesktop/portal/desktop')
            apps = Path(tmp, 'applications')
            apps.mkdir()
            (apps / 'jarvis-desktop.desktop').write_text(
                '[Desktop Entry]\nType=Application\nName=JARVIS\nExec=/usr/bin/true\n')
            env = {**os.environ, 'DBUS_SESSION_BUS_ADDRESS': address, 'XDG_DATA_HOME': tmp}
            for code in (0, 0, 1, 2):
                portal.code = code
                with subprocess.Popen([sys.executable, '-I', helper], env=env,
                                      stdout=subprocess.PIPE, text=True) as child:
                    deadline = time.monotonic() + 6
                    while child.poll() is None:
                        if time.monotonic() > deadline:
                            child.kill()
                            raise TimeoutError('No portal response')
                        GLib.MainContext.default().iteration(False)
                        time.sleep(.002)
                    assert child.returncode == (2 if code else 0)
                    assert child.stdout.read().strip() == ('' if code else 'file:///fixture.png')
            assert portal.requests == 4
        finally:
            daemon.terminate()
    print('PASS JARVIS app identity, noninteractive snapshots, cancellation and denial')


if __name__ == '__main__':
    check(Path(__file__).resolve().parents[1] / 'electron/screenshot.py')
