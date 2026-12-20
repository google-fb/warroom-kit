#!/usr/bin/env python3
"""戰情室手繪（R 12-20）：像簽名板，畫出來存成 SVG；人和 AI 都可以改同一個檔案。

  python3 -B sketch.py [-b 專案] list                 列出手繪圖（ID、放哪裡、標題、SVG 檔案路徑）
  python3 -B sketch.py [-b 專案] path ID              印出某張手繪圖的 SVG 檔案路徑（AI 直接改這個檔）
  python3 -B sketch.py [-b 專案] new "標題" 檔案.svg [--to canvas|page]   用現成的 SVG 建一張手繪圖

資料：頁面卡（images）或畫布元素（ideas kind=image）多一個 "sketch": true，圖存在 media/*.svg。
AI 改 SVG 檔案後，網頁會自動更新（伺服器每 0.25 秒看一次手繪檔的修改時間）。
存檔一律先過 sanitize()：只留畫圖用的標籤與屬性（不留 script、事件屬性、外部連結）。
"""
import json
import os
import sys
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wr  # noqa: E402

SVG_NS = "http://www.w3.org/2000/svg"
XLINK = "http://www.w3.org/1999/xlink"
ET.register_namespace("", SVG_NS)
ET.register_namespace("xlink", XLINK)
MAX_BYTES = 3 * 1024 * 1024
TAGS = {"svg", "g", "path", "polyline", "polygon", "line", "rect", "circle", "ellipse", "text", "tspan",
        "defs", "title", "desc", "marker", "linearGradient", "radialGradient", "stop", "clipPath", "mask",
        "use", "symbol"}
ATTRS = {"id", "class", "d", "points", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry",
         "width", "height", "viewBox", "preserveAspectRatio", "transform", "fill", "fill-opacity", "fill-rule",
         "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "stroke-dasharray",
         "stroke-miterlimit", "opacity", "font-size", "font-family", "font-weight", "text-anchor",
         "dominant-baseline", "dx", "dy", "offset", "stop-color", "stop-opacity", "markerWidth", "markerHeight",
         "refX", "refY", "orient", "markerUnits", "gradientUnits", "clip-path", "mask", "marker-start",
         "marker-mid", "marker-end", "vector-effect", "paint-order", "href", "data-by", "data-t", "version"}


def _local(name):
    return name.split("}", 1)[1] if name.startswith("{") else name


def _safe_url_value(v):
    """屬性值裡的 url(...) 只能指向檔案內部（#id）。"""
    low = v.replace(" ", "").lower()
    return "url(" not in low or all(part.startswith("#") for part in low.split("url(")[1:])


def sanitize(text):
    """把 SVG 文字清成只剩畫圖用的內容；不是 SVG 就丟 ValueError。"""
    if not isinstance(text, str) or not text.strip():
        raise ValueError("SVG 是空的")
    if len(text.encode("utf-8")) > MAX_BYTES:
        raise ValueError("SVG 超過 3 MB")
    if "<!DOCTYPE" in text or "<!ENTITY" in text:
        raise ValueError("SVG 不能有 DOCTYPE／ENTITY")
    root = ET.fromstring(text)
    if _local(root.tag) != "svg":
        raise ValueError("最外層不是 <svg>")

    def clean(el):
        for ch in list(el):
            tag = _local(ch.tag) if isinstance(ch.tag, str) else ""
            if tag not in TAGS:
                el.remove(ch)
                continue
            ch.tag = "{%s}%s" % (SVG_NS, tag)
            clean(ch)
        for k in list(el.attrib):
            name, v = _local(k), el.attrib[k]
            if name not in ATTRS or not _safe_url_value(v):
                del el.attrib[k]
                continue
            if name == "href":   # use 只能指向檔案內部
                del el.attrib[k]
                if v.startswith("#"):
                    el.set("href", v)
    root.tag = "{%s}svg" % SVG_NS
    clean(root)
    if not root.get("viewBox"):
        w, h = root.get("width", "1200"), root.get("height", "800")
        try:
            root.set("viewBox", "0 0 %g %g" % (float(str(w).rstrip("px")), float(str(h).rstrip("px"))))
        except ValueError:
            root.set("viewBox", "0 0 1200 800")
    return ET.tostring(root, encoding="unicode")


def items(s):
    """(放哪裡, 項目) 的清單：page＝頁面卡，canvas＝畫布元素。"""
    out = [("page", g) for g in s.get("images", []) if g.get("sketch")]
    out += [("canvas", d) for d in s.get("ideas", []) if d.get("sketch") and d.get("kind") == "image"]
    return out


def file_of(item):
    src = item.get("src", "")
    if not src.startswith("/media/"):
        raise ValueError("手繪圖的檔案不在 media/")
    name = os.path.basename(src)
    if not name.endswith(".svg"):
        raise ValueError("手繪圖不是 SVG")
    return os.path.join(wr.MEDIA, name)


def find(s, where, iid):
    for w, it in items(s):
        if it.get("id") == iid and (where in (None, "", w)):
            return w, it
    raise ValueError("沒有這張手繪圖：%s" % iid)


def stamp(d):
    """網頁用：每張手繪圖加上檔案修改時間 v（換圖時網址跟著變，瀏覽器不會用到舊的快取）。"""
    for _, it in items(d):
        try:
            it["v"] = int(os.stat(file_of(it)).st_mtime_ns // 1000000)
        except (OSError, ValueError):
            it["v"] = 0
    return d


_watch = {}


def watch_mtime(board_file):
    """這個專案所有手繪檔的修改時間加總（專案檔變了才重讀清單）。給 /events 判斷要不要推新畫面。"""
    try:
        bm = os.stat(board_file).st_mtime_ns
    except OSError:
        return 0
    c = _watch.get(board_file)
    if not c or c[0] != bm:
        try:
            with open(board_file, encoding="utf-8") as f:
                s = json.load(f)
        except (OSError, ValueError):
            s = {}
        paths = []
        for _, it in items(s):
            try:
                paths.append(file_of(it))
            except ValueError:
                pass
        c = _watch[board_file] = (bm, paths)
    m = 0
    for p in c[1]:
        try:
            m += os.stat(p).st_mtime_ns
        except OSError:
            pass
    return m


def _write(fp, svg):
    """先寫暫存檔再換上；上一版留成 .prev（只留一份）。"""
    tmp = fp + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(svg)
    if os.path.exists(fp):
        os.replace(fp, fp + ".prev")
    os.replace(tmp, fp)


def create(s, title, svg, to="page"):
    """新手繪圖：存進 media/，放到頁面或畫布；回傳 (放哪裡, ID)。"""
    clean = sanitize(svg)
    os.makedirs(wr.MEDIA, exist_ok=True)
    tmp = os.path.join(wr.MEDIA, ".sketch-new.svg")
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(clean)
    t = (title or "手繪").strip()[:80] or "手繪"
    if to == "canvas":
        iid = wr.add_canvas_image(s, t, tmp, w=420)
        it = wr.find(s["ideas"], "id", iid)
    else:
        iid = wr.add_image(s, t, tmp)
        it = wr.find(s["images"], "id", iid)
    it["sketch"] = True
    os.replace(tmp, tmp + ".last")
    return ("canvas" if to == "canvas" else "page"), iid


def save(s, where, iid, svg, title=None):
    """改既有的手繪圖（同一個檔案；上一版留成 .prev）。"""
    w, it = find(s, where, iid)
    _write(file_of(it), sanitize(svg))
    if title is not None and str(title).strip():
        it["title"] = str(title).strip()[:80]
    return w, iid


def main(argv):
    bid = None
    if argv[:1] == ["-b"]:
        if len(argv) < 3 or argv[1] not in wr.reg()["boards"]:
            raise SystemExit("沒有這個專案：%s（wr boards 看清單）" % (argv[1] if len(argv) > 1 else ""))
        bid, argv = argv[1], argv[2:]
    if not argv or argv[0] in ("-h", "--help", "help"):
        print(__doc__.strip())
        return
    wr.use(bid)
    s = wr.load()
    cmd, a = argv[0], argv[1:]
    if cmd == "list":
        rows = items(s)
        if not rows:
            print("（這個專案還沒有手繪圖）")
        for w, it in rows:
            print("%s\t%s\t%s\t%s" % (it["id"], "畫布" if w == "canvas" else "頁面", it.get("title", ""), file_of(it)))
    elif cmd == "path":
        if not a:
            raise SystemExit("用法：sketch.py path ID")
        print(file_of(find(s, None, a[0])[1]))
    elif cmd == "new":
        to = "page"
        if "--to" in a:
            i = a.index("--to")
            to = a[i + 1] if i + 1 < len(a) else "page"
            a = a[:i] + a[i + 2:]
        if len(a) < 2:
            raise SystemExit('用法：sketch.py new "標題" 檔案.svg [--to canvas|page]')
        with open(a[1], encoding="utf-8") as f:
            w, iid = create(s, a[0], f.read(), to)
        wr.save(s)
        print("已加手繪圖 %s（%s）" % (iid, "畫布" if w == "canvas" else "頁面"))
    else:
        raise SystemExit("未知指令：%s\n%s" % (cmd, __doc__))


if __name__ == "__main__":
    main(sys.argv[1:])
