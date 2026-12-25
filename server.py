#!/usr/bin/env python3
"""國庫見底的靜態網頁伺服器。遊戲都在瀏覽器裡跑，這裡只送檔案，不收任何資料。
GUOKU_PORT（預設 8015）、GUOKU_HOST（預設 127.0.0.1）、GUOKU_ROOT（預設同一層的 dist）。"""
import gzip, os, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

ROOT = os.path.abspath(os.environ.get('GUOKU_ROOT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dist'))
TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
         '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8'}
CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"


def load(root):
    """開機時把檔案全部讀進記憶體：只有這份清單上的網址存在，不用擔心 ../ 之類的路徑。"""
    files = {}
    for d, _, names in os.walk(root):
        for n in names:
            p = os.path.join(d, n); ext = os.path.splitext(n)[1]
            if ext not in TYPES: continue
            data = open(p, 'rb').read()
            url = '/' + os.path.relpath(p, root).replace(os.sep, '/')
            files[url] = (TYPES[ext], data, gzip.compress(data, 9) if ext in ('.html', '.js', '.css', '.svg', '.txt', '.xml') else None)
    if '/index.html' not in files: sys.exit('找不到 dist/index.html，先跑 npm run build')
    files['/'] = files['/index.html']
    return files


class Handler(BaseHTTPRequestHandler):
    files = {}
    protocol_version = 'HTTP/1.1'
    server_version = 'guoku'; sys_version = ''
    timeout = 30

    def reply(self, code, ctype, body, extra=()):
        self.send_response(code)
        for k, v in (('Content-Type', ctype), ('Content-Length', str(len(body))), ('X-Content-Type-Options', 'nosniff'), ('Referrer-Policy', 'strict-origin'), ('Content-Security-Policy', CSP), *extra):
            self.send_header(k, v)
        self.end_headers()
        if self.command != 'HEAD': self.wfile.write(body)

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == '/healthz': return self.reply(200, 'text/plain; charset=utf-8', b'ok', [('Cache-Control', 'no-store')])
        f = self.files.get(path)
        if not f:
            return self.reply(404, 'text/html; charset=utf-8', '<!DOCTYPE html><meta charset="utf-8"><title>查無此公文</title><p>查無此公文。<a href="/">回到國庫見底</a></p>'.encode(), [('Cache-Control', 'no-store')])
        ctype, data, gz = f
        extra = [('Cache-Control', 'public, max-age=31536000, immutable' if path.startswith('/a/') else 'no-cache' if ctype.startswith('text/html') else 'public, max-age=3600'), ('Vary', 'Accept-Encoding')]
        if gz and 'gzip' in self.headers.get('Accept-Encoding', ''): data = gz; extra.append(('Content-Encoding', 'gzip'))
        self.reply(200, ctype, data, extra)
    do_HEAD = do_GET

    def log_message(self, *a): pass  # 不記誰來過


if __name__ == '__main__':
    Handler.files = load(ROOT)
    host, port = os.environ.get('GUOKU_HOST', '127.0.0.1'), int(os.environ.get('GUOKU_PORT', 8015))
    print(f'國庫見底 {host}:{port}，{len(Handler.files)} 個檔案', flush=True)
    ThreadingHTTPServer((host, port), Handler).serve_forever()
