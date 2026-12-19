#!/usr/bin/env python3
"""戰情室 CLI：改目前專案的 boards/<代號>.json，網頁會即時更新。決策樹用 tree.py。

  wr title  "標題"                 wr focus "目前焦點"
  wr task   ID "內容" [狀態] [@R|@Claude] [due=MM-DD] [pri=1|2|3] [node=n13]
                                     （狀態：todo doing done blocked；負責人預設 Claude；順序不拘；
                                       due=／pri=／node= 不給值＝清除；只給這三種不會改內容和狀態）
                                     node=＝綁到決策樹節點（tree.py show 看節點 ID）；樹上點那一步，
                                     右側側欄會列出它帶出的任務；任務上有 🌳 小標跳回樹
  wr bind   ID n13                  只改任務綁的決策樹節點（wr bind ID "" 解除）
                                     常用：tree.py choose n13 之後開任務 → wr task p9 "做 X" todo node=n13
  wr sub    ID "步驟"               加子任務（一層；自動編號 s1、s2…）
  wr sub    ID s2 done|todo         子任務打勾／取消；全部打勾＝母任務自動完成，
                                     母任務已完成時取消一個（或加新的）＝改回進行中
  wr due    ID [MM-DD]              只改截止日（不給日期＝清除）
  wr pri    ID [1|2|3]              只改優先級：1 高、2 中、3 低（不給＝清除）
                                     截止日沒有年份：先當今年；比今天早超過 180 天就算明年（12 月設 01-05＝明年）
                                     未完成且逾期或 2 天內到期＝「快到期」，任務卡預設排最上面
  wr todo   "內容"                  （＝新增負責人是 R 的任務，自動編號 r1、r2…）
  wr todo   ID done                 （＝把那筆任務設成完成）
  wr log    "訊息"
  wr idea   ID "內容" [x y [寬]]     wr ideas   （便利貼依畫布位置列出，越上面越重要）
  wr cimg   "標題" 檔案路徑 [x y 寬]  （圖片放進畫布）
  wr cgraph [x y 寬]                 （流程圖放進畫布）
  wr size   元素ID 寬                （畫布元素改寬度）
  wr link   起點ID 終點ID ["標籤"]   畫布元素之間畫箭頭連線（同一對再下一次＝改標籤）
  wr q links                        列出畫布連線，一行一條（k1 i5 → c3 標籤）
  wr node   ID "標籤" [狀態]        wr edge A B ["標籤"]
  wr card   卡片 [w 寬] [h 高] [fold|open]   卡片：tasks pomo ideas log（img-圖片ID）
  wr decide "決策內容"               決策記進事件紀錄（標籤：決策）
  wr rename ID "新標題"              改標題：卡片 tasks pomo ideas log、圖片卡 img-g1、畫布元素 c1／i1
  wr logf   [decision task pomo other]  事件紀錄篩選，可多選；不給＝全部
  wr order  卡片1 卡片2 ...          （照順序排，沒列到的接在後面）
  wr filter [open] [doing blocked todo done] [R Claude]   任務卡篩選，可多選；不給＝全部
  wr sort   status recent:desc …     多層排序（依序優先；鍵 urgent pri status recent done default due，:asc/:desc）；不給＝還原預設
                                     urgent＝快到期浮上來、pri＝優先級、due＝截止日（全部日期）；預設 urgent → pri → status
  wr search "關鍵字"                 任務卡搜尋（wr search "" 清除）
  wr pomo   start [任務ID] [分鐘] | pause | reset | skip | task 任務ID | status   番茄鐘
  wr image  "標題" 檔案路徑          （複製到 media/，加一張可平移縮放的圖片卡）
  wr rm     task|todo|node|edge|decision|idea|link ID   （edge 的 ID 寫成 A>B；移除 idea 會一併移除它的連線）
  wr rm     sub 任務ID s2           移除子任務
  wr batch  < 指令檔                （每行一條上面的指令，一次寫入）
  wr new    "新標題"                （目前專案先存一份到 archive/，再清空重來）
  wr show                           （整包倒出來，很耗 token；平常用 wr q）
  wr embed  "標題" 檔案｜網址｜/widgets/chart.html?type=pie [page|canvas] [x y 寬 高]   HTML 卡片／畫布元素
  wr md     "標題" 檔案.md|- [page|canvas] [x y 寬 高]   Markdown 卡片／畫布元素（- ＝從 stdin 讀；內容存進專案，上限 200 KB）
  wr md     ID 檔案.md|-              換掉既有 Markdown 卡（頁面 g3）或畫布元素（c5）的內容
                                     網頁上：＋ → 📝 Markdown 卡；✏️ 編輯（完成／取消），☑ 待辦可直接點
  wr boards                         列出專案（* 是目前專案）
  wr board  new 代號 "標題"          開新專案（一包 JSON，在 boards/）
  wr use    代號                    切換目前專案（網頁點標題切換也會改這個）
  wr -b 代號 指令 …                 這一條指令寫進指定專案，不改目前專案
  wr q      [條件…]                 查任務，一行一筆（省 token；平常用這個，不要用 show）
                                     條件可混用：todo doing blocked done open all｜R Claude｜archived（查歸檔）｜其他字＝關鍵字
                                     不給狀態＝還沒完成的（open）；最多印 50 筆
                                     有子任務的印 [完成/全部]，綁決策樹的印 🌳節點ID
  wr q log  [decision task pomo other] [筆數]   查事件紀錄，一行一筆（預設最近 15 筆）
  wr brief  [all]                   專案摘要，約 10 行（焦點、下一步、卡住、進行中、今天完成、前三個想法、最近決策）
                                     all＝每個專案一行。新對話或切專案先跑這個，不要讀整包
  wr next   "下一步建議"             寫進「目前焦點」選單的下一步（wr next "" 清除＝自動挑）
  （完成超過 30 天的任務，存檔時自動移到 boards/<代號>.archive.json；網頁「已完成」底下可展開）
"""
SHORT = """戰情室 CLI 速查（完整說明：wr -h）
  讀（省 token）：wr brief [all]｜wr q [狀態 R Claude 關鍵字]｜wr q log [N]｜wr q links｜wr ideas
  任務：wr add "內容" [doing] [@R] [due=MM-DD] [pri=1]  （自動編號，印出 ID）
        wr done t1 t2…｜wr start t1｜wr block t1｜wr task ID "新內容"｜wr due ID MM-DD｜wr pri ID 1
        wr sub ID "步驟"｜wr sub ID s1 done｜wr bind ID n13
  紀錄：wr log "訊息"｜wr decide "決策"｜wr focus "焦點"
  畫布：wr idea ID "內容" [x y]｜wr link A B ["標籤"]｜wr md "標題" 檔案|- [page|canvas]
  清測試資料：wr clean ID…（任務、便利貼、卡片連同提到它們的紀錄一起移除）
  多條一次寫：wr batch <<EOF … EOF｜指定專案：wr -b 代號 …｜決策樹：python3 -B tree.py show
  收件匣：python3 -B inbox.py"""

import datetime
import json
import os
import re
import shlex
import shutil
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
BOARDS = os.path.join(HERE, "boards")
REG = os.path.join(BOARDS, "_boards.json")   # 專案清單、目前專案、共用設定（字級、外觀）、全站番茄鐘
OLD_STATE = os.path.join(HERE, "state.json")  # 第十一版以前的單一看板（搬家時只複製，不改原檔）
BOARD = None
STATE = None
BATCH = False   # wr batch 執行中（stdin 是指令檔，wr md - 不能用）


def _atomic_write(path, obj):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def reg():
    """讀專案登錄檔；第一次用時把舊的 state.json 搬成「升級個人戰情室」專案。"""
    if not os.path.exists(REG):
        os.makedirs(BOARDS, exist_ok=True)
        R = {"current": "warroom", "boards": ["warroom"], "ui": {"scale": 1.25, "theme": "auto"}, "pomo": {}}
        dst = os.path.join(BOARDS, "warroom.json")
        if os.path.exists(OLD_STATE) and not os.path.exists(dst):
            with open(OLD_STATE, encoding="utf-8") as f:
                old = json.load(f)
            ui = old.get("ui", {})
            for k in ("scale", "theme"):
                if k in ui:
                    R["ui"][k] = ui.pop(k)
            if "pomo" in old:
                R["pomo"] = dict(old.pop("pomo"), board="warroom")
            old["title"] = "升級個人戰情室"
            _atomic_write(dst, old)
        _atomic_write(REG, R)
    with open(REG, encoding="utf-8") as f:
        return json.load(f)


def save_reg(R):
    _atomic_write(REG, R)


def board_ok(bid):
    return bool(bid) and all(c.isalnum() or c in "-_" for c in bid) and len(bid) <= 40


def use(bid=None):
    """選定要讀寫的專案（不給＝目前專案）。"""
    global BOARD, STATE
    R = reg()
    if not bid or bid not in R["boards"]:
        bid = R["current"] if R["current"] in R["boards"] else R["boards"][0]
    BOARD, STATE = bid, os.path.join(BOARDS, bid + ".json")
    return bid


def boards():
    R, out = reg(), []
    for b in R["boards"]:
        try:
            with open(os.path.join(BOARDS, b + ".json"), encoding="utf-8") as f:
                t = json.load(f).get("title", b)
        except FileNotFoundError:
            t = b
        out.append({"id": b, "title": t})
    return out


def new_board(bid, title):
    if not board_ok(bid):
        raise SystemExit("專案代號只能用英數字、- 和 _")
    R = reg()
    if bid in R["boards"]:
        raise SystemExit("已經有這個專案：" + bid)
    path = os.path.join(BOARDS, bid + ".json")
    if os.path.exists(path):
        raise SystemExit("檔案已存在，不覆蓋：" + path)
    s = empty(title)
    s["log"].append({"t": now(), "msg": "開新專案：" + title})
    _atomic_write(path, s)
    R["boards"].append(bid)
    save_reg(R)
    return bid


def set_current(bid):
    R = reg()
    if bid in R["boards"]:
        R["current"] = bid
        save_reg(R)
STATUSES = ("todo", "doing", "done", "blocked")
SORT_KEYS = ("default", "recent", "done", "status", "urgent", "pri", "due")
OLD_DEF_O = [{"k": "status", "d": "asc", "on": True}, {"k": "recent", "d": "desc", "on": False},
             {"k": "done", "d": "desc", "on": False}, {"k": "default", "d": "asc", "on": False}]
DEF_O = [{"k": "urgent", "d": "asc", "on": True}, {"k": "pri", "d": "asc", "on": True}] + OLD_DEF_O + [
    {"k": "due", "d": "asc", "on": False}]


def norm_tv(v):
    """任務卡檢視：f＝狀態（逗號分隔，空＝全部）、w＝負責人、o＝多層排序、q＝搜尋。相容舊版單選值。"""
    v = v if isinstance(v, dict) else {}
    f = str(v.get("f", "doing,blocked,todo"))
    w = str(v.get("w", "R" if f == "R" else ""))
    f = {"open": "doing,blocked,todo", "all": "", "R": "doing,blocked,todo"}.get(f, f)
    f = ",".join(k for k in f.split(",") if k in STATUSES)
    w = ",".join(k for k in w.split(",") if k in ("R", "Claude"))
    o = v.get("o")
    if isinstance(o, str):
        o = [dict(x, on=x["k"] == o) for x in DEF_O]
    out, seen = [], set()
    for x in o if isinstance(o, list) else DEF_O:
        if isinstance(x, dict) and x.get("k") in SORT_KEYS and x["k"] not in seen:
            seen.add(x["k"])
            out.append({"k": x["k"], "d": "desc" if x.get("d") == "desc" else "asc", "on": bool(x.get("on"))})
    if out == OLD_DEF_O:   # 還是舊的預設排序：換成新預設（快到期、優先級排前面）
        out = [dict(x) for x in DEF_O]
    out += [dict(x, on=False) for x in DEF_O if x["k"] not in {y["k"] for y in out}]
    return {"f": f, "w": w, "o": out, "q": str(v.get("q", ""))[:60]}


CARDS = [("tasks", 1, 8), ("pomo", 1, 8), ("ideas", 3, 14), ("log", 1, 11)]
LOG_KINDS = ("decision", "task", "pomo", "other")


def log_kind(e):
    """事件類型：明確寫的 kind 優先，舊紀錄由文字推斷。"""
    k = e.get("kind")
    if k in LOG_KINDS:
        return k
    m = e.get("msg", "")
    if m.startswith("決策："):
        return "decision"
    if m.startswith("任務 ") or m.startswith("待辦"):
        return "task"
    if m.startswith("🍅") or m.startswith("番茄鐘"):
        return "pomo"
    return "other"


def migrate_decisions(s):
    """決策卡已併入事件紀錄（R 12-18）：舊的 decisions 搬成 kind=decision 的事件。"""
    D = s.pop("decisions", None)
    L = s.setdefault("log", [])
    for d in D or []:
        hit = next((e for e in L if e.get("msg") in ("決策：" + d["text"], d["text"]) and "kind" not in e), None)
        if hit is None:
            hit = {"t": d["t"], "msg": d["text"]}
            L.append(hit)
        hit.update(kind="decision", msg=d["text"], id=d.get("id") or next_id([e for e in L if e.get("id")], "d"))
    if D:
        L.sort(key=lambda e: e.get("t", ""))
MEDIA = os.path.join(HERE, "media")
IMG_EXT = (".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg")
HTML_EXT = (".html", ".htm")
POMO_DEF = {"mode": "focus", "focusMin": 25, "breakMin": 5, "running": False, "endsAt": None, "left": 1500, "task": ""}


def pomo(s=None, R=None):
    """番茄鐘全站只有一個（存在登錄檔）；完成紀錄記在開始時的專案。"""
    R = R or reg()
    p = R.setdefault("pomo", {})
    for k, v in POMO_DEF.items():
        p.setdefault(k, v)
    return p


def pomo_dur(p):
    return int((p["focusMin"] if p["mode"] == "focus" else p["breakMin"]) * 60)


def task_text(s, tid):
    t = find(s.get("tasks", []), "id", tid) if tid else None
    return t["text"] if t else ""


def pomo_act(s, act, arg=None):
    R = reg()
    p, t = pomo(R=R), time.time()
    was = p["running"]
    _pomo_act(s, p, t, act, arg)
    if act == "task" or (p["running"] and not was):   # 開始計時或指定任務：記在目前專案
        p["board"] = BOARD
    save_reg(R)


def _pomo_act(s, p, t, act, arg):
    if act == "toggle":
        act = "pause" if p["running"] else "start"
    if act == "start":
        if arg:
            p["task"] = arg
        if not p["running"]:
            p["endsAt"], p["running"] = t + p["left"], True
            log(s, "番茄鐘開始（%s）%s" % ("專注" if p["mode"] == "focus" else "休息",
                                       "：" + task_text(s, p["task"]) if p["task"] else ""))
    elif act == "pause":
        if p["running"]:
            p["left"], p["running"], p["endsAt"] = max(0, int(p["endsAt"] - t)), False, None
    elif act == "reset":
        p["running"], p["endsAt"], p["left"] = False, None, pomo_dur(p)
    elif act == "skip":
        p["mode"] = "break" if p["mode"] == "focus" else "focus"
        p["running"], p["endsAt"], p["left"] = False, None, pomo_dur(p)
    elif act == "task":
        p["task"] = arg or ""
    elif act == "minutes":
        p["focusMin"] = max(1, min(180, int(arg)))
        if not p["running"] and p["mode"] == "focus":
            p["left"] = pomo_dur(p)


def pomo_tick(s=None):
    """時間到就結算：專注完成記在開始時的專案，切換到下一段（不自動開始）。回傳是否有變。"""
    R = reg()
    p = pomo(R=R)
    if not (p["running"] and p["endsAt"] and time.time() >= p["endsAt"]):
        return False
    keep = BOARD
    use(p.get("board"))
    s = load()
    _pomo_settle(s, p)
    save(s)
    save_reg(R)
    use(keep)
    return True


def _pomo_settle(s, p):
    if p["mode"] == "focus":
        mins = int(p["focusMin"])
        s.setdefault("pomoLog", []).append({
            "date": datetime.date.today().isoformat(), "end": datetime.datetime.now().strftime("%H:%M"),
            "mins": mins, "task": p["task"], "text": task_text(s, p["task"])})
        s["pomoLog"] = s["pomoLog"][-500:]
        log(s, "🍅 完成一個番茄鐘（%d 分）%s" % (mins, "：" + task_text(s, p["task"]) if p["task"] else ""))
        p["mode"] = "break"
    else:
        log(s, "休息結束")
        p["mode"] = "focus"
    p["running"], p["endsAt"], p["left"] = False, None, pomo_dur(p)


def add_media(src_path, tag):
    """圖片複製進 media/（檔名加時間戳，不覆蓋），回傳網址。"""
    ext = os.path.splitext(src_path)[1].lower()
    if ext not in IMG_EXT + HTML_EXT:
        raise SystemExit("只接受圖片或 HTML：" + " ".join(IMG_EXT + HTML_EXT))
    os.makedirs(MEDIA, exist_ok=True)
    name = "%s-%s%s" % (datetime.datetime.now().strftime("%Y%m%d-%H%M%S"), tag, ext)
    if os.path.exists(os.path.join(MEDIA, name)):
        raise SystemExit("檔名已存在：" + name)
    shutil.copyfile(src_path, os.path.join(MEDIA, name))
    return "/media/" + name


def canvas_bottom(s):
    return max([d.get("y", 0) + (d.get("h") or 120) + 20 for d in s.get("ideas", [])] + [20])


def add_canvas_image(s, title, src_path, x=None, y=None, w=320):
    ideas = s.setdefault("ideas", [])
    iid = next_id(ideas, "c")
    ideas.append({"id": iid, "kind": "image", "title": title, "src": add_media(src_path, iid),
                  "x": 20 if x is None else int(x), "y": canvas_bottom(s) if y is None else int(y), "w": int(w)})
    log(s, "畫布加入圖片：" + title)
    return iid


def embed_src(src):
    """內嵌來源：http(s) 網址、/widgets/ 內建小工具照用；本機檔案複製進 media/。"""
    if src.startswith(("http://", "https://", "/widgets/", "/media/")):
        return src
    return add_media(src, "h")


def add_embed(s, title, src, to="page", x=None, y=None, w=420, h=280):
    """HTML 放到頁面（一張卡片）或畫布（一個元素）。"""
    url = embed_src(src)
    if to == "canvas":
        ideas = s.setdefault("ideas", [])
        iid = next_id(ideas, "c")
        ideas.append({"id": iid, "kind": "html", "title": title, "src": url,
                      "x": 20 if x is None else int(x), "y": canvas_bottom(s) if y is None else int(y),
                      "w": int(w), "h": int(h)})
        log(s, "畫布加入 HTML：" + title)
        return iid
    s.setdefault("images", [])
    iid = next_id(s["images"], "g")
    s["images"].append({"id": iid, "type": "html", "title": title, "src": url})
    layout(s).append({"id": "img-" + iid, "w": 2, "h": 10, "c": False})
    log(s, "新增 HTML 卡：" + title)
    return iid


MD_MAX = 200 * 1024   # Markdown 內容上限（UTF-8 位元組）


def md_text(text):
    """檢查 Markdown 內容：字串、不超過 200 KB；統一換行。"""
    if not isinstance(text, str):
        raise ValueError("Markdown 內容要是文字")
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    if len(text.encode("utf-8")) > MD_MAX:
        raise ValueError("Markdown 內容超過 200 KB")
    return text


def md_read(src):
    """wr md 的內容來源：檔案路徑，或 - ＝stdin。"""
    if src == "-":
        if BATCH:
            raise SystemExit("wr batch 裡不能用 -（stdin 已經是指令檔）；請給檔案路徑")
        return sys.stdin.read()
    with open(os.path.expanduser(src), encoding="utf-8") as f:
        return f.read()


def add_md(s, title, text, to="page", x=None, y=None, w=420, h=320):
    """Markdown 放到頁面（一張卡片，images 裡 type=md）或畫布（一個元素，kind=md）。內容存在專案 JSON。"""
    text = md_text(text)
    title = (str(title).strip() or "Markdown")[:80]
    if to == "canvas":
        ideas = s.setdefault("ideas", [])
        iid = next_id(ideas, "c")
        ideas.append({"id": iid, "kind": "md", "title": title, "md": text,
                      "x": 20 if x is None else int(x), "y": canvas_bottom(s) if y is None else int(y),
                      "w": max(60, min(4000, int(w))), "h": max(60, min(4000, int(h)))})
        log(s, "畫布加入 Markdown：" + title)
        return iid
    s.setdefault("images", [])
    iid = next_id(s["images"], "g")
    s["images"].append({"id": iid, "type": "md", "title": title, "md": text})
    layout(s).append({"id": "img-" + iid, "w": 2, "h": 10, "c": False})
    log(s, "新增 Markdown 卡：" + title)
    return iid


def find_md(s, key):
    """找 Markdown 卡（g3 或 img-g3）或畫布元素（c5）。"""
    k = key[4:] if key.startswith("img-") else key
    for g in s.get("images", []):
        if g["id"] == k and g.get("type") == "md":
            return g
    for d in s.get("ideas", []):
        if d["id"] == key and d.get("kind") == "md":
            return d
    return None


def set_md(s, key, text, quiet=False):
    """換掉 Markdown 內容（網頁存檔、勾選待辦用 quiet：不寫事件紀錄）。"""
    d = find_md(s, key)
    if d is None:
        raise ValueError("沒有這張 Markdown 卡：%s" % key)
    d["md"] = md_text(text)
    if not quiet:
        log(s, "更新 Markdown：" + d.get("title", key))
    return d


def add_image(s, title, src_path):
    s.setdefault("images", [])
    iid = next_id(s["images"], "g")
    s["images"].append({"id": iid, "title": title, "src": add_media(src_path, iid)})
    layout(s).append({"id": "img-" + iid, "w": 2, "h": 10, "c": False})
    log(s, "新增圖片卡：" + title)
    return iid


def is_brk(i):
    """空白排（頁面上的分隔，後面的卡從新的一排開始）：版面裡 id 為 br-xxx 的項目。"""
    return isinstance(i, str) and re.fullmatch(r"br-[a-z0-9]{1,16}", i) is not None


def layout(s):
    ui = s.setdefault("ui", {})
    okids = set(c[0] for c in CARDS) | set("img-" + g["id"] for g in s.get("images", []))
    L = [x for x in ui.get("layout", []) if x.get("id") in okids or is_brk(x.get("id"))]
    have = {x["id"] for x in L}
    L += [{"id": i, "w": w, "h": h, "c": False} for i, w, h in CARDS if i not in have]
    ui["layout"] = L
    return L


def now():
    return datetime.datetime.now().strftime("%m-%d %H:%M")


def empty(title="戰情室"):
    return {"title": title, "focus": "", "updated": now(), "tasks": [], "todos": [],
            "ideas": [], "nodes": [], "edges": [], "log": [], "ui": {}}


def load():
    if STATE is None:
        use()
    try:
        with open(STATE, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return empty()


ARCHIVE_DAYS = 30


def _stamp_date(t):
    """'MM-DD HH:MM' 沒有年份：先當今年，比現在還晚就算去年。"""
    try:
        today = datetime.date.today()
        d = datetime.date(today.year, int(t[:2]), int(t[3:5]))
        return d if d <= today else d.replace(year=today.year - 1)
    except (ValueError, TypeError):
        return None


DUE_SOON = 2          # 逾期或幾天內到期算「快到期」
PRI_ZH = {1: "高", 2: "中", 3: "低"}


def norm_due(v):
    """截止日寫成 'MM-DD'。接受 M-D、MM/DD、YYYY-MM-DD（年份丟掉）；空字串＝清除（回傳 ''）。"""
    v = str(v or "").strip().replace("/", "-")
    if not v:
        return ""
    m = re.fullmatch(r"(?:\d{4}-)?(\d{1,2})-(\d{1,2})", v)
    if not m:
        raise ValueError("截止日要寫成 MM-DD：%s" % v)
    mm, dd = int(m.group(1)), int(m.group(2))
    try:
        datetime.date(2024, mm, dd)   # 檢查日期存在（2024 是閏年，02-29 可以）
    except ValueError:
        raise ValueError("沒有這一天：%s" % v)
    return "%02d-%02d" % (mm, dd)


def norm_pri(v):
    """優先級 1 高、2 中、3 低；空、0、無＝清除（回傳 None）。"""
    v = str(v if v is not None else "").strip()
    if v in ("", "0", "無", "none"):
        return None
    v = {"高": "1", "中": "2", "低": "3"}.get(v, v)
    if v not in ("1", "2", "3"):
        raise ValueError("優先級只能是 1（高）2（中）3（低）：%s" % v)
    return int(v)


def due_date(md, today=None):
    """截止日 'MM-DD' 沒有年份：先當今年；比今天早超過 180 天就算明年（12 月設 01-05＝明年 1 月 5 日）。"""
    today = today or datetime.date.today()
    try:
        mm, dd = int(md[:2]), int(md[3:5])
    except (ValueError, TypeError):
        return None
    def mk(y):
        try:
            return datetime.date(y, mm, dd)
        except ValueError:   # 02-29 遇到平年
            return datetime.date(y, mm, 28) if mm == 2 else None
    d = mk(today.year)
    if d and (today - d).days > 180:
        d = mk(today.year + 1)
    return d


def due_left(t, today=None):
    """離截止日還有幾天（負數＝逾期）；沒有截止日回傳 None。"""
    today = today or datetime.date.today()
    d = due_date(t.get("due") or "", today)
    return (d - today).days if d else None


def due_soon(T, days=DUE_SOON):
    """未完成、逾期或 days 天內到期的任務，依日期排（逾期的在前）。"""
    L = [(due_left(t), t) for t in T if t.get("status") != "done" and t.get("due")]
    return [t for n, t in sorted((x for x in L if x[0] is not None and x[0] <= days), key=lambda x: x[0])]


def set_meta(t, key, val):
    """改任務的截止日（due）或優先級（pri）；空值＝清除。回傳一段給事件紀錄的文字。"""
    if key == "due":
        d = norm_due(val)
        t["due"] = d
        if not d:
            t.pop("due")
        return "截止 " + (d or "清除")
    p = norm_pri(val)
    t["pri"] = p
    if not p:
        t.pop("pri")
    return "優先 " + (PRI_ZH[p] if p else "清除")


def archive_path():
    if STATE is None:
        use()
    return STATE[:-5] + ".archive.json"


def load_archive():
    try:
        with open(archive_path(), encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return []


def archive_old(s, days=ARCHIVE_DAYS):
    """完成超過 days 天的任務移到歸檔檔（加在後面，不刪），回傳搬了幾筆。"""
    cut = datetime.date.today() - datetime.timedelta(days=days)
    old, keep = [], []
    for t in s.get("tasks", []):
        d = _stamp_date(t.get("doneAt") or t.get("t") or "") if t.get("status") == "done" else None
        (old if d and d < cut else keep).append(t)
    if old:
        arc = load_archive()
        have = {x.get("id") for x in arc}
        stamp = datetime.date.today().isoformat()
        arc += [dict(t, archivedOn=stamp) for t in old if t.get("id") not in have]
        _atomic_write(archive_path(), arc)
        s["tasks"] = keep
    s["archived"] = len(load_archive()) if (old or "archived" not in s) else s["archived"]
    return len(old)


def save(s):
    s["updated"] = now()
    archive_old(s)
    migrate_decisions(s)
    if STATE is None:
        use()
    # 只修剪一般事件（看板留最近 120 筆）；決策永遠保留。修剪掉的移到 <代號>.logarchive.json，不丟掉
    L, keep, drop, n = s["log"], [], [], 0
    for e in reversed(L):
        if log_kind(e) == "decision" or n < 120:
            keep.append(e)
            n += log_kind(e) != "decision"
        else:
            drop.append(e)
    if drop:
        p = STATE[:-5] + ".logarchive.json"
        try:
            with open(p, encoding="utf-8") as f:
                arc = json.load(f)
        except FileNotFoundError:
            arc = []
        _atomic_write(p, arc + drop[::-1])
    s["log"] = keep[::-1]
    s.pop("pomo", None)
    _atomic_write(STATE, s)


def find(lst, key, val):
    for x in lst:
        if x.get(key) == val:
            return x
    return None


def next_id(lst, prefix):
    n = 1
    ids = {x.get("id") for x in lst}
    while "%s%d" % (prefix, n) in ids:
        n += 1
    return "%s%d" % (prefix, n)


def rename(s, key, text):
    """改標題：固定卡片（tasks pomo ideas log）、圖片卡（img-g1 或 g1）、畫布元素（c1 圖片、i1 便利貼）。"""
    text = str(text).strip()[:80]
    if key == "__title":
        if text:
            s["title"] = text
        return bool(text)
    ids = [c[0] for c in CARDS]
    if key in ids:
        T = s.setdefault("ui", {}).setdefault("titles", {})
        if text:
            T[key] = text
        else:
            T.pop(key, None)
        return True
    k = key[4:] if key.startswith("img-") else key
    for g in s.get("images", []):
        if g["id"] == k and text:
            g["title"] = text
            return True
    for d in s.get("ideas", []):
        if d["id"] == key and text:
            d["text" if d.get("kind", "note") == "note" else "title"] = text
            return True
    return False


def ranked(s):
    """便利貼：越上面越重要；同一列（y 差 30 內）由左到右。"""
    return sorted([d for d in s.get("ideas", []) if d.get("kind", "note") == "note"], key=lambda d: (round(d.get("y", 0) / 30), d.get("x", 0)))


def log(s, msg, kind=None):
    e = {"t": now(), "msg": msg}
    if kind:
        e["kind"] = kind
    s["log"].append(e)
    return e


def set_node(s, t, val):
    """任務綁決策樹節點（node 'n13'；空＝解除）。節點要在樹上。回傳給事件紀錄的文字。"""
    v = str(val or "").strip()
    if not v:
        t.pop("node", None)
        return "解除決策樹綁定"
    nodes = (s.get("tree") or {}).get("nodes", [])
    if not any(n.get("id") == v for n in nodes):
        raise ValueError("決策樹上沒有這個節點：%s（tree.py show 看清單）" % v)
    t["node"] = v
    return "綁決策樹 " + v


def need_task(s, tid):
    t = find(s.get("tasks", []), "id", tid)
    if t is None:
        raise SystemExit("沒有這筆任務：%s（wr q 看清單）" % tid)
    return t


def sync_subs(s, t):
    """子任務全部打勾 → 母任務自動完成；母任務已完成但有沒勾的 → 改回進行中。"""
    S = t.get("subs") or []
    if not S:
        return
    alldone = all(x.get("done") for x in S)
    if alldone and t.get("status") != "done":
        t["status"], t["doneAt"] = "done", now()
        log(s, "任務 %s → done（子任務全部完成，自動標成完成）" % t["text"])
    elif not alldone and t.get("status") == "done":
        t["status"], t["started"] = "doing", now()
        t.pop("doneAt", None)
        log(s, "任務 %s → doing（有子任務還沒完成，改回進行中）" % t["text"])


def sub_act(s, tid, act, sid=None, text=None, done=None):
    """子任務（一層）：add 加、set 打勾／取消（done 不給＝切換）、rm 移除。回傳子任務 id。"""
    t = need_task(s, tid)
    S = t.setdefault("subs", [])
    if act == "add":
        text = str(text or "").strip()[:200]
        if not text:
            raise SystemExit("子任務內容不能空白")
        x = {"id": next_id(S, "s"), "text": text, "done": False}
        S.append(x)
        log(s, "任務 %s：＋子任務 %s" % (t["text"], text))
    else:
        x = find(S, "id", sid)
        if x is None:
            raise SystemExit("任務 %s 沒有子任務 %s" % (tid, sid))
        if act == "set":
            x["done"] = (not x.get("done")) if done is None else bool(done)
            log(s, "任務 %s：子任務「%s」%s" % (t["text"], x["text"], "完成" if x["done"] else "改回未完成"))
        elif act == "rm":
            S.remove(x)
            log(s, "任務 %s：移除子任務 %s" % (t["text"], x["text"]))
        else:
            raise SystemExit("子任務動作只能是 add set rm")
    if not S:
        t.pop("subs", None)
    t["t"] = now()
    sync_subs(s, t)
    return x["id"]


def apply(s, args):
    if not args:
        return
    cmd, a = args[0], args[1:]
    if cmd == "title":
        s["title"] = a[0]
    elif cmd == "rename":   # wr rename 卡片或元素ID "新標題"（空字串＝還原預設）
        rename(s, a[0], a[1] if len(a) > 1 else "")
    elif cmd == "next":   # 今天摘要的下一步建議
        s["next"] = args[1] if len(args) > 1 else ""
    elif cmd == "focus":
        s["focus"] = a[0] if a else ""
        log(s, "焦點：" + s["focus"])
    elif cmd in ("due", "pri"):   # wr due ID [MM-DD]、wr pri ID [1|2|3]：只改這一項
        if not a or find(s["tasks"], "id", a[0]) is None:
            raise SystemExit("沒有這筆任務：%s（wr q 看清單）" % (a[0] if a else ""))
        apply(s, ["task", a[0], "%s=%s" % (cmd, a[1] if len(a) > 1 else "")])
    elif cmd == "bind":   # wr bind 任務ID 節點ID（"" 解除）
        if not a:
            raise SystemExit("用法：wr bind 任務ID 節點ID（wr bind 任務ID \"\" 解除）")
        need_task(s, a[0])
        apply(s, ["task", a[0], "node=" + (a[1] if len(a) > 1 else "")])
    elif cmd == "sub":    # wr sub 任務ID "步驟" ／ wr sub 任務ID s2 done|todo
        if len(a) < 2:
            raise SystemExit('用法：wr sub 任務ID "步驟"｜wr sub 任務ID s2 done|todo')
        if len(a) >= 3 and a[2] in ("done", "todo"):
            sub_act(s, a[0], "set", a[1], done=a[2] == "done")
        else:
            sub_act(s, a[0], "add", text=a[1])
    elif cmd == "task":
        meta = [v for v in a[1:] if v.startswith(("due=", "pri=", "node="))]
        t = find(s["tasks"], "id", a[0])
        def setm(x, v):
            return set_node(s, x, v[5:]) if v.startswith("node=") else set_meta(x, v[:3], v[4:])
        try:
            notes = [setm(dict(t or {}), v) for v in meta]   # 先檢查格式，錯了就整條不寫
        except ValueError as e:
            raise SystemExit(str(e))
        if t is not None and meta and len(meta) == len(a) - 1:   # 只改截止日／優先級／節點：不動內容、狀態、更新時間
            notes = [setm(t, v) for v in meta]
            log(s, "任務 %s：%s" % (t["text"], "、".join(notes)))
            return
        if t is None:
            t = {"id": a[0], "text": a[0], "status": "todo", "created": now()}
            s["tasks"].append(t)
        for v in a[1:]:
            if v in meta:
                setm(t, v)
            elif v in STATUSES:
                if v != t["status"] or (v == "done" and "doneAt" not in t):
                    if v == "doing":
                        t["started"] = now()
                    if v == "done":
                        t["doneAt"] = now()
                    else:
                        t.pop("doneAt", None)
                t["status"] = v
            elif v in ("@R", "@Claude"):
                t["who"] = v[1:]
            else:
                t["text"] = v
        t.setdefault("who", "Claude")
        t["t"] = now()
        log(s, "任務 %s → %s" % (t["text"], t["status"]))
    elif cmd == "add":   # wr add "內容" [狀態] [@R] [due=] [pri=]：自動編號（含歸檔過的號碼，不會撞號）
        used = {x.get("id") for x in s["tasks"]} | {x.get("id") for x in load_archive()}
        n = max([int(i[1:]) for i in used if i and i[0] == "t" and i[1:].isdigit()] or [0]) + 1
        while "t%d" % n in used:
            n += 1
        tid = "t%d" % n
        apply(s, ["task", tid] + a)
        print(tid)
    elif cmd in ("done", "start", "block"):   # wr done t1 t2 …：只改狀態，不必重打內容
        st = {"done": "done", "start": "doing", "block": "blocked"}[cmd]
        miss = [x for x in a if find(s["tasks"], "id", x) is None]
        if miss:
            raise SystemExit("沒有這些任務：" + " ".join(miss))
        for x in a:
            apply(s, ["task", x, st])
    elif cmd == "clean":   # wr clean ID…：移除測試用的任務／便利貼／卡片，連同提到它們的事件紀錄
        ids = set(a)
        gone = [t for t in s["tasks"] if t.get("id") in ids]
        texts = {t.get("text", "") for t in gone if len(t.get("text", "")) >= 4}
        s["tasks"] = [t for t in s["tasks"] if t.get("id") not in ids]
        for k in ("ideas", "images"):
            gone += [x for x in s.get(k, []) if x.get("id") in ids]
            texts |= {x.get("text") or x.get("title") or "" for x in s.get(k, []) if x.get("id") in ids and len(x.get("text") or x.get("title") or "") >= 4}
            s[k] = [x for x in s.get(k, []) if x.get("id") not in ids]
        s["links"] = [l for l in s.get("links", []) if l.get("from") not in ids and l.get("to") not in ids]
        ui = s.setdefault("ui", {})
        ui["layout"] = [x for x in ui.get("layout", []) if x.get("id") not in {"img-" + i for i in ids}]
        def hit(e):
            m = (e.get("msg") or e.get("text") or "") + " " + str(e.get("id", ""))
            return any(i in m.split() or (" " + i + " ") in (" " + m + " ") for i in ids) or any(t and t in m for t in texts)
        n0 = len(s.get("log", []))
        s["log"] = [e for e in s.get("log", []) if log_kind(e) == "decision" or not hit(e)]
        print("已移除 %d 個項目、%d 行紀錄" % (len(gone), n0 - len(s["log"])))
    elif cmd == "todo":  # 待辦已併入任務：負責人 R
        if find(s["tasks"], "id", a[0]) is not None:
            apply(s, ["task", a[0], "done" if (a[1] if len(a) > 1 else "done") == "done" else "todo"])
        else:
            apply(s, ["task", next_id(s["tasks"], "r"), a[0], "todo", "@R"])
    elif cmd == "decide":
        e = log(s, a[0], "decision")
        e["id"] = next_id([x for x in s["log"] if x.get("id")], "d")
    elif cmd == "log":
        log(s, a[0])
    elif cmd == "idea":
        ideas = s.setdefault("ideas", [])
        d = find(ideas, "id", a[0])
        if d is None:
            k = len(ideas)
            d = {"id": a[0], "text": a[0], "x": 20 + (k % 3) * 200, "y": 20 + (k // 3) * 80}
            ideas.append(d)
            log(s, "新想法：" + (a[1] if len(a) > 1 else a[0]))
        if len(a) > 1:
            d["text"] = a[1]
        if len(a) > 3:
            d["x"], d["y"] = int(a[2]), int(a[3])
        if len(a) > 4:
            d["w"] = int(a[4])
    elif cmd == "cimg":
        add_canvas_image(s, a[0], a[1], *(a[2:5]))
    elif cmd == "cgraph":
        ideas = s.setdefault("ideas", [])
        g = find(ideas, "id", "graph")
        if g is None:
            g = {"id": "graph", "kind": "graph", "x": 640, "y": 20, "w": 360}
            ideas.append(g)
        if len(a) > 1:
            g["x"], g["y"] = int(a[0]), int(a[1])
        if len(a) > 2:
            g["w"] = int(a[2])
    elif cmd == "size":
        d = find(s.get("ideas", []), "id", a[0])
        if d is not None:
            d["w"] = max(60, min(4000, int(a[1])))
            if len(a) > 2:
                d["h"] = max(60, min(4000, int(a[2])))
    elif cmd == "embed":   # wr embed "標題" 檔案｜網址｜/widgets/… [page|canvas] [x y w h]
        add_embed(s, a[0], a[1], a[2] if len(a) > 2 else "page", *(a[3:7]))
    elif cmd == "md":   # wr md "標題" 檔案|- [page|canvas] [x y w h] ／ wr md ID 檔案|-
        if len(a) < 2:
            raise SystemExit("用法：wr md \"標題\" 檔案.md|- [page|canvas] [x y 寬 高]　或　wr md ID 檔案.md|-")
        try:
            if len(a) == 2 and find_md(s, a[0]) is not None:
                set_md(s, a[0], md_read(a[1]))
            else:
                to = a[2] if len(a) > 2 else "page"
                if to not in ("page", "canvas"):
                    raise SystemExit("位置只能是 page 或 canvas")
                print(add_md(s, a[0], md_read(a[1]), to, *(a[3:7])))
        except ValueError as e:
            raise SystemExit(str(e))
    elif cmd == "card":
        L = layout(s)
        x = find(L, "id", a[0])
        if x is None:
            raise SystemExit("沒有這張卡片：%s（可用：%s）" % (a[0], " ".join(c[0] for c in CARDS)))
        i = 1
        while i < len(a):
            if a[i] in ("w", "h"):
                x[a[i]] = max(1, int(a[i + 1]))
                i += 2
            else:
                x["c"] = a[i] == "fold"
                i += 1
    elif cmd == "order":
        L = layout(s)
        first = [find(L, "id", i) for i in a if find(L, "id", i)]
        s["ui"]["layout"] = first + [x for x in L if x not in first]
    elif cmd == "logf":   # 事件紀錄篩選：wr logf decision task ／ 不給＝全部
        s.setdefault("ui", {})["logView"] = ",".join(k for k in a if k in LOG_KINDS)
    elif cmd in ("filter", "sort", "search"):
        ui = s.setdefault("ui", {})
        tv = norm_tv(ui.get("taskView"))
        if cmd == "search":
            tv["q"] = a[0] if a else ""
        elif cmd == "filter":   # wr filter doing blocked R ／ open ／ all
            st, wh = [], []
            for k in a:
                if k == "open":
                    st += ["doing", "blocked", "todo"]
                elif k in STATUSES:
                    st.append(k)
                elif k in ("R", "Claude"):
                    wh.append(k)
            tv["f"], tv["w"] = ",".join(dict.fromkeys(st)), ",".join(dict.fromkeys(wh))
        else:                   # wr sort status recent:desc ／ default（還原）
            if not a:
                tv["o"] = [dict(x) for x in DEF_O]
            else:
                on = []
                for t in a:
                    k, _, d = t.partition(":")
                    if k in SORT_KEYS:
                        base = next(x for x in DEF_O if x["k"] == k)
                        on.append({"k": k, "d": d if d in ("asc", "desc") else base["d"], "on": True})
                ks = {x["k"] for x in on}
                tv["o"] = on + [dict(x, on=False) for x in DEF_O if x["k"] not in ks]
        ui["taskView"] = norm_tv(tv)
    elif cmd == "pomo":
        if a and a[0] == "start":
            if len(a) > 2:
                pomo_act(s, "minutes", a[2])
            pomo_act(s, "start", a[1] if len(a) > 1 else None)
        elif a and a[0] == "task":
            pomo_act(s, "task", a[1] if len(a) > 1 else "")
        elif a and a[0] in ("pause", "reset", "skip", "toggle"):
            pomo_act(s, a[0])
    elif cmd == "image":
        add_image(s, a[0], a[1])
    elif cmd == "node":
        n = find(s["nodes"], "id", a[0])
        if n is None:
            n = {"id": a[0], "label": a[0], "status": "todo"}
            s["nodes"].append(n)
        for v in a[1:]:
            if v in STATUSES:
                n["status"] = v
            else:
                n["label"] = v
    elif cmd == "edge":
        if not any(e["from"] == a[0] and e["to"] == a[1] for e in s["edges"]):
            s["edges"].append({"from": a[0], "to": a[1], "label": a[2] if len(a) > 2 else ""})
    elif cmd == "link":   # 畫布連線：wr link 起點 終點 ["標籤"]
        if len(a) < 2:
            raise SystemExit("用法：wr link 起點ID 終點ID [\"標籤\"]")
        f, t = a[0], a[1]
        ids = {d.get("id") for d in s.get("ideas", [])}
        for x in (f, t):
            if x not in ids:
                raise SystemExit("畫布上沒有這個元素：%s" % x)
        if f == t:
            raise SystemExit("不能連到自己")
        links = s.setdefault("links", [])
        k = next((l for l in links if l["from"] == f and l["to"] == t), None)
        if k is None:
            links.append({"id": next_id(links, "k"), "from": f, "to": t, "label": str(a[2])[:80] if len(a) > 2 else ""})
        elif len(a) > 2:   # 已經有這條：只改標籤
            k["label"] = str(a[2])[:80]
    elif cmd == "rm":
        kind, key = a[0], a[1]
        if kind == "sub":   # wr rm sub 任務ID s2
            if len(a) < 3:
                raise SystemExit("用法：wr rm sub 任務ID 子任務ID")
            sub_act(s, key, "rm", a[2])
            return
        if kind == "link":
            s["links"] = [l for l in s.get("links", []) if l.get("id") != key]
            return
        if kind == "edge":
            f, t = key.split(">")
            s["edges"] = [e for e in s["edges"] if not (e["from"] == f and e["to"] == t)]
        else:
            if kind == "decision":
                s["log"] = [x for x in s["log"] if not (x.get("kind") == "decision" and x.get("id") == key)]
                return
            lst = {"task": "tasks", "todo": "todos", "node": "nodes",
                   "idea": "ideas", "image": "images"}[kind]
            if kind == "image":
                ui = s.setdefault("ui", {})
                ui["layout"] = [x for x in ui.get("layout", []) if x.get("id") != "img-" + key]
            s[lst] = [x for x in s.get(lst, []) if x.get("id") != key]
            if kind == "node":
                s["edges"] = [e for e in s["edges"] if key not in (e["from"], e["to"])]
            if kind == "idea" and s.get("links"):   # 元素移除，它的連線也一起移除
                s["links"] = [l for l in s["links"] if key not in (l["from"], l["to"])]
    else:
        raise SystemExit("未知指令：%s\n%s" % (cmd, __doc__))


STS_ZH = {"todo": "未開始", "doing": "進行中", "blocked": "卡住", "done": "完成"}
LOG_ZH = {"decision": "決策", "task": "任務", "pomo": "番茄鐘", "other": "其他"}


def query(a):
    """一行一筆的查詢，給 Claude 用來省 token。"""
    s = load()
    if a[:1] == ["links"]:   # 畫布連線，一行一條
        L = s.get("links", [])
        for l in L:
            print(("%s %s → %s %s" % (l["id"], l["from"], l["to"], l.get("label", ""))).rstrip())
        print("（%d 條）" % len(L))
        return
    if a[:1] == ["log"]:
        kinds = [x for x in a[1:] if x in LOG_KINDS]
        n = next((int(x) for x in a[1:] if x.isdigit()), 15)
        rows = [e for e in s.get("log", []) if not kinds or log_kind(e) in kinds][-n:][::-1]   # 最新的在上面
        for e in rows:
            print("%s %s %s %s" % (e.get("t", ""), LOG_ZH.get(log_kind(e), ""), e.get("id", "") or "-", e.get("msg") or e.get("text", "")))
        print("（%d 筆）" % len(rows))
        return
    sts = {x for x in a if x in STS_ZH}
    who = {x for x in a if x in ("R", "Claude")}
    allst, arch = "all" in a, "archived" in a
    words = [x for x in a if x not in STS_ZH and x not in ("R", "Claude", "all", "open", "archived")]
    T = load_archive() if arch else s.get("tasks", [])
    def ok(t):
        if sts:
            if t.get("status") not in sts:
                return False
        elif not (allst or arch) and t.get("status") == "done":
            return False
        if who and t.get("who", "Claude") not in who:
            return False
        txt = (t.get("text", "") + " " + t.get("id", "")).lower()
        return all(w.lower() in txt for w in words)
    L = [t for t in T if ok(t)]
    for t in L[:50]:
        mt = (" !%d" % t["pri"] if t.get("pri") else "") + (" ⏰" + t["due"] if t.get("due") else "")
        if t.get("subs"):
            mt += " [%d/%d]" % (sum(1 for x in t["subs"] if x.get("done")), len(t["subs"]))
        if t.get("node"):
            mt += " 🌳" + t["node"]
        print("%s %s %s %s%s %s" % (t.get("id"), STS_ZH.get(t.get("status"), t.get("status")),
                                    t.get("who", "Claude"), t.get("doneAt") or t.get("t", ""), mt, t.get("text", "")))
    more = len(L) - 50
    print("（%d 筆%s；任務共 %d，歸檔 %d）" % (len(L), "，還有 %d 筆沒印" % more if more > 0 else "",
                                         len(s.get("tasks", [])), s.get("archived", 0)))


def _brief_one(s, short=False):
    T = s.get("tasks", [])
    c = {}
    for t in T:
        c[t.get("status", "todo")] = c.get(t.get("status", "todo"), 0) + 1
    soon = due_soon(T)
    sid = {t.get("id") for t in soon}
    blocked = [t for t in T if t.get("status") == "blocked" and t.get("id") not in sid]
    waitR = [t for t in T if t.get("who") == "R" and t.get("status") not in ("done", "blocked") and t.get("id") not in sid]
    nodes = (s.get("tree") or {}).get("nodes", [])
    forks = sorted({n.get("parent") for n in nodes if n.get("status") == "pending"} - {None})
    doing = [t for t in T if t.get("status") == "doing"]
    nxt = s.get("next") or next((t["text"] for t in doing), "") or next(
        (t["text"] for t in T if t.get("status") == "todo" and t.get("who") != "R"), "")
    nstuck = len(soon) + len(blocked) + len(waitR) + len(forks)
    if short:
        return "%s｜焦點：%s｜卡住 %d｜進行中 %d｜待辦 %d｜下一步：%s" % (
            s.get("title", ""), s.get("focus", "") or "-", nstuck, c.get("doing", 0), c.get("todo", 0), nxt or "-")
    today = datetime.date.today().strftime("%m-%d")
    done_today = [t for t in T if t.get("status") == "done" and (t.get("doneAt") or "").startswith(today)]
    out = ["專案：%s（%s）" % (s.get("title", ""), BOARD),
           "焦點：%s" % (s.get("focus") or "-"),
           "下一步：%s" % (nxt or "-"),
           "卡住／等 R：%d" % nstuck]
    out += ["  到期 %s %s %s" % (t["id"], t["due"], t.get("text", "")) for t in soon[:3]]
    out += ["  卡住 %s %s" % (t["id"], t.get("text", "")) for t in blocked[:3]]
    out += ["  等R %s %s" % (t["id"], t.get("text", "")) for t in waitR[:3]]
    out += ["  決策樹沒選 %s" % f for f in forks[:3]]
    out += ["進行中：" + ("；".join("%s %s" % (t["id"], t.get("text", "")[:40]) for t in doing[:4]) or "-")]
    out += ["任務：完成 %d／%d，今天完成 %d" % (c.get("done", 0), len(T), len(done_today))]
    ideas = ranked(s)[:3]
    if ideas:
        out += ["想法前三：" + "；".join("%s %s" % (d["id"], d.get("text", "")[:30]) for d in ideas)]
    dec = [e for e in s.get("log", []) if log_kind(e) == "decision"][-2:][::-1]
    out += ["最近決策：%s %s" % (e.get("t", ""), (e.get("msg") or e.get("text", ""))[:60]) for e in dec]
    return "\n".join(out)


def brief(a):
    """專案摘要：Claude 開新對話時讀這個，不讀整包 JSON（省 token）。"""
    if a[:1] == ["all"]:
        cur = BOARD
        for b in boards():
            use(b["id"])
            print(("* " if b["id"] == cur else "  ") + b["id"] + " " + _brief_one(load(), short=True))
        use(cur)
        return
    print(_brief_one(load()))


def main(argv):
    if not argv or argv[0] == "help":
        print(SHORT)
        return
    if argv[0] in ("-h", "--help"):
        print(__doc__)
        return
    if argv[0] == "-b":
        if len(argv) < 3 or argv[1] not in reg()["boards"]:
            raise SystemExit("沒有這個專案：%s（wr boards 看清單）" % (argv[1] if len(argv) > 1 else ""))
        use(argv[1])
        argv = argv[2:]
    else:
        use()
    if argv[0] == "boards":
        cur = reg()["current"]
        for b in boards():
            print("%s %-12s %s" % ("*" if b["id"] == cur else " ", b["id"], b["title"]))
        return
    if argv[0] == "board" and len(argv) >= 3 and argv[1] == "new":
        new_board(argv[2], argv[3] if len(argv) > 3 else argv[2])
        print("已開新專案：" + argv[2])
        return
    if argv[0] == "use":
        if len(argv) < 2 or argv[1] not in reg()["boards"]:
            raise SystemExit("沒有這個專案（wr boards 看清單）")
        set_current(argv[1])
        print("目前專案：" + argv[1])
        return
    if argv[0] == "q":
        return query(argv[1:])
    if argv[0] == "brief":
        return brief(argv[1:])
    if argv[0] == "show":
        print(json.dumps(load(), ensure_ascii=False, indent=1))
        return
    if argv[0] == "pomo" and (len(argv) == 1 or argv[1] == "status"):
        s = load()
        p, today = pomo(s), datetime.date.today().isoformat()
        left = int(p["endsAt"] - time.time()) if p["running"] else p["left"]
        done = [x for x in s.get("pomoLog", []) if x["date"] == today]
        print("%s %s %02d:%02d  任務：%s  今天完成 %d 個（%d 分）" % (
            "專注" if p["mode"] == "focus" else "休息", "進行中" if p["running"] else "暫停",
            max(0, left) // 60, max(0, left) % 60, task_text(s, p["task"]) or "（未指定）",
            len(done), sum(x["mins"] for x in done)))
        return
    if argv[0] == "ideas":
        for i, d in enumerate(ranked(load()), 1):
            print("%d. [%s] %s" % (i, d["id"], d["text"]))
        return
    if argv[0] == "new":
        s = load()
        arch = os.path.join(HERE, "archive")
        os.makedirs(arch, exist_ok=True)
        stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
        with open(os.path.join(arch, "state-%s.json" % stamp), "w", encoding="utf-8") as f:
            json.dump(s, f, ensure_ascii=False, indent=1)
        s = empty(argv[1] if len(argv) > 1 else "戰情室")
        log(s, "開新看板")
        save(s)
        return
    s = load()
    if argv[0] == "batch":
        global BATCH
        BATCH = True
        for line in sys.stdin:
            line = line.strip()
            if line and not line.startswith("#"):
                apply(s, shlex.split(line))
    else:
        apply(s, argv)
    save(s)


if __name__ == "__main__":
    main(sys.argv[1:])
