"""Request one full desktop image using the system screenshot portal."""
from gi.repository import Gio, GLib
import secrets
import sys

try:
    from gi.repository import GioUnix
except ImportError:  # GLib before 2.82
    GioUnix = Gio

portal = 'org.freedesktop.portal.Desktop'
root = '/org/freedesktop/portal/desktop'
bus = Gio.bus_get_sync(Gio.BusType.SESSION)
loop = GLib.MainLoop()
token = 'jarvis' + secrets.token_hex(10)
sender = bus.get_unique_name()[1:].replace('.', '_')
request = f'{root}/request/{sender}/{token}'
result = 1


def response(bus, sender, path, interface, signal, params):
    global result
    code, data = params.unpack()
    if code == 0 and data.get('uri'):
        print(data['uri'], flush=True)
        result = 0
    elif code in (1, 2):
        result = 2
    loop.quit()


# Associate each short-lived helper with the installed launcher so the portal
# can remember the user's choice for JARVIS across calls and restarts.
if GioUnix.DesktopAppInfo.new('jarvis-desktop.desktop'):
    try:
        bus.call_sync(portal, root, 'org.freedesktop.host.portal.Registry', 'Register',
                      GLib.Variant('(sa{sv})', ('jarvis-desktop', {})), GLib.VariantType('()'),
                      Gio.DBusCallFlags.NONE, 10000)
    except GLib.Error as error:
        # Older portal versions determine the app identity themselves.
        if Gio.DBusError.get_remote_error(error) not in (
                'org.freedesktop.DBus.Error.UnknownMethod',
                'org.freedesktop.DBus.Error.UnknownInterface'):
            raise

bus.signal_subscribe(portal, 'org.freedesktop.portal.Request', 'Response',
                     request, None, Gio.DBusSignalFlags.NONE, response)
opts = {'interactive': GLib.Variant('b', False), 'handle_token': GLib.Variant('s', token)}
path, = bus.call_sync(portal, root, 'org.freedesktop.portal.Screenshot', 'Screenshot',
                      GLib.Variant('(sa{sv})', ('', opts)), GLib.VariantType('(o)'),
                      Gio.DBusCallFlags.NONE, 10000).unpack()
if path != request:
    sys.exit(1)
loop.run()
sys.exit(result)
