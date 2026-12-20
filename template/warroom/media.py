#!/usr/bin/env python3
"""戰情室媒體庫（R 12-20）：檔案放進一個資料夾，加上標籤和描述（可以寫暱稱），
討論時說「那張藍色架構圖」，Claude 用這裡查到檔案路徑，不用每次把檔案拖進對話。

  python3 -B media.py list [關鍵字]          列出（ID、名稱、標籤、描述、路徑）；有關鍵字就只列符合的
  python3 -B media.py path ID                 印出檔案路徑
  python3 -B media.py add 檔案… [--tags a,b] [--desc "…"]   複製進媒體庫（來源資料夾自動記下）
  python3 -B media.py set ID [--tags a,b] [--desc "…"] [--name "…"] [--source "…"] [--by AI]
  python3 -B media.py todo                    列出等 AI 標記的檔案（看完用 set … --by AI 寫回）
  python3 -B media.py scan                    把直接搬進媒體庫資料夾的檔案登記進來（大檔案用這個，不必複製）
  python3 -B media.py dir                     印出媒體庫資料夾

資料：boards/_library.json（全站共用，不屬於任何專案）；檔案在 tools/warroom/library/。
刪檔不會真的刪：移到 library/.trash/。
"""
import datetime
import hashlib
import json
import os
import re
import shutil
import sys
import threading

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wr  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(HERE, "library")
TRASH = os.path.join(DIR, ".trash")
INDEX = os.path.join(wr.BOARDS, "_library.json")
LOCK = threading.RLock()
BIG = 200 * 1024 * 1024            # 超過就建議直接搬進資料夾
MAX_UPLOAD = 4 * 1024 * 1024 * 1024
IMG = (".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".heic")
TEXT = (".txt", ".md", ".csv", ".tsv", ".json", ".py", ".js", ".ts", ".html", ".htm", ".css", ".tex", ".bib",
        ".yaml", ".yml", ".xml", ".log", ".sh", ".r", ".sql", ".pdf")
THUMB = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp"}


def now():
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M")


def kind(name):
    ext = os.path.splitext(name)[1].lower()
    return "image" if ext in IMG else "text" if ext in TEXT else "other"


def can_ai(name):
    return kind(name) in ("image", "text")


def load():
    try:
        with open(INDEX, encoding="utf-8") as f:
            d = json.load(f)
        if isinstance(d, dict) and isinstance(d.get("items"), list):
            return d
    except (OSError, ValueError):
        pass
    return {"items": []}


def save(d):
    os.makedirs(os.path.dirname(INDEX), exist_ok=True)
    tmp = INDEX + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    os.replace(tmp, INDEX)


def mtime():
    try:
        return os.stat(INDEX).st_mtime_ns
    except OSError:
        return 0


def next_id(d):
    return "m%d" % (max([int(x["id"][1:]) for x in d["items"] if re.fullmatch(r"m\d+", str(x.get("id")))] + [0]) + 1)


def find(d, iid):
    for x in d["items"]:
        if x.get("id") == iid:
            return x
    raise ValueError("媒體庫沒有這個項目：%s" % iid)


def path_of(it):
    return os.path.join(DIR, it["file"])


def safe_name(name):
    """檔名只留最後一段，去掉控制字元與路徑符號；空的就叫 file。"""
    n = os.path.basename(str(name or "")).strip().replace("\x00", "")
    n = re.sub(r'[\\/:*?"<>|\r\n\t]', "_", n).lstrip(".")
    return n[:180] or "file"


def unique(name):
    os.makedirs(DIR, exist_ok=True)
    base, ext = os.path.splitext(safe_name(name))
    cand, i = base + ext, 2
    while os.path.exists(os.path.join(DIR, cand)):
        cand, i = "%s-%d%s" % (base, i, ext), i + 1
    return cand


def sha_file(fp):
    h = hashlib.sha256()
    with open(fp, "rb") as f:
        for b in iter(lambda: f.read(1024 * 1024), b""):
            h.update(b)
    return h.hexdigest()


def tags_of(v):
    if isinstance(v, str):
        v = re.split(r"[,，、\n]", v)
    out = []
    for t in v or []:
        t = str(t).strip().lstrip("#")[:30]
        if t and t not in out:
            out.append(t)
    return out[:20]


def to_trash(fp):
    """不真的刪：移到 library/.trash/（同名就加時間）。"""
    if not os.path.exists(fp):
        return
    os.makedirs(TRASH, exist_ok=True)
    dst = os.path.join(TRASH, os.path.basename(fp))
    if os.path.exists(dst):
        b, e = os.path.splitext(dst)
        dst = "%s-%s%s" % (b, datetime.datetime.now().strftime("%Y%m%d%H%M%S%f"), e)
    shutil.move(fp, dst)


def public(d):
    """給網頁：每項加上 missing（檔案不見了）、kind、ai_ok；另附資料夾路徑。"""
    items = []
    for x in d["items"]:
        y = dict(x)
        y["missing"] = not os.path.exists(path_of(x))
        y["kind"] = kind(x.get("file", ""))
        y["ai_ok"] = can_ai(x.get("file", ""))
        y["thumb"] = os.path.splitext(x.get("file", ""))[1].lower() in THUMB and not y["missing"]
        items.append(y)
    return {"items": items, "dir": DIR, "big": BIG}


def read_public():
    with LOCK:
        return json.dumps(public(load()), ensure_ascii=False)


def _new_item(d, file, name, size, sha, source):
    it = {"id": next_id(d), "name": name, "file": file, "size": size, "sha": sha, "tags": [], "desc": "",
          "source": source or "", "added": now(), "updated": None, "ai": None}
    d["items"].append(it)
    return it


def receive(rfile, length, name, source="", mode="new", target=None):
    """網頁上傳：邊收邊算 sha256，寫進暫存檔；同內容已經有了（mode=new）就先放著，回傳 dup 讓網頁問要跳過還是更新。"""
    if length > MAX_UPLOAD:
        raise ValueError("檔案超過 4 GB，請直接搬進媒體庫資料夾再按「掃描資料夾」")
    os.makedirs(DIR, exist_ok=True)
    tmp = os.path.join(DIR, ".incoming-%s-%d.part" % (datetime.datetime.now().strftime("%H%M%S%f"), threading.get_ident()))
    h, left = hashlib.sha256(), length
    with open(tmp, "wb") as f:
        while left > 0:
            b = rfile.read(min(1024 * 1024, left))
            if not b:
                break
            h.update(b)
            f.write(b)
            left -= len(b)
    if left:
        to_trash(tmp)
        raise ValueError("上傳中斷")
    sha, name = h.hexdigest(), safe_name(name)
    with LOCK:
        d = load()
        if mode == "update":
            it = find(d, target)
            return _replace(d, it, tmp, name, length, sha)
        dup = next((x for x in d["items"] if x.get("sha") == sha), None)
        if dup:
            return {"dup": dup["id"], "dupName": dup.get("name"), "pending": os.path.basename(tmp), "name": name}
        file = unique(name)
        os.replace(tmp, os.path.join(DIR, file))
        it = _new_item(d, file, name, length, sha, source)
        save(d)
        return {"ok": True, "id": it["id"]}


def _replace(d, it, tmp, name, size, sha):
    """重新匯入／當新版本：舊檔移到 .trash，新檔放進來，標籤和描述保留。"""
    old = path_of(it)
    file = unique(name) if safe_name(name) != it["file"] or not os.path.exists(old) else None
    if file is None:   # 同檔名：先把舊的移走再放新的
        to_trash(old)
        file = it["file"]
    else:
        to_trash(old)
    os.replace(tmp, os.path.join(DIR, file))
    it.update({"file": file, "name": name, "size": size, "sha": sha, "updated": now()})
    save(d)
    return {"ok": True, "id": it["id"], "updated": True}


def resolve(pending, choice, target, name=""):
    """重複的檔案：skip＝不要（暫存檔移到 .trash）；update＝當 target 的新版本。"""
    if not re.fullmatch(r"\.incoming-[0-9]+-[0-9]+\.part", str(pending)):
        raise ValueError("找不到暫存的上傳")
    tmp = os.path.join(DIR, pending)
    if not os.path.exists(tmp):
        raise ValueError("暫存的上傳已經不見了")
    with LOCK:
        d = load()
        if choice == "update":
            it = find(d, target)
            return _replace(d, it, tmp, safe_name(name) if name else (it.get("name") or it["file"]),
                            os.path.getsize(tmp), sha_file(tmp))
        to_trash(tmp)
        return {"ok": True, "skipped": True}


def api(o):
    """網頁的 JSON 動作。"""
    act = o.get("act")
    with LOCK:
        d = load()
        if act == "set":
            it = find(d, str(o.get("id")))
            if "tags" in o:
                it["tags"] = tags_of(o["tags"])
            if "desc" in o:
                it["desc"] = str(o["desc"])[:2000]
            if "source" in o:
                it["source"] = str(o["source"])[:500]
            if "name" in o and str(o["name"]).strip():
                it["name"] = str(o["name"]).strip()[:180]
            it["by"] = "R"
        elif act == "ai":   # 交給 AI 標記：只排圖片和文字檔，其他格式回報給網頁
            ids = o.get("ids") or [x["id"] for x in d["items"] if not x.get("tags") and not x.get("desc")]
            ok, no = [], []
            for iid in ids:
                it = find(d, str(iid))
                if os.path.exists(path_of(it)) and can_ai(it["file"]):
                    it["ai"] = "wait"
                    ok.append(it["id"])
                else:
                    no.append(it.get("name") or it["file"])
            save(d)
            return {"ok": True, "queued": ok, "unsupported": no}
        elif act == "unai":
            find(d, str(o.get("id")))["ai"] = None
        elif act == "del":
            it = find(d, str(o.get("id")))
            if o.get("file"):
                to_trash(path_of(it))
            d["items"] = [x for x in d["items"] if x is not it]
        elif act == "clean":   # 清掉檔案不見的紀錄
            n = len(d["items"])
            d["items"] = [x for x in d["items"] if os.path.exists(path_of(x))]
            save(d)
            return {"ok": True, "removed": n - len(d["items"])}
        elif act == "scan":
            r = scan(d)
            save(d)
            return dict(r, ok=True)
        elif act == "resolve":
            return resolve(o.get("pending"), o.get("choice"), o.get("id"), o.get("name", ""))
        else:
            raise ValueError("未知的媒體庫動作：%s" % act)
        save(d)
        return {"ok": True}


def scan(d):
    """資料夾裡有、紀錄裡沒有的檔案登記進來（來源留空）。"""
    os.makedirs(DIR, exist_ok=True)
    have = {x["file"] for x in d["items"]}
    added = []
    for n in sorted(os.listdir(DIR)):
        fp = os.path.join(DIR, n)
        if n.startswith(".") or n in have or not os.path.isfile(fp):
            continue
        it = _new_item(d, n, n, os.path.getsize(fp), sha_file(fp), "")
        added.append(it["id"])
    return {"added": added}


def open_file(iid):
    """在這台 Mac 上用預設程式打開（只給本機的網頁用）。"""
    import subprocess
    with LOCK:
        it = find(load(), iid)
    fp = path_of(it)
    if not os.path.exists(fp):
        raise ValueError("檔案不見了")
    if sys.platform == "darwin":
        subprocess.Popen(["open", fp], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    else:
        raise ValueError("只支援 macOS")


def thumb_path(iid):
    with LOCK:
        it = find(load(), iid)
    fp = path_of(it)
    ext = os.path.splitext(fp)[1].lower()
    if ext not in THUMB or not os.path.exists(fp):
        raise ValueError("沒有縮圖")
    return fp, THUMB[ext]


# ── CLI ─────────────────────────────────────────────────────────────
def _opts(a, keys):
    kv, rest, i = {}, [], 0
    while i < len(a):
        if a[i].startswith("--") and a[i][2:] in keys and i + 1 < len(a):
            kv[a[i][2:]] = a[i + 1]
            i += 2
        else:
            rest.append(a[i])
            i += 1
    return rest, kv


def _row(it):
    miss = "" if os.path.exists(path_of(it)) else "  ［檔案不見了］"
    ai = "  ［等 AI 標記］" if it.get("ai") == "wait" else ""
    return "%s\t%s\t#%s\t%s\t%s%s%s" % (it["id"], it.get("name", ""), " #".join(it.get("tags") or []) or "-",
                                       (it.get("desc") or "-").replace("\n", " ")[:80], path_of(it), miss, ai)


def main(argv):
    if not argv or argv[0] in ("-h", "--help", "help"):
        print(__doc__.strip())
        return
    cmd, a = argv[0], argv[1:]
    with LOCK:
        d = load()
        if cmd in ("list", "find"):
            q = " ".join(a).lower()
            rows = [x for x in d["items"] if not q or q in " ".join([x.get("name", ""), x.get("desc", ""), x.get("source", ""),
                                                                      " ".join(x.get("tags") or [])]).lower()]
            print("\n".join(_row(x) for x in rows) if rows else "（沒有符合的檔案）")
        elif cmd == "path":
            print(path_of(find(d, a[0])) if a else "用法：media.py path ID")
        elif cmd == "dir":
            print(DIR)
        elif cmd == "todo":
            rows = [x for x in d["items"] if x.get("ai") == "wait"]
            print("\n".join("%s\t%s\t%s\t%s" % (x["id"], kind(x["file"]), x.get("name", ""), path_of(x)) for x in rows)
                  if rows else "（沒有等 AI 標記的檔案）")
        elif cmd == "add":
            files, kv = _opts(a, ("tags", "desc"))
            if not files:
                raise SystemExit("用法：media.py add 檔案… [--tags a,b] [--desc …]")
            for src in files:
                src = os.path.abspath(os.path.expanduser(src))
                if not os.path.isfile(src):
                    print("略過（不是檔案）：%s" % src)
                    continue
                sha = sha_file(src)
                dup = next((x for x in d["items"] if x.get("sha") == sha), None)
                if dup:
                    print("已經在媒體庫：%s %s（略過）" % (dup["id"], dup.get("name")))
                    continue
                file = unique(os.path.basename(src))
                shutil.copy2(src, os.path.join(DIR, file))
                it = _new_item(d, file, os.path.basename(src), os.path.getsize(src), sha, os.path.dirname(src))
                it["tags"], it["desc"] = tags_of(kv.get("tags", "")), kv.get("desc", "")
                print("已加入 %s %s" % (it["id"], it["name"]))
            save(d)
        elif cmd == "set":
            rest, kv = _opts(a, ("tags", "desc", "name", "source", "by"))
            if not rest:
                raise SystemExit("用法：media.py set ID [--tags a,b] [--desc …] [--by AI]")
            it = find(d, rest[0])
            if "tags" in kv:
                it["tags"] = tags_of(kv["tags"])
            if "desc" in kv:
                it["desc"] = kv["desc"][:2000]
            if "name" in kv:
                it["name"] = kv["name"][:180]
            if "source" in kv:
                it["source"] = kv["source"][:500]
            it["by"] = kv.get("by", "AI")
            if it["by"] == "AI" and it.get("ai") == "wait":
                it["ai"] = "done"
            save(d)
            print("已更新 %s" % it["id"])
        elif cmd == "scan":
            r = scan(d)
            save(d)
            print("登記了 %d 個檔案%s" % (len(r["added"]), "：" + " ".join(r["added"]) if r["added"] else ""))
        else:
            raise SystemExit("未知指令：%s\n%s" % (cmd, __doc__))


if __name__ == "__main__":
    main(sys.argv[1:])
