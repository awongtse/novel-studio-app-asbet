#!/usr/bin/env python3
"""Server sinkronisasi Novel Studio (mandiri, tanpa dependensi).

Jalankan:   python3 sync_server.py --token RAHASIA --port 8787 --dir data
Lalu isi di Novel Studio: Settings -> Sinkronisasi cloud -> URL (mis. http://localhost:8787) dan token yang sama.

API (semua butuh header  Authorization: Bearer <token>):
  GET  /ping                -> {"ok": true}
  GET  /novels              -> [{id, name, rev, updatedAt}]
  GET  /novels/<id>         -> {rev, updatedAt, state}
  PUT  /novels/<id>         -> body {"state": {...}}, header If-Match: <rev yang diharapkan> (0 = baru)
                               200 {"rev": n}  |  409 {"rev": n} bila revisi di server sudah lebih baru

Untuk akses dari internet, taruh di belakang HTTPS (mis. Caddy/nginx) dan jangan bagikan token.
"""
import argparse, json, os, re, tempfile, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from hmac import compare_digest

ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
MAX_BYTES = 50 * 1024 * 1024


class Handler(BaseHTTPRequestHandler):
    token = ""
    data_dir = "data"

    def log_message(self, fmt, *args):
        pass

    def _send(self, code, payload=None):
        body = json.dumps(payload if payload is not None else {}).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, If-Match")
        self.send_header("Access-Control-Allow-Methods", "GET, PUT, OPTIONS")

    def _authorized(self):
        got = self.headers.get("Authorization", "")
        return got.startswith("Bearer ") and compare_digest(got[7:], self.token)

    def _path(self, nid):
        return os.path.join(self.data_dir, nid + ".json")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if not self._authorized():
            return self._send(401, {"error": "token salah"})
        if self.path == "/ping":
            return self._send(200, {"ok": True})
        if self.path == "/novels":
            out = []
            for f in sorted(os.listdir(self.data_dir)):
                if f.endswith(".json"):
                    with open(os.path.join(self.data_dir, f), encoding="utf-8") as fh:
                        d = json.load(fh)
                    out.append({"id": f[:-5], "name": d["state"].get("project", f[:-5]), "rev": d["rev"], "updatedAt": d["updatedAt"]})
            return self._send(200, out)
        m = re.match(r"^/novels/([^/]+)$", self.path)
        if m and ID_RE.match(m.group(1)):
            p = self._path(m.group(1))
            if not os.path.exists(p):
                return self._send(404, {"error": "tidak ditemukan"})
            with open(p, encoding="utf-8") as fh:
                return self._send(200, json.load(fh))
        self._send(404, {"error": "rute tidak dikenal"})

    def do_PUT(self):
        if not self._authorized():
            return self._send(401, {"error": "token salah"})
        m = re.match(r"^/novels/([^/]+)$", self.path)
        if not (m and ID_RE.match(m.group(1))):
            return self._send(404, {"error": "rute tidak dikenal"})
        length = int(self.headers.get("Content-Length", 0))
        if length <= 0 or length > MAX_BYTES:
            return self._send(413, {"error": "ukuran tidak valid"})
        try:
            state = json.loads(self.rfile.read(length))["state"]
            expected = int(self.headers.get("If-Match", "0"))
        except Exception:
            return self._send(400, {"error": "permintaan tidak valid"})
        p = self._path(m.group(1))
        current = 0
        if os.path.exists(p):
            with open(p, encoding="utf-8") as fh:
                current = json.load(fh)["rev"]
        if expected != current:
            return self._send(409, {"error": "revisi bentrok", "rev": current})
        doc = {"rev": current + 1, "updatedAt": int(time.time() * 1000), "state": state}
        fd, tmp = tempfile.mkstemp(dir=self.data_dir)
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(doc, fh, ensure_ascii=False)
        os.replace(tmp, p)  # tulis atomik
        self._send(200, {"rev": doc["rev"]})


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--token", default=os.environ.get("NS_TOKEN", ""))
    ap.add_argument("--port", type=int, default=8787)
    ap.add_argument("--host", default="127.0.0.1", help="ganti 0.0.0.0 agar bisa diakses dari jaringan")
    ap.add_argument("--dir", default="data")
    a = ap.parse_args()
    if len(a.token) < 8:
        raise SystemExit("Token wajib diisi (minimal 8 karakter): --token atau variabel NS_TOKEN")
    os.makedirs(a.dir, exist_ok=True)
    Handler.token, Handler.data_dir = a.token, a.dir
    print(f"Server sinkronisasi di http://{a.host}:{a.port}  (data: {os.path.abspath(a.dir)})")
    ThreadingHTTPServer((a.host, a.port), Handler).serve_forever()
