"""Loopback-only bridge to the three pinned Craft CLI builds."""
import base64
import csv
import json
import re
import shutil
import subprocess
import tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
APPS = {'pptx': 'deckcraft', 'docx': 'wordcraft', 'xlsx': 'gridcraft'}


def executable(name):
    local = ROOT / 'bin' / (name + '-cli')
    return str(local) if local.is_file() else shutil.which(name + '-cli')


def convert(ext, payload):
    exe = executable(APPS[ext])
    if not exe:
        raise ValueError('Missing ' + APPS[ext])
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        src = root / ('source.' + ext)
        src.write_bytes(payload)

        def run(*args):
            return subprocess.run([exe, *args], cwd=root, timeout=90, check=True,
                                  stdout=subprocess.PIPE, stderr=subprocess.PIPE).stdout

        if ext == 'docx':
            return {'text': run('text', src).decode()}
        if ext == 'xlsx':
            target = root / 'table.csv'
            run('convert', src, target)
            with target.open(encoding='utf-8-sig', newline='') as f:
                return {'rows': list(csv.reader(f))}
        dest = root / 'slides'
        dest.mkdir()
        run('render', src, '--all', '--scale', '1', str(dest) + '/')
        files = sorted(dest.glob('*.png'), key=lambda p: int(re.findall(r'\d+', p.stem)[-1]))
        if not files or sum(p.stat().st_size for p in files) > 60_000_000:
            raise ValueError('No slides or render exceeds 60 MB')
        return {'images': ['data:image/png;base64,' + base64.b64encode(p.read_bytes()).decode()
                           for p in files]}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / 'web'), **kwargs)

    def reply(self, data, status=200):
        raw = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.path == '/engines':
            return self.reply({k: bool(executable(v)) for k, v in APPS.items()})
        super().do_GET()

    def do_POST(self):
        host = self.headers.get('Host')
        if (host not in ('localhost:8765', '127.0.0.1:8765')
                or self.headers.get('Origin') != 'http://' + host
                or self.headers.get('X-Folio') != 'local'):
            return self.send_error(403)
        ext = self.path.removeprefix('/import/')
        if ext not in APPS:
            return self.send_error(404)
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 25 * 1024**2:
                raise ValueError('Invalid file size')
            self.reply(convert(ext, self.rfile.read(size)))
        except (ValueError, OSError, subprocess.SubprocessError, IndexError, csv.Error):
            self.reply({'error': APPS[ext] + ' could not import this file.'}, 422)


if __name__ == '__main__':
    print('Open http://127.0.0.1:8765', flush=True)
    ThreadingHTTPServer(('127.0.0.1', 8765), Handler).serve_forever()
