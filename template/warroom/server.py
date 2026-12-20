#!/usr/bin/env python3
"""戰情室伺服器：提供 index.html、/state（JSON）、/events（SSE，state.json 一改就推送）。

用法：python3 -B tools/warroom/server.py [--port 8490]
只綁 127.0.0.1，純標準函式庫。
"""
import argparse
import json
import os
import subprocess
import sys
import threading
import webbrowser
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
WIDGETS = os.path.join(HERE, "widgets")
INDEX = os.path.join(HERE, "index.html")
LOCK = threading.Lock()
import wr  # noqa: E402  same folder; shares load/save/apply
import inbox  # noqa: E402  全站收件匣（boards/_inbox.json）；CLI 也用同一份邏輯
import sketch  # noqa: E402  手繪（SVG 存檔、清理、AI 改檔後自動更新）
import lan  # noqa: E402  內網模式（--lan）：其他裝置要存取碼
import media  # noqa: E402  媒體庫（boards/_library.json＋library/ 資料夾）


def api(op, board=None):
    """網頁送來的修改（寫進網址 ?b= 指定的專案）。"""
    if op.get("op") == "inbox":   # 收件匣：全站共用，不屬於任何專案
        return inbox.api(op)
    with LOCK:
        wr.use(board)
        kind = op.get("op")
        if kind == "board":   # 切換／新增專案
            if op.get("act") == "new":
                bid = "p" + time.strftime("%Y%m%d%H%M%S")
                wr.new_board(bid, str(op.get("title") or "新專案")[:60])
                wr.set_current(bid)
                return {"id": bid}
            if op.get("act") == "use":
                wr.set_current(str(op.get("id")))
                return True
            return False
        s = wr.load()
        if kind == "move":
            for d in s.get("ideas", []):
                if d["id"] == op["id"]:
                    d["x"], d["y"] = int(op["x"]), int(op["y"])
        elif kind == "moveMany":   # 框選後一起拖：一次存
            pos = {str(x["id"]): (int(x["x"]), int(x["y"])) for x in op.get("items", [])}
            for d in s.get("ideas", []):
                if d["id"] in pos:
                    d["x"], d["y"] = pos[d["id"]]
        elif kind == "link":   # 畫布連線：add／del／label
            act = op.get("act")
            if act == "add":
                lab = str(op.get("label") or "")
                wr.apply(s, ["link", str(op.get("from")), str(op.get("to"))] + ([lab] if lab else []))
            elif act == "del":
                wr.apply(s, ["rm", "link", str(op.get("id"))])
            elif act == "label":
                hit = [l for l in s.get("links", []) if l["id"] == op.get("id")]
                if not hit:
                    raise ValueError("沒有這條連線")
                hit[0]["label"] = str(op.get("label") or "").strip()[:80]
            else:
                return False
        elif kind == "delMany":   # 框選後一起移除（連線一起移除）
            ids = [str(x) for x in op.get("ids", [])]
            names = [d.get("text") or d.get("title") or d["id"] for d in s.get("ideas", []) if d["id"] in ids]
            for i in ids:
                wr.apply(s, ["rm", "idea", i])
            if names:
                wr.log(s, "畫布移除 %d 個：%s" % (len(names), "、".join(names)[:200]))
        elif kind == "front":   # 畫布元素浮到最上層
            for d in s.get("ideas", []):
                if d["id"] == op["id"]:
                    d["z"] = int(op["z"])
        elif kind == "add":
            ideas = s.setdefault("ideas", [])
            iid = wr.next_id(ideas, "i")
            wr.apply(s, ["idea", iid, str(op["text"])[:200]])
            if "x" in op:
                wr.apply(s, ["idea", iid, str(op["text"])[:200], str(int(op["x"])), str(int(op["y"]))])
        elif kind == "size":
            wr.apply(s, ["size", str(op["id"]), str(int(op["w"]))] + ([str(int(op["h"]))] if op.get("h") else []))
        elif kind == "embed":   # 貼網址內嵌
            url = str(op.get("url", "")).strip()
            if not url.startswith(("http://", "https://")):
                raise ValueError("網址要以 http:// 或 https:// 開頭")
            wr.add_embed(s, str(op.get("title") or url)[:80], url, "canvas" if op.get("to") == "canvas" else "page")
        elif kind == "md":   # Markdown 卡／畫布元素：act add（title, md, to）／set（id, md：✏️ 完成、勾選待辦）
            act = op.get("act")
            if act == "add":
                iid = wr.add_md(s, str(op.get("title") or "Markdown")[:80], op.get("md") or "",
                                "canvas" if op.get("to") == "canvas" else "page")
                wr.save(s)
                return {"id": iid, "to": "canvas" if op.get("to") == "canvas" else "page"}
            if act == "set":
                wr.set_md(s, str(op.get("id") or ""), op.get("md"), quiet=True)
            else:
                return False
        elif kind == "promote":  # 便利貼升級成任務（負責人 Claude），便利貼移除
            hit = [d for d in s.get("ideas", []) if d["id"] == op["id"] and d.get("kind", "note") == "note"]
            if hit:
                wr.apply(s, ["task", wr.next_id(s["tasks"], "p"), hit[0]["text"], "todo", "@Claude"])
                wr.apply(s, ["rm", "idea", op["id"]])
        elif kind == "del":
            hit = [d for d in s.get("ideas", []) if d["id"] == op["id"]]
            wr.apply(s, ["rm", "idea", op["id"]])
            if hit:
                wr.log(s, "畫布移除：" + (hit[0].get("text") or hit[0].get("title") or hit[0]["id"]))
        elif kind == "task":   # 網頁改任務的截止日（due 'MM-DD'，空＝清除）／優先級（pri 1 2 3，空或 0＝清除）
            t = wr.find(s.get("tasks", []), "id", str(op.get("id")))
            if t is None:
                raise ValueError("沒有這筆任務")
            keys = [k for k in ("due", "pri") if k in op]
            if not keys:
                return False
            for k in keys:   # 先檢查格式，錯了整筆不寫
                wr.set_meta(dict(t), k, op[k])
            wr.log(s, "任務 %s：%s" % (t["text"], "、".join(wr.set_meta(t, k, op[k]) for k in keys)))
        elif kind == "sub":    # 子任務：act add（text）／set（sub, done 不給＝切換）／rm（sub）
            act = op.get("act")
            if act not in ("add", "set", "rm"):
                return False
            done = op.get("done")
            wr.sub_act(s, str(op.get("id")), act, str(op.get("sub") or ""), str(op.get("text") or ""),
                       None if done is None else bool(done))
        elif kind == "tasknode":   # 任務綁決策樹節點：node "n13"；null／空＝解除
            t = wr.find(s.get("tasks", []), "id", str(op.get("id")))
            if t is None:
                raise ValueError("沒有這筆任務")
            old = t.get("node") or ""
            new = str(op.get("node") or "")
            if old == new:
                return True
            wr.log(s, "任務 %s：%s" % (t["text"], wr.set_node(s, t, new)))
        elif kind == "pomo":
            wr.pomo_act(s, str(op.get("act")), op.get("arg"))
        elif kind == "imgdel":
            wr.apply(s, ["rm", "image", str(op["id"])])
        elif kind == "rename":
            wr.rename(s, str(op.get("id", "")), str(op.get("text", "")))
        elif kind == "imgtitle":
            for g in s.get("images", []):
                if g["id"] == op["id"]:
                    g["title"] = str(op["title"])[:80]
        elif kind == "layout":
            # 只收兩欄以上的畫面送來的排版（R 12-20：手機一欄的排版蓋掉電腦的）；舊版網頁沒送 cols，一樣不收
            if not str(op.get("cols", "")).isdigit() or int(op["cols"]) < 2:
                raise ValueError("窄畫面（一欄）或舊版網頁的排版不存，請重新整理網頁")
            ok = {c[0] for c in wr.CARDS} | {"img-" + g["id"] for g in s.get("images", [])}
            s.setdefault("ui", {})["layout"] = [
                dict({"id": x["id"], "w": int(x["w"]), "h": int(x["h"]), "c": bool(x.get("c"))},
                     **({"col": int(x["col"]), "row": int(x["row"])} if str(x.get("col", "")).isdigit() and str(x.get("row", "")).isdigit() and int(x["col"]) > 0 and int(x["row"]) > 0 else {}))
                for x in op["layout"] if x.get("id") in ok or wr.is_brk(x.get("id"))]
        elif kind == "ui":
            ui = s.setdefault("ui", {})
            if "scale" in op or "free" in op or op.get("theme") in ("auto", "light", "dark"):   # 字級、外觀、自由擺放：所有專案共用
                R = wr.reg()
                if "scale" in op:
                    R["ui"]["scale"] = max(0.6, min(3.0, float(op["scale"])))
                if op.get("theme") in ("auto", "light", "dark"):
                    R["ui"]["theme"] = op["theme"]
                if "free" in op:
                    R["ui"]["free"] = bool(op["free"])
                wr.save_reg(R)
            if isinstance(op.get("taskView"), dict):
                ui["taskView"] = wr.norm_tv(op["taskView"])
            if isinstance(op.get("logView"), str):
                ui["logView"] = ",".join(k for k in op["logView"].split(",") if k in wr.LOG_KINDS)
        else:
            return False
        wr.save(s)
        return True


def upload(name, title, data, to="", board=None):
    """網頁上傳圖片或 HTML：存進 media/（不覆蓋），放到頁面（卡片）或畫布。"""
    ext = os.path.splitext(name)[1].lower()
    if ext not in wr.IMG_EXT + wr.HTML_EXT:
        raise ValueError("只接受圖片或 HTML：" + " ".join(wr.IMG_EXT + wr.HTML_EXT))
    os.makedirs(wr.MEDIA, exist_ok=True)
    with LOCK:
        wr.use(board)
        s = wr.load()
        tmp = os.path.join(wr.MEDIA, ".upload%s" % ext)
        with open(tmp, "wb") as f:
            f.write(data)
        t = title or os.path.splitext(os.path.basename(name))[0]
        if ext in wr.HTML_EXT:
            wr.add_embed(s, t, tmp, "canvas" if to == "canvas" else "page")
        elif to == "canvas":
            wr.add_canvas_image(s, t, tmp)
        else:
            wr.add_image(s, t, tmp)
        os.replace(tmp, tmp + ".last")  # 暫存檔留著（下次上傳覆蓋），不刪檔
        wr.save(s)


def ticker():
    """番茄鐘：時間到由伺服器結算，網頁沒開也會記錄。"""
    while True:
        time.sleep(2)
        try:
            with LOCK:
                wr.pomo_tick()
        except Exception:  # keep ticking
            pass


def pick_board(board):
    R = wr.reg()
    return board if board in R["boards"] else (R["current"] if R["current"] in R["boards"] else R["boards"][0])


def read_state(board=None):
    """專案內容＋共用設定（字級、外觀）＋全站番茄鐘＋專案清單。"""
    bid = pick_board(board)
    try:
        with open(os.path.join(wr.BOARDS, bid + ".json"), encoding="utf-8") as f:
            d = json.load(f)
    except FileNotFoundError:
        d = wr.empty()
    R = wr.reg()
    d["ui"] = dict(d.get("ui", {}), **R.get("ui", {}))
    d["pomo"] = wr.pomo(R=R)
    d["board"], d["boards"], d["current"] = bid, wr.boards(), R["current"]
    sketch.stamp(d)
    return json.dumps(d, ensure_ascii=False)


def inbox_mtime():
    try:
        return os.stat(inbox.INBOX).st_mtime_ns
    except FileNotFoundError:
        return 0


def read_inbox():
    return json.dumps(inbox.load(), ensure_ascii=False)


def mtime(board=None):
    m = 0
    bf = os.path.join(wr.BOARDS, pick_board(board) + ".json")
    for fp in (bf, wr.REG):
        try:
            m += os.stat(fp).st_mtime_ns
        except FileNotFoundError:
            pass
    return m + sketch.watch_mtime(bf)   # AI 直接改手繪 SVG 檔，畫面也會更新


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        if not lan.gate(self):
            return
        q = parse_qs(urlparse(self.path).query)
        board = q.get("b", [None])[0]
        if self.path.split("?")[0] == "/api/sketch":
            return self._sketch(board)
        if self.path.split("?")[0].startswith("/api/library"):
            return self._library(q)
        if self.path.startswith("/api/upload"):
            try:
                n = int(self.headers.get("Content-Length", "0"))
                if n > 40 * 1024 * 1024:
                    raise ValueError("檔案超過 40 MB")
                upload(q.get("name", ["image.png"])[0], q.get("title", [""])[0], self.rfile.read(n),
                       q.get("to", [""])[0], board)
            except Exception as e:
                return self._send(400, str(e), "text/plain; charset=utf-8")
            return self._send(200, "ok", "text/plain")
        if self.path.split("?")[0] == "/api/open":
            return self._open_url()
        if self.path.split("?")[0] != "/api":
            return self._send(404, "not found", "text/plain")
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if n > 2 * 1024 * 1024:   # Markdown 上限 200 KB；整筆修改不會超過這個
                raise ValueError("送出的資料太大")
            ok = api(json.loads(self.rfile.read(n).decode("utf-8")), board)
        except (Exception, SystemExit) as e:  # bad input: report, keep serving
            return self._send(400, str(e), "text/plain; charset=utf-8")
        if isinstance(ok, dict):
            return self._send(200, json.dumps(ok), "application/json")
        self._send(200 if ok else 400, "ok" if ok else "bad op", "text/plain")

    def _library(self, q):
        """媒體庫：/api/library/upload（檔案本體）、/api/library/open（在 Mac 上打開）、/api/library（JSON 動作）。"""
        p = self.path.split("?")[0]
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if p == "/api/library/upload":
                def u8(v):   # 沒有 %-編碼的中文（例如 curl）會被當成 latin-1 讀進來，轉回 UTF-8
                    try:
                        return v.encode("latin-1").decode("utf-8")
                    except (UnicodeEncodeError, UnicodeDecodeError):
                        return v
                q = {k: [u8(x) for x in v] for k, v in q.items()}
                r = media.receive(self.rfile, n, q.get("name", ["file"])[0], q.get("source", [""])[0],
                                  q.get("mode", ["new"])[0], q.get("id", [None])[0])
            else:
                if n > 256 * 1024:
                    raise ValueError("送出的資料太大")
                o = json.loads(self.rfile.read(n).decode("utf-8"))
                if p == "/api/library/open":
                    if not lan.is_loopback(self.client_address[0]):
                        raise ValueError("只有這台電腦能打開檔案")
                    media.open_file(str(o.get("id", "")))
                    r = {"ok": True}
                elif p == "/api/library":
                    r = media.api(o)
                else:
                    return self._send(404, "not found", "text/plain")
        except (Exception, SystemExit) as e:
            return self._send(400, str(e), "text/plain; charset=utf-8")
        return self._send(200, json.dumps(r, ensure_ascii=False), "application/json; charset=utf-8")

    def _sketch(self, board):
        """手繪存檔：{act:"new", to, title, svg} 新增；{act:"save", where, id, svg, title?} 改同一個檔案。"""
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if n > sketch.MAX_BYTES + 65536:
                raise ValueError("手繪檔太大")
            o = json.loads(self.rfile.read(n).decode("utf-8"))
            with LOCK:
                wr.use(board)
                s = wr.load()
                if o.get("act") == "new":
                    w, iid = sketch.create(s, o.get("title", ""), o.get("svg", ""), o.get("to", "page"))
                elif o.get("act") == "save":
                    w, iid = sketch.save(s, o.get("where"), str(o.get("id", "")), o.get("svg", ""), o.get("title"))
                else:
                    raise ValueError("act 只能是 new 或 save")
                wr.save(s)
        except (Exception, SystemExit) as e:
            return self._send(400, str(e), "text/plain; charset=utf-8")
        return self._send(200, json.dumps({"ok": True, "where": w, "id": iid}), "application/json")

    def _open_url(self):
        """用這台電腦的預設瀏覽器開新分頁（R 12-19：Claude 桌面版的瀏覽器窗格不讓網頁自己開新分頁，
        點 Markdown 連結會把戰情室整頁導走）。只收戰情室自己頁面送來的 http(s) 網址。"""
        port = self.server.server_address[1]
        if not lan.is_loopback(self.client_address[0]):   # 平板等其他裝置不能叫這台電腦開網址
            return self._send(403, "只有這台電腦上的戰情室可以用", "text/plain; charset=utf-8")
        same = self.headers.get("Sec-Fetch-Site", "") == "same-origin" or \
            self.headers.get("Origin", "") in ("http://127.0.0.1:%d" % port, "http://localhost:%d" % port)
        if not same or "application/json" not in self.headers.get("Content-Type", ""):
            return self._send(403, "只接受戰情室頁面送來的請求", "text/plain; charset=utf-8")
        try:
            n = int(self.headers.get("Content-Length", "0"))
            url = str(json.loads(self.rfile.read(min(n, 8192)).decode("utf-8")).get("url", ""))
            p = urlparse(url)
            if p.scheme not in ("http", "https") or not p.netloc or len(url) > 4000 or any(c in url for c in "\r\n\0 "):
                raise ValueError("只能開 http(s) 網址")
            if sys.platform == "darwin":
                subprocess.Popen(["open", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            elif not webbrowser.open_new_tab(url):
                raise ValueError("找不到可以開網址的瀏覽器")
        except Exception as e:
            return self._send(400, str(e), "text/plain; charset=utf-8")
        return self._send(200, "ok", "text/plain")

    def _send(self, code, body, ctype):
        b = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(b)

    def _file(self, fp, ctype, sandbox=False):
        with open(fp, "rb") as f:
            b = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-cache")
        if sandbox:   # 內嵌的 HTML：不能碰戰情室本身（沒有同源權限）
            self.send_header("Content-Security-Policy", "sandbox allow-scripts allow-same-origin allow-popups allow-forms")
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if not lan.gate(self):
            return
        path = self.path.split("?")[0]
        board = parse_qs(urlparse(self.path).query).get("b", [None])[0]
        if path == "/api/lan":   # 齒輪選單：平板要用的網址與存取碼（只給這台電腦看）
            if not lan.is_loopback(self.client_address[0]):
                return self._send(200, json.dumps({"on": lan.ON, "remote": True}), "application/json")
            return self._send(200, json.dumps(lan.info(self.server.server_address[1])), "application/json")
        if path.startswith(("/css/", "/js/")):   # 網頁拆出來的樣式與程式
            folder, name = path.split("/")[1], os.path.basename(path)
            fp = os.path.join(HERE, folder, name)
            if name.endswith((".css", ".js")) and os.path.isfile(fp):
                return self._file(fp, "text/css; charset=utf-8" if name.endswith(".css")
                                  else "text/javascript; charset=utf-8")
            return self._send(404, "not found", "text/plain")
        if path.startswith("/widgets/"):
            name = os.path.basename(path)
            fp = os.path.join(WIDGETS, name)
            if name.endswith(".html") and os.path.isfile(fp):
                return self._file(fp, "text/html; charset=utf-8", sandbox=True)
            return self._send(404, "not found", "text/plain")
        if path in ("/", "/index.html"):
            with open(INDEX, encoding="utf-8") as f:
                return self._send(200, f.read(), "text/html; charset=utf-8")
        if path.startswith("/media/"):
            name = os.path.basename(path)
            fp = os.path.join(wr.MEDIA, name)
            ext = os.path.splitext(name)[1].lower()
            if ext in wr.HTML_EXT and os.path.isfile(fp):
                return self._file(fp, "text/html; charset=utf-8", sandbox=True)
            if ext in wr.IMG_EXT and os.path.isfile(fp):
                ctype = {".svg": "image/svg+xml", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}.get(ext, "image/" + ext[1:])
                with open(fp, "rb") as f:
                    b = f.read()
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(b)))
                # 程式檔（網頁、樣式、內嵌小工具）每次都檢查有沒有新版；圖片才快取
                self.send_header("Cache-Control", "no-cache" if ctype.startswith(("text/", "application/javascript")) else "max-age=3600")
                self.end_headers()
                self.wfile.write(b)
                return
            return self._send(404, "not found", "text/plain")
        if path == "/archive":   # 歸檔的舊任務：網頁展開時才讀
            fp = os.path.join(wr.BOARDS, pick_board(board) + ".archive.json")
            try:
                with open(fp, encoding="utf-8") as f:
                    body = f.read()
            except FileNotFoundError:
                body = "[]"
            return self._send(200, body, "application/json; charset=utf-8")
        if path == "/inbox":
            return self._send(200, read_inbox(), "application/json; charset=utf-8")
        if path == "/library":
            return self._send(200, media.read_public(), "application/json; charset=utf-8")
        if path.startswith("/libthumb/"):   # 媒體庫縮圖：只給點陣圖，不讓瀏覽器猜型別
            try:
                fp, ctype = media.thumb_path(os.path.basename(path))
            except ValueError:
                return self._send(404, "not found", "text/plain")
            with open(fp, "rb") as f:
                b = f.read()
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(b)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(b)
            return
        if path == "/state":
            return self._send(200, read_state(board), "application/json; charset=utf-8")
        if path == "/events":
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            last, ilast, llast, beat = None, None, None, time.time()
            try:
                while True:
                    m = mtime(board)
                    if m != last:
                        last = m
                        data = read_state(board).replace("\n", " ")
                        self.wfile.write(("data: " + data + "\n\n").encode("utf-8"))
                        self.wfile.flush()
                        beat = time.time()
                    im = inbox_mtime()
                    if im != ilast:   # 收件匣另外送（event: inbox），專案內容的格式不變
                        ilast = im
                        data = read_inbox().replace("\n", " ")
                        self.wfile.write(("event: inbox\ndata: " + data + "\n\n").encode("utf-8"))
                        self.wfile.flush()
                        beat = time.time()
                    lm = media.mtime()
                    if lm != llast:   # 媒體庫另外送（event: library）
                        llast = lm
                        self.wfile.write(("event: library\ndata: " + media.read_public().replace("\n", " ") + "\n\n").encode("utf-8"))
                        self.wfile.flush()
                        beat = time.time()
                    elif time.time() - beat > 15:
                        self.wfile.write(b": ping\n\n")
                        self.wfile.flush()
                        beat = time.time()
                    time.sleep(0.25)
            except (BrokenPipeError, ConnectionResetError):
                return
        self._send(404, "not found", "text/plain")


class EmbedH(H):
    """內嵌內容專用（另一個連接埠＝另一個來源）：只給 /widgets/ 和 /media/ 的檔案，碰不到戰情室的 /api 和資料。"""
    def do_POST(self):
        self._send(404, "not found", "text/plain")

    def do_GET(self):
        if not lan.gate(self):
            return
        path = self.path.split("?")[0]
        if path.startswith(("/widgets/", "/media/")):
            return H.do_GET(self)
        self._send(404, "not found", "text/plain")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8490)
    ap.add_argument("--lan", action="store_true", help="同一個 Wi-Fi 的平板、手機也能連（要存取碼，齒輪選單看得到）")
    a = ap.parse_args()
    lan.ON = a.lan
    host = "0.0.0.0" if a.lan else "127.0.0.1"
    print("warroom on http://127.0.0.1:%d  boards=%s%s" % (a.port, wr.BOARDS, "  （內網模式）" if a.lan else ""), flush=True)
    threading.Thread(target=ticker, daemon=True).start()
    emb = ThreadingHTTPServer((host, a.port + 1), EmbedH)
    threading.Thread(target=emb.serve_forever, daemon=True).start()
    ThreadingHTTPServer((host, a.port), H).serve_forever()
