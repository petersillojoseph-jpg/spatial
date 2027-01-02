#!/usr/bin/env python3
"""First installation of upstream Breezy on a clean Bazzite Wayland host.

The launcher may probe or finish setup without a terminal. The only path that
runs a privileged third-party installer requires an interactive host terminal.
The terminal and sudo handle authentication directly.
"""
import argparse
import contextlib
import fcntl
import json
import os
from pathlib import Path, PurePosixPath
import platform
import re
import stat
import subprocess
import sys
import tarfile
import tempfile

from breezy_assets import release, VERSION

GNOME_ID = 'breezydesktop@xronlinux.com'
HERE = Path(__file__).resolve().parent
TERMINALS = ('ptyxis', 'konsole', 'gnome-terminal', 'kgx', 'xdg-terminal-exec')
HOST_PATH = '/usr/bin:/bin'
LABEL = {'gnome': 'GNOME', 'kde': 'Plasma 6'}
BUSY = 'Setup is running in a separate terminal. Keep it open until it finishes.'
INTERRUPTED = 'Setup was interrupted. Check your connection and try again.'
LOGIN = 'Save your work, then sign out and back in once to load Breezy Desktop.'
FINISH = 'Breezy is installed. Finishing display setup…'
PARTIAL = 'Existing XR files found. Open Breezy or use its setup guide to finish. No files were replaced.'


def result(phase, message='', **details):
    return dict(phase=phase, message=message, **details)


def user_dirs():
    home = Path.home()
    return (home, home/'.local/bin', home/'.local/share', home/'.config')


def eligible(kind):
    if sys.platform != 'linux' or os.geteuid() == 0 or platform.machine() != 'x86_64':
        return False
    env = os.environ
    desktop = env.get('XDG_CURRENT_DESKTOP','').upper().split(':')
    try:
        distro = platform.freedesktop_os_release().get('ID', '')
    except OSError:
        return False
    return (distro in ('bazzite', 'bazzite-deck') and env.get('XDG_SESSION_TYPE') == 'wayland'
            and kind.upper() in desktop and (kind != 'kde' or env.get('KDE_SESSION_VERSION') == '6')
            and bool(env.get('DBUS_SESSION_BUS_ADDRESS')) and bool(env.get('WAYLAND_DISPLAY'))
            and not env.get('container') and not Path('/run/.containerenv').exists()
            and not Path('/.dockerenv').exists() and not Path('/.flatpak-info').exists())


def state_dir():
    path = Path.home()/'.local/state/wired-workspace'
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    info = path.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise RuntimeError('Check permissions on the private Workspace state folder.')
    return path


def read_state(kind):
    file = state_dir() / (kind+'.json')
    if not file.exists():
        return {}
    s = file.lstat()
    if not stat.S_ISREG(s.st_mode) or s.st_uid != os.getuid() or s.st_mode & 0o077 or s.st_size > 4096:
        raise RuntimeError('Check the private setup record permissions.')
    data = json.loads(file.read_text())
    if not isinstance(data, dict) or data.get('version') != VERSION:
        return {}
    return data


def record(kind, phase, message, **values):
    dest = state_dir() / (kind+'.json')
    state = dict(result(phase, message, **values), version=VERSION)
    with tempfile.NamedTemporaryFile(dir=dest.parent, mode='w', delete=False) as f:
        json.dump(state, f)
    os.replace(f.name, dest)
    return state


@contextlib.contextmanager
def locked():
    fd = os.open(state_dir()/'setup.lock', os.O_RDWR|os.O_CREAT|os.O_NOFOLLOW, 0o600)
    try:
        if not stat.S_ISREG(os.fstat(fd).st_mode):
            raise RuntimeError('Invalid setup lock.')
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield
    finally:
        os.close(fd)


def run(args, timeout=12):
    return subprocess.run(args, timeout=timeout, stdin=subprocess.DEVNULL, text=True, capture_output=True)


def session_id():
    # Identify a sign-in, including after a reboot. No session secrets or names.
    session = os.getenv('XDG_SESSION_ID', '')
    if not session:
        try:
            session = run(['/usr/bin/loginctl','show-session','self','-p','Id','--value'], 3).stdout.strip()
        except (OSError, subprocess.TimeoutExpired):
            return ''
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,48}',session):
        return ''
    return Path('/proc/sys/kernel/random/boot_id').read_text().strip() + '/' + session


def terminal():
    return next((t for t in TERMINALS if os.access('/usr/bin/'+t, os.X_OK)), None)


def installed(kind):
    _, binary, data, _ = user_dirs()
    if kind == 'gnome':
        return ((data/'gnome-shell/extensions'/GNOME_ID/'metadata.json').is_file()
                and os.access(binary/'virtualdisplay',os.X_OK) and os.access(binary/'breezydesktop',os.X_OK))
    return (binary/'breezy_kwin_uninstall').is_file() and (data/'kwin/effects/breezy_desktop').is_dir()


def blockers(kind):
    home, binary, data, config = user_dirs()
    # Breezy and its privileged driver expand XDG paths differently. Decline
    # nonstandard or shared layouts instead of letting setup change ownership.
    for key, path in [('HOME',home), ('XDG_CONFIG_HOME',config), ('XDG_BIN_HOME',binary),
                      ('XDG_DATA_HOME',data), ('XDG_STATE_HOME',home/'.local/state'), ('BINDIR',binary)]:
        if os.environ.get(key) and Path(os.environ[key]) != path:
            return 'Custom user directories detected. Follow the Breezy guide to keep your paths intact.'
    if not re.fullmatch(r'/[a-zA-Z0-9_./-]+',str(home)):
        return 'Breezy setup needs a standard home folder without spaces or special characters.'
    for name in (home/'bin', home/'.local', home/'.local/state', home/'.local/state/xr_driver',
                 data, config, binary, data/'systemd', data/'systemd/user', data/'gnome-shell',
                 data/'gnome-shell/extensions', data/'applications', data/'glib-2.0/schemas',
                 home/'.local/lib', home/'.local/lib64', home/'.bash_profile', config/'plasma-workspace/env'):
        if name.is_symlink() or (name.exists() and (name.stat().st_uid != os.getuid()
                or name.stat().st_mode & 0o022 or (name == binary and name.stat().st_gid != os.getgid()))):
            return 'Check your local application folders. Setup will not change shared or linked locations.'
    if any((home/'homebrew'/part/name).exists() for part in ['plugins','settings']
           for name in ['decky-XRGaming','XRGaming','XR Gaming']):
        return 'Decky XR Gaming detected. Its driver conflicts with Breezy. Review the setup guide before continuing.'
    markers = [data/'xr_driver', config/'xr_driver', data/'breezy_gnome', data/'breezy_vulkan',
               data/'kwin/effects/breezy_desktop', data/'gnome-shell/extensions'/GNOME_ID,
               data/'applications/com.xronlinux.BreezyDesktop.desktop',config/'plasma-workspace/env/breezy_desktop.sh',
               Path('/usr/share/gnome-shell/extensions')/GNOME_ID, Path('/usr/share/kwin/effects/breezy_desktop'),
               Path('/usr/local/share/gnome-shell/extensions')/GNOME_ID, home/'bin/xreal_driver_uninstall']
    markers += [base/name for base in (binary, Path('/usr/bin'),Path('/usr/local/bin')) for name in
                ['breezydesktop','breezy_gnome_uninstall','breezy_kwin_uninstall','virtualdisplay',
                 'xrDriver','xr_driver_cli','xr_driver_uninstall']]
    if any(p.exists() or p.is_symlink() for p in markers):
        return PARTIAL
    required = ['sudo','systemctl','curl','tar','loginctl','udevadm','bash','python3']
    if kind == 'gnome':
        required += ['gnome-shell','gnome-extensions','gtk-update-icon-cache','glib-compile-schemas',
                     'update-desktop-database','rpm']
    else:
        required += ['distrobox','podman','rpm','kwriteconfig6','kscreen-doctor','busctl']
    missing = [name for name in required if not os.access('/usr/bin/'+name,os.X_OK)]
    if missing:
        return 'Missing host tools — ' + ', '.join(missing) + '. Check your Bazzite desktop image.'
    if not terminal():
        return 'A supported host terminal such as Ptyxis or Konsole is required for setup.'
    if os.statvfs('/var/tmp').f_flag & getattr(os,'ST_NOEXEC',0):
        return 'This host restricts execution in /var/tmp. Use the manual Breezy guide.'
    if kind == 'gnome':
        shell = run(['/usr/bin/gnome-shell','--version']).stdout
        if not re.search(r'\b(4[6-9]|5[01])\b',shell):
            return 'This release supports GNOME Shell versions 46 through 51.'
        if run(['/usr/bin/rpm','-q','pipewire-gstreamer']).returncode:
            return 'The GNOME host needs pipewire-gstreamer. Check your Bazzite image.'
        gi = 'import gi; gi.require_version("Gtk","4.0"); gi.require_version("Adw","1"); gi.require_version("Gst","1.0"); from gi.repository import Gtk, Adw, Gio, GLib, GObject, Gst'
        if run(['/usr/bin/python3','-E','-s','-c',gi]).returncode:
            return 'GTK 4, libadwaita or GStreamer is missing from the host Python environment.'
    return None


def probe(kind):
    if not eligible(kind):
        return result('unsupported')
    state = read_state(kind)
    try:
        with locked():
            pass
    except BlockingIOError:
        return state if state.get('phase') == 'running' else result('running', BUSY, step=1)
    phase = state.get('phase')
    if phase in ('login','finish') and installed(kind):
        if phase == 'login' and state.get('session') and state['session'] == session_id():
            return state
        return result('finish', FINISH)
    if installed(kind):
        if phase in ('running','failed'):
            return result('manual', PARTIAL)
        return result('existing')
    why = blockers(kind)
    if why:
        return result('manual', why)
    return result('offer', state['message'] if phase == 'failed' else INTERRUPTED if phase == 'running' else '',
                  terminal=terminal(), retry=phase in ('failed','running'))


def unpack(archive, directory, root):
    with tarfile.open(archive, mode='r:gz') as f:
        seen = set()
        for member in f:
            path = PurePosixPath(member.name)
            if (not path.parts or path.parts[0]!=root or '..' in path.parts or
                    not (member.isdir() or member.isfile()) or path in seen or member.mode & 0o7000):
                raise RuntimeError('The Breezy package contains an unexpected file.')
            seen.add(path)
        f.extractall(directory, filter='data')
    return directory / root


def packages(kind, directory, progress):
    if kind == 'kde':
        from kwin_build import build
        progress(2, 'Preparing a matching Plasma build in Distrobox…')
        archive = build(directory, lambda text: progress(2,text))
    else:
        progress(2, 'Downloading and verifying Breezy Desktop…')
        archive = release(directory,'breezyGNOME-x86_64.tar.gz')
    prefix = 'GNOME' if kind=='gnome' else 'KWin'
    progress(3,'Checking the XR driver libraries…')
    libs = release(directory,'breezy'+prefix+'-libs-x86_64.tar.gz')
    base = unpack(archive,directory,'breezy_'+('kwin' if kind=='kde' else 'gnome'))
    library = unpack(libs,directory,'breezy_desktop_lib')/'xrDriver-libs-x86_64.tar.gz'
    if not library.is_file() or (base/library.name).exists():
        raise RuntimeError('The driver libraries are incomplete.')
    library.rename(base/library.name)
    for name in ['bin/setup','bin/xr_driver_setup','xrDriver-x86_64.tar.gz']:
        if not (base/name).is_file():
            raise RuntimeError('The Breezy installer is incomplete.')
    return base


def stage_companion(settings):
    # Install both extensions before the same sign-in. GNOME cannot reload
    # newly installed ES modules in an already-running Wayland session.
    from setup import destination, prepare
    prepare(destination(), settings)


def install(kind, settings):
    if not sys.stdin.isatty() or not sys.stdout.isatty():
        raise RuntimeError('Open the installer in a host terminal to authorize the driver.')
    if not eligible(kind):
        raise RuntimeError('Run the installer from Bazzite Desktop Mode on Wayland.')
    with locked():
        issue = blockers(kind)
        if issue:
            raise RuntimeError(issue)
        def progress(step, text):
            print(text, flush=True)
            record(kind,'running',text[:220],step=step)
        progress(1,'Checking the Bazzite desktop and available tools…')
        try:
            with tempfile.TemporaryDirectory(prefix='wired-',dir='/var/tmp') as folder:
                base = packages(kind, Path(folder), progress)
                progress(4,'Approve the XR driver in the terminal. Your password stays with sudo.')
                if subprocess.run(['/usr/bin/sudo','-v']).returncode:
                    raise RuntimeError('Administrator authorization was cancelled. Try setup again when ready.')
                if blockers(kind):
                    raise RuntimeError('The desktop changed during setup. Please check again.')
                progress(5,'Installing Breezy Desktop, the XR driver and its user service…')
                # Run the original release installer as the desktop user. Only
                # its driver step requests sudo. Do not capture terminal I/O.
                outcome = subprocess.run(['/usr/bin/bash','bin/setup'],cwd=base,
                                         env={**os.environ, 'ARCH':'x86_64'})
                if outcome.returncode or not installed(kind):
                    raise RuntimeError('Breezy could not finish. Check the setup terminal before retrying.')
            progress(6,'Preparing the workspace for your next sign-in…')
            if kind == 'gnome':
                stage_companion(settings)
            else:
                command = ['/usr/bin/kwriteconfig6','--file','kwinrc','--group','Plugins',
                           '--key','breezy_desktopEnabled','true']
                if run(command).returncode:
                    raise RuntimeError('Enable Breezy Desktop in Plasma Desktop Effects after signing back in.')
            print(LOGIN,flush=True)
            return record(kind,'login',LOGIN,session=session_id())
        except BaseException as error:
            message = str(error)[:220] if isinstance(error,RuntimeError) else INTERRUPTED
            record(kind,'failed',message)
            raise


def finish(kind):
    """Only activate an installation just staged by this application, once."""
    if not eligible(kind):
        return result('unsupported')
    with locked():
        st = read_state(kind)
        if st.get('phase') != 'login' or not installed(kind):
            return result('manual','Check the installed Breezy Desktop components.')
        if st.get('session') and st['session'] == session_id():
            return st
        if kind == 'gnome':
            tools = ['/usr/bin/gnome-extensions']
            if GNOME_ID not in run(tools+['list']).stdout.splitlines():
                return result('login',LOGIN)
            if run(tools+['enable',GNOME_ID]).returncode or GNOME_ID not in run(tools+['list','--enabled']).stdout.splitlines():
                return result('retry','Enable Breezy in GNOME Extensions, then check again.')
        else:
            bus = ['/usr/bin/busctl','--user','call','org.kde.KWin','/Effects','org.kde.kwin.Effects']
            active = bus+['isEffectLoaded','s','breezy_desktop']
            if run(active).stdout.strip() != 'b true':
                run(bus+['loadEffect','s','breezy_desktop'])
                if run(active).stdout.strip() != 'b true':
                    return result('retry','Sign back in and check Breezy in Plasma Desktop Effects.')
        driver = user_dirs()[1]/'xr_driver_cli'
        if not driver.is_file() or driver.is_symlink() or driver.stat().st_mode & 0o022:
            return result('retry','Check the XR driver installation and sign back in.')
        if run(['/usr/bin/systemctl','--user','is-active','--quiet','xr-driver']).returncode:
            return result('retry','Waiting for the XR driver service. Check again after startup.', starting=True)
        if run([str(driver),'--breezy-desktop','--enable']).returncode:
            return result('retry','Open Breezy Desktop, enable XR and check your access.')
        return record(kind,'complete','Setup finished. Check your access and tracking in Breezy Desktop.')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('operation',choices=['probe','install','finish'])
    parser.add_argument('kind',choices=LABEL)
    parser.add_argument('--screens', type=int, choices=[1,2,3], default=3)
    parser.add_argument('--margin', choices=['compact','roomy'], default='compact')
    parser.add_argument('--placement',choices=['off','side','overlay'],default='side')
    parser.add_argument('--keep-curve',action='store_true')
    args = parser.parse_args()
    os.environ['PATH'] = HOST_PATH
    os.environ['LC_ALL'] = 'C.UTF-8'
    for key in ('SKIP_SYSTEMD','BASH_ENV','ENV','PYTHONPATH','PYTHONHOME','LD_PRELOAD',
                'BREEZY_IGNORE_GST_ERRORS','BREEZY_IGNORE_PYTHON_ERRORS','VIRTUAL_ENV','TMPDIR',
                'SUDO_ASKPASS','SUDO_USER','IGNORE_SYSTEMD_ERRORS','CDPATH'):
        os.environ.pop(key,None)
    interactive = args.operation == 'install'
    try:
        if interactive:
            settings = dict(screens=args.screens,margin=args.margin,placement=args.placement,curve=not args.keep_curve)
            install(args.kind,settings)
        else:
            answer = probe(args.kind) if args.operation == 'probe' else finish(args.kind)
            print(json.dumps(answer))
    except (Exception, KeyboardInterrupt) as error:
        message = str(error)[:220] if isinstance(error,RuntimeError) else 'Check the desktop tools and file permissions, then try again.'
        if interactive:
            print('\n'+message, file=sys.stderr)
            if sys.stdin.isatty():
                with contextlib.suppress(EOFError, KeyboardInterrupt):
                    input('Press Enter to return to Workspace. ')
        else:
            print(json.dumps(result('manual',message)))
        return 1
    return 0


if __name__=='__main__':
    sys.exit(main())
