# 指令速查

完整說明：`python3 -B wr.py -h`；平常看 15 行速查：`python3 -B wr.py`。

## 讀（省 token）

```bash
wr brief            # 約 10 行：焦點、下一步、卡住、進行中、今天完成、前三個想法、最近決策
wr brief all        # 每個專案一行
wr q                # 未完成的任務，一行一筆
wr q doing R 首頁    # 條件可混用：狀態、負責人、關鍵字、archived
wr q log decision 10
wr q links ; wr ideas
python3 -B tree.py show
```

（以下 `wr` = `python3 -B wr.py`）

## 寫

```bash
wr add "內容" [doing] [@R] [due=MM-DD] [pri=1]   # 自動編號並印出 ID
wr start t3 ; wr done t3 t4 ; wr block t5
wr sub t3 "步驟" ; wr sub t3 s1 done ; wr bind t3 n13
wr focus "目前焦點" ; wr decide "決策" ; wr log "訊息"
wr idea i1 "便利貼" [x y] ; wr link i1 c3 "標籤"
wr md "標題" note.md page      # 或 - 從 stdin；canvas 放畫布
wr embed "圖表" /widgets/chart.html?type=pie canvas
wr clean t9 i4                 # 清測試資料（連同提到它們的紀錄）
wr -b 代號 …                    # 寫進別的專案
wr batch <<'EOF2'
focus "…"
todo "給使用者決定的事"
decide "…"
EOF2
```

## 決策樹

```bash
tree.py add "要不要做 X" --parent n1 --status pending
tree.py choose n4        # 選這條，同層其他待決定 → 沒選（保留）
tree.py park n4          # 擱置，替使用者加一筆待辦
tree.py import           # 把事件紀錄裡的決策補成節點
tree.py move n3 n5 --to n9   # 改掛：把節點（連同底下）移到 n9 底下；同一層太多時先加主題節點再分組
```

## 收件匣（使用者說「整理收件匣」時）

1. `python3 -B inbox.py` 列出待讀。
2. 逐條讀連結（要登入的：`inbox.py fail b3 "要登入"`，使用者可以按 📋 貼內文）。
3. `inbox.py sum b3 - "標題" tags=a,b` 從 stdin 寫簡短 Markdown 摘要（不要貼全文）。
4. 使用者在網頁按 ✓ 歸檔（寫成 `YYYY-MM-DD-slug.md` 進閱讀 wiki，重建 `index.md`）或 ✕ 丟掉。

## 一次對話的節奏

1. 開場：`wr brief`。
2. 使用者說要做什麼 → `wr add … doing` 或 `wr start`；換主題 → `wr focus`。
3. 使用者拍板 → `wr decide`（有分岔就 `tree.py add/choose`）。
4. 需要使用者決定 → `wr todo "…"`（會出現在「卡住／等你決定」）。
5. 做完 → `wr done`。測試用的資料 → `wr clean`。

## media.py（媒體庫 / media library）

```bash
python3 -B media.py list [關鍵字]      # 找檔案：名稱、標籤、描述、暱稱、來源都會比對
python3 -B media.py path m3            # 印出檔案路徑
python3 -B media.py add 檔案… --tags 圖,架構 --desc "暱稱：藍圖"   # 複製進媒體庫，來源資料夾自動記下
python3 -B media.py todo               # 等 AI 標記的檔案（看過內容後用 set 寫回）
python3 -B media.py set m3 --tags a,b --desc "…" --by AI
python3 -B media.py scan               # 把直接搬進 library/ 的檔案登記進來
```
資料：`boards/_library.json`（全部專案共用）；檔案：`library/`；刪掉的檔案在 `library/.trash/`。
