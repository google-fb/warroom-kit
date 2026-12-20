"""戰情室內網模式（R 12-20：平板連同一個 Wi-Fi 也要能開戰情室、畫手繪）。

server.py --lan 才會開：伺服器改聽所有網路介面，本機（127.0.0.1）照常直接用；
其他裝置第一次連進來要輸入 6 位數存取碼（存在 boards/_lan.json，齒輪選單看得到），
通過後瀏覽器記住（cookie，30 天）。同一個 IP 輸錯 10 次要等 10 分鐘。
"""
import html
import json
import os
import secrets
import socket
import threading
import time
from urllib.parse import parse_qs, urlencode, urlparse

import wr

ON = False
COOKIE = "wrlan"
_FILE = os.path.join(wr.BOARDS, "_lan.json")
_LOCK = threading.Lock()
_fails = {}


def is_loopback(ip):
    return ip in ("127.0.0.1", "::1") or ip.startswith("127.") or ip == "::ffff:127.0.0.1"


def code():
    """存取碼：第一次用時產生，之後固定（要換就刪掉 boards/_lan.json 的 code）。"""
    with _LOCK:
        try:
            with open(_FILE, encoding="utf-8") as f:
                c = str(json.load(f).get("code", ""))
            if len(c) == 6 and c.isdigit():
                return c
        except (OSError, ValueError):
            pass
        c = "%06d" % secrets.randbelow(1000000)
        os.makedirs(wr.BOARDS, exist_ok=True)
        tmp = _FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"code": c}, f)
        os.replace(tmp, _FILE)
        return c


def lan_ip():
    """這台電腦在內網的 IP（用 UDP 問路由，不會真的送出封包）。"""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


def info(port):
    ip = lan_ip() if ON else None
    return {"on": ON, "url": ("http://%s:%d/" % (ip, port)) if ip else None, "code": code() if ON else None}


def _cookie_ok(h):
    raw = h.headers.get("Cookie", "")
    for part in raw.split(";"):
        k, _, v = part.strip().partition("=")
        if k == COOKIE and secrets.compare_digest(v, code()):
            return True
    return False


def _page(h, msg, status=403):
    body = ("<!DOCTYPE html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>"
            "<title>戰情室</title><style>body{font:18px -apple-system,'PingFang TC',sans-serif;display:grid;place-items:center;"
            "min-height:90vh;margin:0;background:#f7f6f3;color:#37352f}form{background:#fff;padding:28px 32px;border-radius:12px;"
            "box-shadow:0 2px 12px #0001;text-align:center}input{font-size:28px;width:7.5em;text-align:center;letter-spacing:.2em;"
            "padding:8px;border:1px solid #ccc;border-radius:8px}button{font-size:18px;margin-top:14px;padding:8px 28px;"
            "border:0;border-radius:8px;background:#2383e2;color:#fff}p{color:#787774;font-size:15px}</style>"
            "<form method=get><h2>戰情室</h2><p>%s</p><input name=lan inputmode=numeric autocomplete=off maxlength=6 autofocus>"
            "<br><button>進入</button></form>" % html.escape(msg)).encode("utf-8")
    h.send_response(status)
    h.send_header("Content-Type", "text/html; charset=utf-8")
    h.send_header("Content-Length", str(len(body)))
    h.send_header("Cache-Control", "no-store")
    h.end_headers()
    h.wfile.write(body)


def gate(h):
    """True＝可以繼續處理這個請求；False＝已經回覆（要存取碼／擋下）。"""
    ip = h.client_address[0]
    if is_loopback(ip):
        return True
    if not ON:
        h.send_error(403)
        return False
    if _cookie_ok(h):
        return True
    u = urlparse(h.path)
    q = parse_qs(u.query)
    tried = q.get("lan", [None])[0]
    if h.command != "GET" or tried is None:
        if h.command == "GET" and u.path in ("/", "/index.html"):
            _page(h, "請輸入存取碼（在電腦上戰情室的齒輪選單最下面）", 200)
        else:
            h.send_error(403)
        return False
    now = time.time()
    n, t0 = _fails.get(ip, (0, now))
    if now - t0 > 600:
        n, t0 = 0, now
    if n >= 10:
        _page(h, "輸錯太多次，請 10 分鐘後再試")
        return False
    if not secrets.compare_digest(tried.strip(), code()):
        _fails[ip] = (n + 1, t0)
        _page(h, "存取碼不對，請再試一次")
        return False
    _fails.pop(ip, None)
    rest = {k: v for k, v in q.items() if k != "lan"}
    loc = u.path + ("?" + urlencode(rest, doseq=True) if rest else "")
    h.send_response(302)
    h.send_header("Set-Cookie", "%s=%s; Max-Age=2592000; Path=/; HttpOnly; SameSite=Lax" % (COOKIE, code()))
    h.send_header("Location", loc)
    h.send_header("Content-Length", "0")
    h.end_headers()
    return False
