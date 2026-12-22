"""Serves the cowl deploy page on http://127.0.0.1:8766 and saves what it deploys to deployed.json.

Run:  python3 serve.py
Only this machine can reach it. Only the page itself (same origin) may write deployed.json.
"""
import http.server
import json
import os
import re
from urllib.parse import parse_qs, urlsplit

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("PORT", "8766"))
ORIGINS = {f"http://127.0.0.1:{PORT}", f"http://localhost:{PORT}"}


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        url = urlsplit(self.path)
        if url.path != "/deployed":
            return self.send_error(404)
        # a run for a token launched elsewhere (?token=0x...) is saved apart from deployed.json
        token = parse_qs(url.query).get("token", [""])[0]
        if token and not re.fullmatch(r"0x[0-9a-fA-F]{40}", token):
            return self.send_error(400, "Bad token address")
        name = f"launch-{token.lower()}.json" if token else "deployed.json"
        if self.headers.get("Origin") not in ORIGINS:
            return self.send_error(403, "Only the deploy page may save results")
        length = int(self.headers.get("Content-Length") or 0)
        if not 0 < length <= 200_000:
            return self.send_error(413)
        try:
            data = json.loads(self.rfile.read(length))
            assert isinstance(data, dict) and isinstance(data.get("out"), dict)
        except Exception:
            return self.send_error(400, "Bad JSON")
        with open(os.path.join(ROOT, name), "w") as f:
            json.dump(data, f, indent=2)
        self.send_response(204)
        self.end_headers()


if __name__ == "__main__":
    print(f"cowl deploy page: http://127.0.0.1:{PORT}")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
