"""Request a single user-selected screenshot from the Linux desktop portal."""
from gi.repository import Gio, GLib
import secrets
import sys

portal = 'org.freedesktop.portal.Desktop'
bus = Gio.bus_get_sync(Gio.BusType.SESSION)
loop = GLib.MainLoop()
token = 'jarvis' + secrets.token_hex(10)
sender = bus.get_unique_name()[1:].replace('.', '_')
request = f'/org/freedesktop/portal/desktop/request/{sender}/{token}'


def response(bus, sender, path, interface, signal, params):
    code, data = params.unpack()
    if code == 0:
        print(data['uri'], flush=True)
    loop.quit()


bus.signal_subscribe(portal, 'org.freedesktop.portal.Request', 'Response',
                     request, None, Gio.DBusSignalFlags.NONE, response)
opts = {'interactive': GLib.Variant('b', True), 'handle_token': GLib.Variant('s', token)}
path, = bus.call_sync(portal, '/org/freedesktop/portal/desktop',
                      'org.freedesktop.portal.Screenshot', 'Screenshot',
                      GLib.Variant('(sa{sv})', ('', opts)), GLib.VariantType('(o)'),
                      Gio.DBusCallFlags.NONE, 10000).unpack()
if path != request:
    sys.exit(1)
loop.run()
