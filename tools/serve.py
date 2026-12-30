# Dev server: like `python3 -m http.server`, but tells browsers not to cache (Safari on iOS
# otherwise keeps old modules for a long time). It listens on the home network, so it serves only
# the site files listed below; everything else is 404. Usage: python3 tools/serve.py [port]
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))
SITE_FILES = {'index.html', 'style.css', 'manifest.webmanifest', 'sw.js'}
SITE_DIRS = {'src', 'lang', 'icons', 'fonts', 'art', 'sounds'}  # a new site folder goes here

def allowed(rel):
    parts = rel.split('/')
    if any(p.startswith('.') for p in parts) or rel.lower().endswith('.md'):
        return False
    if len(parts) == 1:
        return rel in SITE_FILES
    return parts[0] in SITE_DIRS or (len(parts) == 2 and parts[0] == 'tools' and rel.endswith('.html'))

assert allowed('src/ui.js') and allowed('tools/icon.html')
assert not any(map(allowed, ['.git/config', 'src/.env', 'CLAUDE.md', 'docs/a.html', 'tools/serve.py', '../x']))

class Site(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def send_head(self):  # GET and HEAD both go through here
        try:
            # translate_path decodes and normalises the URL; realpath follows symlinks
            real = os.path.realpath(self.translate_path(self.path))
            if real == ROOT:
                real = os.path.realpath(os.path.join(ROOT, 'index.html'))
        except ValueError:  # NUL byte in the URL
            real = ROOT
        if os.path.isfile(real) and allowed(os.path.relpath(real, ROOT)):
            return super().send_head()
        self.send_error(404)

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8082
print(f'serving on http://0.0.0.0:{port}/ (no-store)')
ThreadingHTTPServer(('0.0.0.0', port), partial(Site, directory=ROOT)).serve_forever()
