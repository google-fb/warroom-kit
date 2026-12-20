# 戰情室 Warroom Kit

[中文](#中文) · [English](#english)

![戰情室畫面 / Warroom screenshot](docs/screenshot.jpg)

---

## 中文

**用語音跟 AI agent 對話，agent 下指令即時改畫面，人只負責做決定。**

長時間跟 AI 協作（尤其是語音）時，很容易忘記「現在在做什麼、卡在哪、決定了什麼」。戰情室是一個放在對話旁邊的本機網頁：

- 🗣 **語音優先**：你用說的，agent 一邊聽一邊用 CLI（`wr.py`）把任務、焦點、決策寫上去，網頁約 0.25 秒內即時更新。
- ⚡ **指令快速操作 UI**：一次指令就能新增任務、記決策、畫連線、貼 Markdown 卡，比 agent 在瀏覽器裡點來點去快又省 token（`wr brief` 一次只讀約 300 token）。
- 🧭 **人類負責決策**：需要你決定的事會浮到「卡住／等你決定」；決策樹記下每個分岔選了哪條、保留哪條。你只要用滑鼠看、拖、勾。

### 功能

- Notion 風格的乾淨介面：線條圖示、淡底標籤、輕量動態，淺色／深色
- 多專案看板：卡片可拖曳、改大小、折疊、全螢幕；拉寬時同一排的卡自動縮窄，維持並排
- 空白排：從 ＋ 新增選單加入；拖的時候整條浮起來，藍色瞄準線標出落點（卡片上半部＝插在上面、下半部＝插在底下，也能放最上面，像 Notion），後面的卡從新的一排開始（可刪除；勾「隱藏」就只留空白）
- 任務：狀態、負責人、截止日、優先級、子任務，快到期自動置頂
- 事件紀錄與決策編號，可搜尋；決策樹小工具（地層式，新的在上；同一層太多會自動換列，字不會縮到看不清）
- 畫布：便利貼、圖片、架構圖、嵌入 HTML、元素連線、框選
- 畫布上的 HTML 卡：按住滑鼠中鍵拖曳可移動畫布（滑鼠在網頁上也行），點一下才開始操作網頁，點卡片外面就恢復
- 媒體庫（收件匣 → 媒體庫分頁）：把檔案拖進來（可以整個資料夾），加標籤和描述（可以寫暱稱），討論時說暱稱，AI 用 `python3 -B media.py list 暱稱` 找到檔案路徑，不必每次把檔案拖進對話。會記加入時間和來源資料夾；內容重複會問要跳過還是當新版本；大檔案建議直接搬進 `library/` 再按「掃描」；按「AI 標記」後，AI 用 `media.py todo` / `media.py set ID --tags … --desc …` 補標籤（只支援圖片和文字檔）；刪檔會移到 `library/.trash/`
- 手繪（新增選單 → 手繪，頁面或畫布都可以）：像簽名板，有顏色、粗細、橡皮擦、復原；存成 SVG。卡片上的鉛筆可以接著畫；AI 直接改 SVG 檔（`python3 -B sketch.py path ID` 查路徑），畫面會自動更新
- 平板／手機：用 `--lan` 啟動後，同一個 Wi-Fi 的裝置輸入存取碼就能用，觸控筆、手指都能畫
- 點 Markdown 或收件匣裡的連結不會離開戰情室：本機網頁開在戰情室裡的視窗，外部網站用電腦的預設瀏覽器開新分頁（內建瀏覽器窗格不讓網頁自己開新分頁）
- 小地圖：點一下或拖藍框就移動畫布，可拖到任何角落、可收起
- 自由擺放（齒輪 → 版面）：卡片拖到哪一格就停在哪一格，空白會留著，被蓋到的卡往下讓；關掉回到自動排列
- 只用滑鼠也能操作：字級 ＋／－ 每次 5%，每個功能都有按鈕，不必記快捷鍵
- Markdown 卡（勾選框可直接點）、番茄鐘、今天摘要
- 📥 收件匣：貼一批連結 → agent 讀完寫摘要 → 你按歸檔，存成 Markdown 閱讀 wiki

### 快速開始

```bash
cp -R template/warroom ~/my-project/tools/warroom
cd ~/my-project/tools/warroom
python3 -B server.py --port 8490      # 打開 http://127.0.0.1:8490/
python3 -B server.py --port 8490 --lan   # 同一個 Wi-Fi 的平板也能連（要存取碼，齒輪選單最下面看得到）
python3 -B wr.py add "第一個任務" doing
python3 -B wr.py brief
```

只需要 Python 3.9+，不用安裝任何套件；只綁 127.0.0.1。

### 當成 AI skill 使用

把整個資料夾放進 `~/.claude/skills/warroom-kit/`（或你的 agent 的 skills 目錄）。agent 讀 `SKILL.md` 就知道怎麼架設、怎麼操作、踩過哪些坑。

架好之後，可以在專案裡再放一個簡短的「操作技能」，讓其他對話只要說「用戰情室討論 X」就會先讀狀態（`wr brief`）、寫進指定專案（`wr -b <專案> …`）。

---

## English

**Talk to your AI agent by voice. The agent drives the UI with commands. You make the decisions.**

In long AI sessions — especially voice calls — it is easy to lose track of what you are doing, what is blocked and what was decided. Warroom is a local web page that sits next to the conversation:

- 🗣 **Voice-first**: you talk; the agent writes tasks, focus and decisions through a CLI (`wr.py`), and the page updates live in about 0.25 s.
- ⚡ **Commands drive the UI**: one command adds a task, logs a decision, links two notes or posts a Markdown card — faster and far cheaper in tokens than an agent clicking around a browser (`wr brief` reads the board in ~300 tokens).
- 🧭 **Humans decide**: anything waiting on you floats into "Blocked / waiting for you"; a decision tree records which branch was chosen and which was kept for later. You only look, drag and tick with the mouse.

### Features

- Clean Notion-style UI: line icons, soft tags, light motion, light/dark themes
- Multi-project boards; cards can be dragged, resized, folded and shown fullscreen; widening a card narrows its row neighbours so they stay side by side
- Blank row: add it from the ＋ menu; while dragging it floats and a blue guide line shows where it lands — above a card (upper half), below it (lower half) or at the very top (Notion-style); the cards after it start on a new row (removable; tick "Hide" to leave just the gap)
- Tasks with status, owner, due date, priority and subtasks; tasks due soon float to the top
- Searchable event log with numbered decisions; decision-tree widget (newest on top; wide levels wrap into rows so text stays readable)
- Canvas: sticky notes, images, architecture graph, embedded HTML, links between items, box select
- HTML cards on the canvas: hold the middle button and drag to pan even over a web page; click once to interact with the page, click outside to stop
- Media library (inbox → Media tab): drop files or whole folders, add tags and a description (nicknames welcome). Say the nickname in chat and the AI finds the path with `python3 -B media.py list <nickname>`, so files never have to be dragged into the conversation. It records when each file was added and where it came from; identical content asks skip or new version; big files are best moved into `library/` and picked up with Scan; after "AI tag" the AI fills tags with `media.py todo` / `media.py set ID --tags … --desc …` (images and text only); deleting a file moves it to `library/.trash/`
- Sketch (add menu → Sketch, on the page or the canvas): a signature-pad style drawing board with colors, widths, eraser and undo, saved as SVG. The pencil on the card reopens it; an AI can edit the SVG file directly (`python3 -B sketch.py path ID`) and the board refreshes by itself
- Tablets and phones: start with `--lan` and devices on the same Wi-Fi can join with an access code; draw with a finger or stylus
- Links in Markdown and the inbox never navigate the board away: local pages open in an in-board viewer, external sites open in a new tab of the computer's default browser (embedded browser panes may refuse new tabs)
- Minimap: click it or drag its view box to move around; drag it to any corner or fold it away
- Free placement (gear → Layout): a card stays in the cell you drop it in, gaps are kept and covered cards move down; turn it off to go back to auto flow
- Mouse-only friendly: font size ＋/− in 5% steps, every feature has a button — no shortcuts to remember
- Markdown cards (clickable checkboxes), pomodoro timer, "today" summary
- 📥 Inbox: paste links → the agent reads and summarizes them → you archive them into a Markdown reading wiki

### Quick start

```bash
cp -R template/warroom ~/my-project/tools/warroom
cd ~/my-project/tools/warroom
python3 -B server.py --port 8490      # open http://127.0.0.1:8490/
python3 -B server.py --port 8490 --lan   # tablets on the same Wi-Fi can join (6-digit access code, shown at the bottom of the gear menu)
python3 -B wr.py add "First task" doing
python3 -B wr.py brief
```

Python 3.9+ only, no dependencies; binds to 127.0.0.1 only. The UI text is in Traditional Chinese.

### Use it as an AI skill

Put this folder in `~/.claude/skills/warroom-kit/` (or your agent's skills folder). `SKILL.md` tells the agent how to set it up, how to operate it and which pitfalls to avoid.

Once it runs, add a short project skill so any other session can say "use the war room for X": it reads the board first (`wr brief`) and always writes to a named board (`wr -b <board> …`).

---

目前版本 v0.3.1（顯示在齒輪選單最下面，改 `js/core.js` 的 `WR_VERSION`）· Current version v0.3.1 (`WR_VERSION` in `js/core.js`)

MIT License · 授權：MIT
