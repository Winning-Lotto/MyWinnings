"""Run MyWinnings on this computer and refresh the lottery data every hour."""
import sys
import threading
import time
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from update import update

PORT = 8765
PUBLIC = Path(__file__).resolve().parent / "public"


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass


def refresh():
    try:
        data = update()
        print(f"Updated {len(data['games'])} games, claims as of {data['asOf']}", flush=True)
    except Exception as error:  # keep serving the last good data
        print(f"Update failed, keeping the last saved data: {error}", flush=True)


def refresh_hourly():
    while True:
        time.sleep(3600)
        refresh()


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), partial(Handler, directory=str(PUBLIC)))
    refresh()
    threading.Thread(target=refresh_hourly, daemon=True).start()
    address = f"http://localhost:{PORT}"
    print(f"MyWinnings is running at {address}. Close this window to stop it.", flush=True)
    if "--open" in sys.argv:
        webbrowser.open(address)
    server.serve_forever()
