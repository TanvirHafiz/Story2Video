"""Story2Video local server: serves this folder and (optionally) proxies blocked API calls.
Run with start.bat or:  python server.py
Only listens on 127.0.0.1 and only accepts proxy calls from its own page."""
import http.server, socketserver, urllib.request, urllib.parse, urllib.error, os, sys, threading, webbrowser

PORT = int(os.environ.get("PORT", "8765"))
ROOT = os.path.dirname(os.path.abspath(__file__))
OK_HOSTS = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}
OK_ORIGINS = {f"http://localhost:{PORT}", f"http://127.0.0.1:{PORT}"}
SKIP_REQ = {"host", "origin", "referer", "content-length", "connection", "accept-encoding", "cookie"}
SKIP_RES = {"transfer-encoding", "connection", "content-encoding", "content-length"}


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, fmt, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _guard(self):
        if self.headers.get("Host", "") not in OK_HOSTS:
            self.send_error(403, "bad host")
            return False
        o = self.headers.get("Origin")
        if o and o not in OK_ORIGINS:
            self.send_error(403, "bad origin")
            return False
        return True

    def _proxy(self):
        if not self._guard():
            return
        q = urllib.parse.urlparse(self.path)
        target = urllib.parse.parse_qs(q.query).get("u", [""])[0]
        if urllib.parse.urlparse(target).scheme not in ("http", "https"):
            self.send_error(400, "bad url")
            return
        n = int(self.headers.get("Content-Length") or 0)
        data = self.rfile.read(n) if n else None
        headers = {k: v for k, v in self.headers.items() if k.lower() not in SKIP_REQ}
        req = urllib.request.Request(target, data=data, headers=headers, method=self.command)
        try:
            resp = urllib.request.urlopen(req, timeout=600)
        except urllib.error.HTTPError as e:
            resp = e
        except Exception as e:
            self.send_response(502)
            self.send_header("X-S2V-Proxy-Error", str(e)[:150].replace("\n", " "))
            self.end_headers()
            return
        self.send_response(resp.status if hasattr(resp, "status") else resp.code)
        for k, v in resp.headers.items():
            if k.lower() not in SKIP_RES:
                self.send_header(k, v)
        self.end_headers()
        try:
            while True:
                chunk = resp.read(4096)
                if not chunk:
                    break
                self.wfile.write(chunk)
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        if self.path.startswith("/__ping"):
            if not self._guard():
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/plain")
            self.end_headers()
            self.wfile.write(b"s2v")
        elif self.path.startswith("/__proxy"):
            self._proxy()
        else:
            super().do_GET()

    def do_POST(self):
        if self.path.startswith("/__proxy"):
            self._proxy()
        else:
            self.send_error(405)

    do_PUT = do_POST
    do_DELETE = do_POST


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    try:
        srv = Server(("127.0.0.1", PORT), Handler)
    except OSError:
        print(f"Port {PORT} is busy. Set PORT=8777 and try again.")
        sys.exit(1)
    url = f"http://localhost:{PORT}/"
    print(f"Story2Video running at {url}  (Ctrl+C to stop)")
    if "--no-browser" not in sys.argv:
        threading.Timer(.8, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
