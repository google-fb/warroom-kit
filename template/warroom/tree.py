#!/usr/bin/env python3
"""戰情室決策樹 CLI：改專案 JSON 裡的 tree，網頁的決策樹小工具（widgets/tree.html）會即時更新。

  tree show                                  一行一個節點的文字樹（綁在節點上的任務列在後面：任務 p3,p5）
  tree add  "標籤" [--parent ID] [--status 狀態] [--note "備註"]
                                             加節點（不給 --parent＝掛在根；樹是空的＝這個就是根）
  tree set  ID status|label|note|order 值     改節點（order 給 - 表示清掉順序）
  tree choose ID                             選這條：狀態改「已選」、給下一個順序號碼，
                                             同一層還在「待決定」的兄弟改成「沒選（保留）」
  tree park ID                               擱置：ID 底下的子節點全改「待決定」，並替 R 加一筆待辦
  tree jump FROM TO                          記「從 FROM 先跳去做 TO」（虛線箭頭，不是樹枝）
  tree unjump FROM TO                        刪掉一條跳轉
  tree rm   ID                               刪節點（只能刪葉子；相關跳轉一起刪，綁它的任務解除綁定）
  tree move ID [ID …] --to 父節點ID           改掛：把節點（連同底下整串）移到另一個節點底下，用來分組
                                             （例：先 tree add "格式" --status chosen，再 tree move n3 n5 --to n17）
  tree import [--parent ID]                  把事件紀錄裡還沒進樹的決策加成節點（src＝決策 ID，不重複）
  tree -b 代號 指令 …                         寫進指定專案（不改目前專案）

狀態：root 根｜chosen 已選｜unchosen 沒選（保留）｜pending 待決定｜doing 進行中｜done 完成

── 資料格式（存在 boards/<專案>.json 的 "tree"）──────────────────────────
{"nodes": [{"id": "n1", "label": "要做什麼？", "parent": null, "status": "root",
            "order": null, "src": null, "note": "", "t": "12-18 23:10", "ask": null}, ...],
 "jumps": [{"from": "n3", "to": "n4", "t": "12-18 23:11"}]}
  id      n1、n2…（自動編號）
  parent  父節點 id；null＝根（理論上只有一個根，多個也畫得出來）
  order   實際做的順序（choose 時給 1、2、3…，整棵樹共用一個流水號）；畫成邊上的藍色圓圈數字
  src     由 import 帶進來的決策 ID（事件紀錄裡 kind=decision 的 id，例如 d5）。
          單一資料來源：決策文字和時間只存在事件紀錄；有 src 的節點 label 留空、t 為 null，
          顯示時（tree show 和 widgets/tree.html）一律用 src 去 state.log 查，改紀錄樹就跟著變。
          手動加的節點（例如還沒進紀錄的待決定分岔）才用自己的 label。
  t       建立時間（手動節點；import 的節點為 null）
  ask     這個分岔替 R 建的待辦任務 ID（例如 r4）；只建一次
  jumps   「先跳去做」：不算樹枝，只畫成虛線箭頭

── 規則 ───────────────────────────────────────────────────────────────
* add 的預設狀態：有父節點＝pending（還沒決定的選項），沒有父節點＝root。
  單純 add 不建 R 待辦（那是在搭選項）；要把分岔留給 R 決定就用 park。
* R 待辦：park、或 set ID status pending 讓某分岔出現「待決定」時，用 wr 的 todo 機制
  （wr.apply(s, ["todo", 文字])，負責人 R）加一筆「決定：<父節點標籤> 底下要選哪條」，
  任務 ID 記在父節點的 ask；同一個分岔只建一次。之後若該分岔已沒有待決定的子節點
  （例如 choose 了其中一條），就把那筆待辦標成完成；再被 park 時重新打開（不新增）。
* import：事件紀錄裡每一筆決策（wr.log_kind(e) == "decision" 且有 id）若還沒有節點的
  src 等於它，就加一個節點（只存 src，label 空白），狀態 chosen、沒有順序號碼，
  掛在 --parent（預設根）。
  樹是空的時候先建一個根「決策」。
* 任務綁節點：任務的 "node" 欄位（wr task ID … node=n13、wr bind ID n13）；樹上點節點，右側側欄列出
  綁在上面的任務和相關事件（決策紀錄＋提到這些任務的紀錄）。
* 本檔只改專案 JSON 的 tree（和上面那筆 R 待辦）；讀寫一律經 wr.load()/wr.save()。
"""
import sys

import wr

STATUSES = ("root", "chosen", "unchosen", "pending", "doing", "done")
LABEL = {"root": "根", "chosen": "已選", "unchosen": "沒選（保留）", "pending": "待決定",
         "doing": "進行中", "done": "完成"}


def get_tree(s):
    t = s.get("tree")
    if not isinstance(t, dict):
        t = {}
    t.setdefault("nodes", [])
    t.setdefault("jumps", [])
    s["tree"] = t
    return t


def node(t, nid):
    n = wr.find(t["nodes"], "id", nid)
    if n is None:
        raise SystemExit("沒有這個節點：%s（tree show 看清單）" % nid)
    return n


def root(t):
    return next((n for n in t["nodes"] if not n.get("parent")), None)


def children(t, nid):
    return [n for n in t["nodes"] if n.get("parent") == nid]


def next_order(t):
    return max([n.get("order") or 0 for n in t["nodes"]] + [0]) + 1


def new_node(t, label, parent=None, status=None, note="", src=None, when=None):
    if parent is not None:
        node(t, parent)
    if status is None:
        status = "pending" if parent else "root"
    if status not in STATUSES:
        raise SystemExit("狀態只能是：" + " ".join(STATUSES))
    n = {"id": wr.next_id(t["nodes"], "n"), "label": str(label)[:120], "parent": parent,
         "status": status, "order": None, "src": src, "note": note, "t": when or wr.now(), "ask": None}
    t["nodes"].append(n)
    return n


def ask_r(s, t, parent_id):
    """分岔出現待決定：替 R 建一筆待辦（只建一次；已完成的重新打開）。"""
    p = node(t, parent_id)
    tid = p.get("ask")
    task = wr.find(s.get("tasks", []), "id", tid) if tid else None
    if task is not None:
        if task.get("status") == "done":
            wr.apply(s, ["task", tid, "todo"])
        return tid
    if tid:          # 任務已被歸檔或刪掉：同一個分岔不再新增
        return tid
    text = "決定：%s 底下要選哪條" % text_of(s, p)
    tid = wr.next_id(s.setdefault("tasks", []), "r")
    wr.apply(s, ["task", tid, text, "todo", "@R"])
    p["ask"] = tid
    return tid


def settle_asks(s, t):
    """分岔已經沒有待決定的子節點 → 它的 R 待辦標成完成。"""
    for p in t["nodes"]:
        tid = p.get("ask")
        if not tid or any(c.get("status") == "pending" for c in children(t, p["id"])):
            continue
        task = wr.find(s.get("tasks", []), "id", tid)
        if task is not None and task.get("status") != "done":
            wr.apply(s, ["task", tid, "done"])


def text_of(s, n):
    """節點顯示文字：有 src 就查事件紀錄的決策（找不到時退回自己的 label）。"""
    if n.get("src"):
        e = next((e for e in s.get("log", []) if e.get("id") == n["src"] and wr.log_kind(e) == "decision"), None)
        if e is not None:
            return e.get("msg", "")
        return n.get("label") or "（找不到決策 %s）" % n["src"]
    return n.get("label", "")


def show(s, t):
    if not t["nodes"]:
        print("（還沒有決策樹）")
        return
    ids = {n["id"] for n in t["nodes"]}
    out, seen = [], set()
    linked = {}   # 綁在節點上的任務（wr task … node=n13 或 wr bind）
    for k in s.get("tasks", []):
        if k.get("node"):
            linked.setdefault(k["node"], []).append(k["id"])

    def walk(n, pre, last, top):
        if n["id"] in seen:
            return
        seen.add(n["id"])
        tag = LABEL.get(n.get("status"), n.get("status"))
        if n.get("order"):
            tag += " #%d" % n["order"]
        extra = ""
        if any(c.get("status") == "pending" for c in children(t, n["id"])):
            extra += "  ⏸擱置"
        if n.get("src"):
            extra += "  ←" + n["src"]
        if n.get("ask"):
            extra += "  待辦 " + n["ask"]
        if linked.get(n["id"]):
            extra += "  任務 " + ",".join(linked[n["id"]])
        if n.get("note"):
            extra += "  ｜" + n["note"]
        out.append("%s%s %s [%s]%s" % (pre + ("" if top else ("└─ " if last else "├─ ")),
                                       n["id"], text_of(s, n), tag, extra))
        kids = children(t, n["id"])
        for i, c in enumerate(kids):
            walk(c, pre + ("" if top else ("   " if last else "│  ")), i == len(kids) - 1, False)

    for r in [n for n in t["nodes"] if not n.get("parent") or n["parent"] not in ids]:
        walk(r, "", True, True)
    for n in t["nodes"]:          # 有環或怪資料時也印出來
        if n["id"] not in seen:
            walk(n, "", True, True)
    print("\n".join(out))
    for j in t["jumps"]:
        a, b = wr.find(t["nodes"], "id", j["from"]), wr.find(t["nodes"], "id", j["to"])
        print("跳轉：%s %s → %s %s" % (j["from"], text_of(s, a) if a else "?", j["to"], text_of(s, b) if b else "?"))


def opts(a, names):
    """拆出 --name 值；回傳 (位置參數, {name: 值})。"""
    pos, kv, i = [], {}, 0
    while i < len(a):
        if a[i].startswith("--") and a[i][2:] in names:
            if i + 1 >= len(a):
                raise SystemExit("%s 後面要給值" % a[i])
            kv[a[i][2:]] = a[i + 1]
            i += 2
        else:
            pos.append(a[i])
            i += 1
    return pos, kv


def need(a, k, usage):
    if len(a) < k:
        raise SystemExit("用法：" + usage)


def run(s, argv):
    t = get_tree(s)
    cmd, a = argv[0], argv[1:]
    if cmd == "add":
        a, kv = opts(a, ("parent", "status", "note"))
        need(a, 1, 'tree add "標籤" [--parent ID] [--status 狀態] [--note "備註"]')
        parent = kv.get("parent")
        if parent is None and t["nodes"]:
            r = root(t)
            parent = r["id"] if r else None
        n = new_node(t, a[0], parent, kv.get("status"), kv.get("note", ""))
        print("已加 %s %s [%s]" % (n["id"], n["label"], LABEL[n["status"]]))
    elif cmd == "set":
        need(a, 3, "tree set ID status|label|note|order 值")
        n, k, v = node(t, a[0]), a[1], a[2]
        if k == "status":
            if v not in STATUSES:
                raise SystemExit("狀態只能是：" + " ".join(STATUSES))
            n["status"] = v
            if v == "pending" and n.get("parent"):
                ask_r(s, t, n["parent"])
        elif k == "label":
            n["label"] = v[:120]
        elif k == "note":
            n["note"] = v
        elif k == "order":
            n["order"] = None if v in ("-", "") else int(v)
        else:
            raise SystemExit("只能改 status、label、note、order")
        print("已改 %s 的 %s" % (n["id"], k))
    elif cmd == "choose":
        need(a, 1, "tree choose ID")
        n = node(t, a[0])
        if not n.get("parent"):
            raise SystemExit("根節點不能選")
        if not n.get("order"):
            n["order"] = next_order(t)
        n["status"] = "chosen"
        for c in children(t, n["parent"]):
            if c is not n and c.get("status") == "pending":
                c["status"] = "unchosen"
        print("已選 %s %s（第 %d 個）" % (n["id"], text_of(s, n), n["order"]))
    elif cmd == "park":
        need(a, 1, "tree park ID")
        n = node(t, a[0])
        kids = children(t, n["id"])
        if not kids:
            raise SystemExit("%s 底下沒有分岔，先 tree add 選項 --parent %s" % (n["id"], n["id"]))
        for c in kids:
            c["status"] = "pending"
        tid = ask_r(s, t, n["id"])
        print("已擱置 %s %s（%d 條待決定；R 待辦 %s）" % (n["id"], text_of(s, n), len(kids), tid))
    elif cmd in ("jump", "unjump"):
        need(a, 2, "tree %s FROM TO" % cmd)
        node(t, a[0])
        node(t, a[1])
        has = [j for j in t["jumps"] if j["from"] == a[0] and j["to"] == a[1]]
        if cmd == "jump":
            if a[0] == a[1]:
                raise SystemExit("FROM 和 TO 不能一樣")
            if not has:
                t["jumps"].append({"from": a[0], "to": a[1], "t": wr.now()})
            print("已記跳轉 %s → %s" % (a[0], a[1]))
        else:
            t["jumps"] = [j for j in t["jumps"] if j not in has]
            print("已刪跳轉 %s → %s" % (a[0], a[1]))
    elif cmd == "rm":
        need(a, 1, "tree rm ID")
        n = node(t, a[0])
        if children(t, n["id"]):
            raise SystemExit("%s 底下還有節點，只能刪葉子" % n["id"])
        t["nodes"] = [x for x in t["nodes"] if x is not n]
        t["jumps"] = [j for j in t["jumps"] if n["id"] not in (j["from"], j["to"])]
        for k in s.get("tasks", []):   # 綁在這個節點的任務一併解除
            if k.get("node") == n["id"]:
                k.pop("node")
        print("已刪 %s %s" % (n["id"], text_of(s, n)))
    elif cmd == "move":
        a, kv = opts(a, ("to",))
        need(a, 1, "tree move ID [ID …] --to 父節點ID")
        if not kv.get("to"):
            raise SystemExit("要給 --to 父節點ID（用法：tree move ID [ID …] --to 父節點ID）")
        p = node(t, kv["to"])
        for nid in a:
            n = node(t, nid)
            if not n.get("parent"):
                raise SystemExit("根節點不能移")
            x = p
            while x is not None:   # 不能掛到自己或自己的子孫底下（會變成環）
                if x is n:
                    raise SystemExit("%s 不能掛到自己或自己底下的節點 %s" % (n["id"], p["id"]))
                x = wr.find(t["nodes"], "id", x["parent"]) if x.get("parent") else None
        for nid in a:
            node(t, nid)["parent"] = p["id"]
        print("已把 %s 改掛到 %s %s 底下" % (" ".join(a), p["id"], text_of(s, p)))
    elif cmd == "import":
        a, kv = opts(a, ("parent",))
        parent = kv.get("parent")
        if parent is None:
            r = root(t) or new_node(t, "決策")
            parent = r["id"]
        node(t, parent)
        have = {n.get("src") for n in t["nodes"] if n.get("src")}
        added = []
        for e in s.get("log", []):
            if wr.log_kind(e) == "decision" and e.get("id") and e["id"] not in have:
                n = new_node(t, "", parent, "chosen", src=e["id"])
                n["t"] = None
                have.add(e["id"])
                added.append(n["id"])
        print("匯入 %d 筆決策%s" % (len(added), "：" + " ".join(added) if added else "（都已在樹上）"))
    else:
        raise SystemExit("未知指令：%s\n%s" % (cmd, __doc__))
    settle_asks(s, t)


def main(argv):
    bid = None
    if argv[:1] == ["-b"]:
        if len(argv) < 3 or argv[1] not in wr.reg()["boards"]:
            raise SystemExit("沒有這個專案：%s（wr boards 看清單）" % (argv[1] if len(argv) > 1 else ""))
        bid, argv = argv[1], argv[2:]
    if not argv or argv[0] in ("-h", "--help", "help"):
        print(__doc__.split("── 資料格式")[0].rstrip())
        return
    wr.use(bid)
    s = wr.load()
    if argv[0] == "show":
        show(s, get_tree(s))
        return
    run(s, argv)
    wr.save(s)


if __name__ == "__main__":
    main(sys.argv[1:])
