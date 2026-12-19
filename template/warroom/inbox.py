#!/usr/bin/env python3
"""戰情室收件匣 CLI（全站共用 boards/_inbox.json；網頁 📥 即時更新）。歸檔寫進 ~/Documents/reading-wiki。

  inbox                     要處理的項目（一行一筆）＋各狀態數量
  inbox show b3             單筆內容（網址、貼上的內文、備註、讀不到的原因）
  inbox sum b3 檔案.md|- ["標題"] [tags=a,b] [project=thesis] [author=某人]
                            寫摘要（Markdown）→ 狀態 done（待 R 決定）
  inbox fail b3 "原因"      讀不到（要登入等）→ unread
  inbox add URL|文字 …      加入（同網址不重複）
  inbox archive b3          歸檔：寫 reading-wiki/YYYY-MM-DD-<slug>.md、重建 index.md、通知 sag 重新索引
  inbox drop b3             丟掉（保留紀錄，同網址不會再被默默加入）
  inbox revive b3           丟掉／讀不到的改回待讀
  inbox rm b3               刪除這筆紀錄
  inbox reindex             重建 reading-wiki/index.md 並通知 sag

狀態：new 待讀｜done 已整理｜unread 讀不到｜archived 已歸檔｜dropped 丟掉
只存 Claude 寫的摘要，不存全文（著作權）。
"""
import fcntl
import json
import os
import re
import subprocess
import sys
import shutil
import time
from contextlib import contextmanager
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

HERE = os.path.dirname(os.path.abspath(__file__))
INBOX = os.path.join(HERE, "boards", "_inbox.json")
WIKI = os.path.expanduser(os.environ.get("WARROOM_WIKI", "~/Documents/reading-wiki"))   # 可用環境變數改位置
LABEL = {"new": "待讀", "done": "待決定", "unread": "讀不到", "archived": "已歸檔", "dropped": "丟掉"}
TODO = ("done", "unread", "new")   # 需要處理的（徽章數字）
URL_RE = re.compile(r"https?://[^\s<>\"'，。、；：！？）」』】]+")
NOQUERY = ("x.com", "twitter.com", "mobile.twitter.com", "threads.net", "threads.com")   # 分享參數（?s=20、?xmt=…）整段去掉
TRACK = re.compile(r"^(utm_\w+|fbclid|gclid|igshid|mibextid|si|ref_src|ref_url|__cft__.*|__tn__)$")


@contextmanager
def _locked():
    os.makedirs(os.path.dirname(INBOX), exist_ok=True)
    with open(INBOX + ".lock", "w") as lk:
        fcntl.flock(lk, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(lk, fcntl.LOCK_UN)


def load():
    try:
        with open(INBOX, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {"items": []}


def save(d):
    tmp = INBOX + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    os.replace(tmp, INBOX)


def now():
    return time.strftime("%m-%d %H:%M")


def norm(u):
    """比對用：去掉 #片段、追蹤參數、結尾的 /，網域小寫。"""
    try:
        p = urlsplit(u.strip())
    except ValueError:
        return u.strip()
    host = p.netloc.lower()
    host = host[4:] if host.startswith("www.") else host
    q = "" if host in NOQUERY else urlencode([(k, v) for k, v in parse_qsl(p.query, keep_blank_values=True) if not TRACK.match(k)])
    return urlunsplit(("https", host.replace("twitter.com", "x.com"), p.path.rstrip("/"), q, ""))


def clean(u):
    """存檔用：去掉追蹤參數（utm_*、fbclid…），其餘照原樣。"""
    try:
        p = urlsplit(u.strip())
    except ValueError:
        return u.strip()
    q = [(k, v) for k, v in parse_qsl(p.query, keep_blank_values=True) if not TRACK.match(k)]
    if p.netloc.lower().replace("www.", "", 1) in NOQUERY:
        q = []
    return urlunsplit((p.scheme, p.netloc, p.path, urlencode(q) if q else "", p.fragment))


def find(d, iid):
    for it in d["items"]:
        if it["id"] == iid:
            return it
    raise ValueError("沒有這筆：" + iid)


def next_id(d):
    n = [int(it["id"][1:]) for it in d["items"] if re.fullmatch(r"b\d+", it["id"])]
    return "b%d" % (max(n, default=0) + 1)


def parse(text):
    """貼上的文字 → [(url, 備註)]；沒有網址的整段 → [(None, 全文)]。"""
    out = []
    for line in str(text).splitlines():
        urls = [u.rstrip(".,;:!?)]") for u in URL_RE.findall(line)]
        rest = URL_RE.sub(" ", line).strip(" \t-–—:：|·•")
        for u in urls:
            out.append((u, rest if len(urls) == 1 and rest else ""))
    if not out and str(text).strip():
        out.append((None, str(text).strip()[:20000]))
    return out


def add(text):
    """回傳 {"added": [id…], "dup": [{"url","id","status"}…]}"""
    with _locked():
        d = load()
        seen = {norm(it["url"]): it for it in d["items"] if it.get("url")}
        added, dup = [], []
        for url, extra in parse(text):
            if url and norm(url) in seen:
                it = seen[norm(url)]
                dup.append({"url": url, "id": it["id"], "status": it["status"]})
                continue
            it = {"id": next_id(d), "url": clean(url) if url else "", "status": "new", "added": now()}
            if url and extra:
                it["memo"] = extra[:500]
            if not url:
                it["text"] = extra
            d["items"].append(it)
            if url:
                seen[norm(url)] = it
            added.append(it["id"])
        if added:
            save(d)
        return {"added": added, "dup": dup}


def update(iid, **kw):
    """改一筆（sum／fail／text／drop／revive 共用）。"""
    with _locked():
        d = load()
        it = find(d, iid)
        st = kw.pop("status", None)
        if st == "done" and not (kw.get("summary") or "").strip():
            raise ValueError("摘要是空的")
        for k, v in kw.items():
            if v is None:
                continue
            it[k] = v
        if st:
            if it["status"] == "archived" and st != "archived":
                raise ValueError("%s 已歸檔（%s），不能再改狀態" % (iid, it.get("file", "")))
            it["status"] = st
            it["t"] = now()
        save(d)
        return it


def rm(iid):
    with _locked():
        d = load()
        find(d, iid)
        d["items"] = [it for it in d["items"] if it["id"] != iid]
        save(d)


# ---------- 歸檔到 reading-wiki ----------
def source_of(url):
    h = urlsplit(url).netloc.lower() if url else ""
    h = h[4:] if h.startswith("www.") else h
    if not h:
        return "其他"
    if h in ("x.com", "twitter.com", "mobile.twitter.com") or h.endswith(".x.com"):
        return "X"
    if h in ("facebook.com", "m.facebook.com", "fb.com", "fb.watch", "l.facebook.com"):
        return "FB"
    if h.startswith("threads."):
        return "Threads"
    return "文章"


def slug(title):
    s = "".join(c.lower() if c.isascii() else c for c in str(title))
    s = re.sub(r"\s+", "-", s.strip())
    s = "".join(c for c in s if (c.isalnum() or c in "-_") and c not in "\\/:*?\"<>|")
    s = re.sub(r"-{2,}", "-", s).strip("-_.")
    return s[:60].strip("-_") or "untitled"


def _q(v):
    return json.dumps(v, ensure_ascii=False)


def header(meta):
    keys = ("url", "title", "author", "source", "saved", "tags", "project")
    return "---\n" + "".join("%s: %s\n" % (k, _q(meta[k])) for k in keys if meta.get(k) not in (None, "", [])) + "---\n"


def read_header(fp):
    meta = {}
    with open(fp, encoding="utf-8") as f:
        if f.readline().strip() != "---":
            return meta
        for line in f:
            if line.strip() == "---":
                break
            k, _, v = line.partition(":")
            try:
                meta[k.strip()] = json.loads(v.strip())
            except ValueError:
                meta[k.strip()] = v.strip()
    return meta


README = """# 閱讀 wiki（reading-wiki）

R 收集的好文章、X、FB、Threads 貼文的**摘要**。流程：R 把連結貼進戰情室的 📥 收件匣 →
Claude 讀過寫摘要（`tools/warroom/inbox.py sum`）→ R 在網頁按「✓ 歸檔」→ 這裡多一個檔案。

- 檔名：`YYYY-MM-DD-<標題>.md`；開頭是資料區（url、title、author、source、saved、tags、project）。
- 只存 Claude 寫的摘要（最多夾幾句短引言），**不存原文全文**（著作權）；要看原文點 url。
- `index.md` 是總表（新的在上），每次歸檔自動重建；不要手改。
- 搜尋：`sag "<關鍵詞>" ~/Documents/reading-wiki --fast -m 5`。
- 刪掉一篇：把檔案移到 `.trash/`，再歸檔任何一篇或跑 `python3 -B tools/warroom/inbox.py reindex` 重建總表。
"""


def _cell(v):
    return str(v).replace("|", "\\|").replace("\n", " ")


def rebuild_index():
    rows = []
    for name in os.listdir(WIKI):
        if not name.endswith(".md") or name in ("index.md", "README.md") or name.startswith("."):
            continue
        m = read_header(os.path.join(WIKI, name))
        rows.append((m.get("saved", ""), name, m))
    rows.sort(key=lambda r: (r[0], r[1]), reverse=True)
    out = ["# 閱讀 wiki 總表", "", "共 %d 篇，新的在上。自動產生（inbox.py），不要手改。" % len(rows), "",
           "| 日期 | 標題 | 來源 | 標籤 | 檔案 |", "|---|---|---|---|---|"]
    for saved, name, m in rows:
        t = _cell(m.get("title") or name)
        title = "[%s](%s)" % (t, m["url"]) if m.get("url") else t
        tags = "、".join(m.get("tags") or []) if isinstance(m.get("tags"), list) else _cell(m.get("tags", ""))
        out.append("| %s | %s | %s | %s | [%s](%s) |" % (saved, title, _cell(m.get("source", "")), _cell(tags),
                                                      _cell(name), name.replace(" ", "%20")))
    tmp = os.path.join(WIKI, ".index.md.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")
    os.replace(tmp, os.path.join(WIKI, "index.md"))
    return len(rows)


def reindex_sag():
    """背景跑 sag add（很快、可重複；sag 本身也會監看資料夾，新檔約 30 秒內自動進索引）。"""
    if not shutil.which("sag"):   # 沒裝 sag 就只寫 Markdown，不建索引
        return
    try:
        with open(os.path.join(HERE, "sag-reindex.log"), "a") as log:
            subprocess.Popen(["sag", "add", WIKI, "--timeout", "300"], stdout=log, stderr=log,
                             stdin=subprocess.DEVNULL, start_new_session=True)
    except OSError:
        pass


def archive(iid):
    with _locked():
        d = load()
        it = find(d, iid)
        if it["status"] != "done" or not (it.get("summary") or "").strip():
            raise ValueError("%s 還沒有摘要（狀態：%s）" % (iid, LABEL.get(it["status"], it["status"])))
        os.makedirs(WIKI, exist_ok=True)
        rp = os.path.join(WIKI, "README.md")
        if not os.path.exists(rp):
            with open(rp, "w", encoding="utf-8") as f:
                f.write(README)
        day = time.strftime("%Y-%m-%d")
        title = it.get("title") or (urlsplit(it["url"]).netloc + urlsplit(it["url"]).path if it.get("url") else "未命名")
        base = "%s-%s" % (day, slug(title))
        meta = {"url": it.get("url"), "title": title, "author": it.get("author"), "source": source_of(it.get("url")),
                "saved": day, "tags": it.get("tags") or [], "project": it.get("project")}
        body = header(meta) + "\n" + it["summary"].strip() + "\n"
        for n in range(1, 1000):
            name = base + ("" if n == 1 else "-%d" % n) + ".md"
            try:
                with open(os.path.join(WIKI, name), "x", encoding="utf-8") as f:   # 不覆蓋
                    f.write(body)
                break
            except FileExistsError:
                continue
        it.update(status="archived", file=name, t=now())
        save(d)
    rebuild_index()
    reindex_sag()
    return it


def api(op):
    """網頁的 {op:"inbox", act, …}。"""
    act, iid = op.get("act"), str(op.get("id") or "")
    if act == "add":
        return add(str(op.get("text") or "")[:200000])
    if act == "archive":
        return {"file": archive(iid)["file"]}
    if act == "drop":
        update(iid, status="dropped")
    elif act == "revive":
        update(iid, status="new")
    elif act == "text":   # 讀不到 → R 貼上內文 → 回到待讀
        t = str(op.get("text") or "").strip()
        if not t:
            raise ValueError("內文是空的")
        update(iid, text=t[:200000], status="new")
    elif act == "rm":
        rm(iid)
    else:
        raise ValueError("bad inbox act")
    return {"ok": True}


# ---------- CLI ----------
def line(it):
    head = it.get("url") or ("（文字）" + (it.get("text") or "")[:40].replace("\n", " "))
    return "%s %s %s%s" % (it["id"], LABEL.get(it["status"], it["status"]), head,
                           " [%s]" % it["title"] if it.get("title") else "")


def main(a):
    if not a:
        d = load()
        todo = [it for st in TODO for it in d["items"] if it["status"] == st]
        for it in todo[:50]:
            print(line(it) + ("  ← " + it["note"] if it["status"] == "unread" and it.get("note") else ""))
        if len(todo) > 50:
            print("…還有 %d 筆" % (len(todo) - 50))
        c = {k: sum(it["status"] == k for it in d["items"]) for k in LABEL}
        print("｜".join("%s %d" % (LABEL[k], c[k]) for k in LABEL))
        return
    cmd, rest = a[0], a[1:]
    if cmd == "show":
        it = find(load(), rest[0])
        print(line(it) + "  加入 " + it.get("added", ""))
        for k in ("memo", "note", "tags", "project", "author", "file"):
            if it.get(k):
                print("%s: %s" % (k, it[k]))
        if it.get("text"):
            print("--- 內文 ---\n" + it["text"])
        if it.get("summary"):
            print("--- 摘要 ---\n" + it["summary"])
    elif cmd == "sum":
        src = rest[1]
        md = sys.stdin.read() if src == "-" else open(src, encoding="utf-8").read()
        kw = {"summary": md.strip(), "status": "done"}
        for x in rest[2:]:
            k, eq, v = x.partition("=")
            if eq and k == "tags":
                kw["tags"] = [t.strip() for t in re.split(r"[,，、]", v) if t.strip()]
            elif eq and k in ("project", "author"):
                kw[k] = v.strip()
            else:
                kw["title"] = x.strip()[:200]
        print(line(update(rest[0], **kw)))
    elif cmd == "fail":
        print(line(update(rest[0], status="unread", note=" ".join(rest[1:]) or "讀不到")))
    elif cmd == "add":
        r = add("\n".join(rest))
        print("加入 %s" % (" ".join(r["added"]) or "0 筆"))
        for x in r["dup"]:
            print("已有：%s %s %s" % (x["id"], LABEL.get(x["status"]), x["url"]))
    elif cmd == "archive":
        it = archive(rest[0])
        print("已歸檔 %s → %s" % (it["id"], os.path.join(WIKI, it["file"])))
    elif cmd in ("drop", "revive"):
        print(line(update(rest[0], status="dropped" if cmd == "drop" else "new")))
    elif cmd == "rm":
        rm(rest[0])
        print("已刪除 " + rest[0])
    elif cmd == "reindex":
        print("index.md：%d 篇" % rebuild_index())
        reindex_sag()
    else:
        print(__doc__)
        sys.exit(2)


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except (ValueError, IndexError, FileNotFoundError) as e:
        print("錯誤：%s" % (e or "參數不足（看 inbox -h）"), file=sys.stderr)
        sys.exit(1)
