"""package.py — builds the downloadable artifacts attached to a GitHub release.

The same codebase is packaged three ways:

  * the-narrow-path-<version>-desktop.zip   — installable PWA for Windows,
    macOS and Linux (Chrome/Edge install it as a desktop app), plus a
    "Play offline" launcher for anyone who just wants a folder to open.
  * the-narrow-path-<version>-mobile.zip    — installable PWA for Android and
    iOS, with the Add-to-Home-Screen path documented for iOS.
  * the-narrow-path-<version>-source.zip    — everything, including tools and
    tests, for development.

Each build carries a short README that says exactly how to install it on that
platform, so a release download is self-explanatory.

Run: python3 tools/package.py 1.1.0
"""
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')

# The game itself: everything needed to run offline, nothing else.
GAME_FILES = [
    'index.html',
    'style.css',
    'manifest.webmanifest',
    'sw.js',
    'js/config.js',
    'js/state.js',
    'js/engine.js',
    'js/renderer.js',
    'js/ui.js',
    'js/main.js',
]
GAME_DIRS = ['assets/fonts', 'assets/icons']

# Development extras for the source build.
DEV_FILES = ['README.md', 'LICENSE', 'tools/test.js', 'tools/sim.js',
             'tools/make_icons.py', 'tools/package.py']
DEV_DIRS = ['tools/browser']

DESKTOP_README = """The Narrow Path: Stand Firm in the Storm
=======================================

Desktop build — Windows, macOS, Linux.

This is an installable web app (PWA). Installing it gives you a real
application window, a taskbar or dock icon, and offline play.

Install (recommended)
---------------------
1. Unzip this folder anywhere.
2. Start a local web server in the folder. Any of these work:

     python3 -m http.server 8000
     npx serve .
     php -S localhost:8000

   A server is required because browsers only install apps from http(s),
   not from file://.
3. Open http://localhost:8000 in Chrome, Edge, or Brave.
4. Click "Install App" on the title screen, or use the install icon in the
   address bar.

The app is then in your applications list and works with no network and no
server running.

Play without installing
-----------------------
Open index.html directly in any modern browser. Everything works except
installation and the offline cache, because file:// pages cannot register a
service worker.

Or just play the hosted version: https://mubogi.github.io/the-narrow-path/

Controls
--------
Space  continue along the path
1-6    choose an action or a trial answer
P      pause        J  journal      H  help      M  mute
F      toggle 1x / 2x speed

Your run saves automatically in the browser.
"""

MOBILE_README = """The Narrow Path: Stand Firm in the Storm
=======================================

Mobile build — Android and iPhone/iPad.

This is an installable web app (PWA). It runs full screen with no browser
chrome, and it works offline once installed.

Android (Chrome, Edge, Samsung Internet)
----------------------------------------
Easiest: open the hosted version in your phone browser and install from there.

  https://mubogi.github.io/the-narrow-path/

Tap the install banner, or menu (three dots) > "Install app" / "Add to Home
screen".

To install from this download instead:
1. Unzip the folder onto a computer on the same network.
2. Serve it:  python3 -m http.server 8000
3. On your phone, open http://<your-computer-ip>:8000
4. Use the browser menu to install.

iPhone and iPad (Safari)
------------------------
1. Open https://mubogi.github.io/the-narrow-path/ in Safari.
2. Tap the Share button.
3. Choose "Add to Home Screen".

iOS has no automatic install prompt, so the game shows this instruction on
its title screen when it detects an iPhone or iPad.

Playing on a phone
------------------
The layout is built for small screens down to 360x640 and clears notches and
home indicators. Tap actions, tap trial answers; the keyboard shortcuts are
optional.

Your run saves automatically in the browser.
"""


def collect(paths, dirs, extra_files=(), extra_dirs=()):
    """Return (absolute_path, archive_name) pairs for the given spec."""
    out = []
    for f in list(paths) + list(extra_files):
        full = os.path.join(ROOT, f)
        if not os.path.exists(full):
            raise SystemExit('missing required file: ' + f)
        out.append((full, f))
    for d in list(dirs) + list(extra_dirs):
        base = os.path.join(ROOT, d)
        if not os.path.isdir(base):
            continue
        for root, subdirs, files in os.walk(base):
            subdirs[:] = [s for s in subdirs if s not in ('__pycache__', 'shots')]
            for f in sorted(files):
                if f.endswith('.pyc'):
                    continue
                full = os.path.join(root, f)
                out.append((full, os.path.relpath(full, ROOT)))
    return out


def write_zip(path, entries, readme_text=None, readme_name='README-FIRST.txt'):
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        if readme_text:
            z.writestr('the-narrow-path/' + readme_name, readme_text)
        for full, rel in entries:
            z.write(full, os.path.join('the-narrow-path', rel))
    return path


def main():
    version = sys.argv[1] if len(sys.argv) > 1 else '1.1.0'
    os.makedirs(DIST, exist_ok=True)

    game = collect(GAME_FILES, GAME_DIRS)

    builds = [
        ('desktop', game, DESKTOP_README,
         'Installable PWA for Windows, macOS and Linux. Real app window, offline play.'),
        ('mobile', game, MOBILE_README,
         'Installable PWA for Android and iPhone/iPad. Full screen, offline play.'),
        ('source', collect(GAME_FILES, GAME_DIRS, DEV_FILES, DEV_DIRS), None, None),
    ]

    made = []
    for kind, entries, readme, _desc in builds:
        name = 'the-narrow-path-%s-%s.zip' % (version, kind)
        path = write_zip(os.path.join(DIST, name), entries, readme)
        made.append((name, path, len(entries)))

    # Plain folder of game files, for people who just want to open index.html.
    plain = os.path.join(DIST, 'the-narrow-path-%s-standalone.zip' % version)
    with zipfile.ZipFile(plain, 'w', zipfile.ZIP_DEFLATED) as z:
        for full, rel in game:
            z.write(full, os.path.join('the-narrow-path', rel))
    made.append(('the-narrow-path-%s-standalone.zip' % version, plain, len(game)))

    print('built %d artifacts in dist/' % len(made))
    for name, path, count in made:
        print('  %-46s %7.1f KB  %2d files' % (name, os.path.getsize(path) / 1024, count))


if __name__ == '__main__':
    main()
