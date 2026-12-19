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
- 多專案看板：卡片可拖曳、改大小、折疊、全螢幕
- 任務：狀態、負責人、截止日、優先級、子任務，快到期自動置頂
- 事件紀錄與決策編號，可搜尋；決策樹小工具（地層式，新的在上）
- 畫布：便利貼、圖片、架構圖、嵌入 HTML、元素連線、框選、小地圖
- Markdown 卡（勾選框可直接點）、番茄鐘、今天摘要
- 📥 收件匣：貼一批連結 → agent 讀完寫摘要 → 你按歸檔，存成 Markdown 閱讀 wiki

### 快速開始

```bash
cp -R template/warroom ~/my-project/tools/warroom
cd ~/my-project/tools/warroom
python3 -B server.py --port 8490      # 打開 http://127.0.0.1:8490/
python3 -B wr.py add "第一個任務" doing
python3 -B wr.py brief
```

只需要 Python 3.9+，不用安裝任何套件；只綁 127.0.0.1。

### 當成 AI skill 使用

把整個資料夾放進 `~/.claude/skills/warroom-kit/`（或你的 agent 的 skills 目錄）。agent 讀 `SKILL.md` 就知道怎麼架設、怎麼操作、踩過哪些坑。

---

## English

**Talk to your AI agent by voice. The agent drives the UI with commands. You make the decisions.**

In long AI sessions — especially voice calls — it is easy to lose track of what you are doing, what is blocked and what was decided. Warroom is a local web page that sits next to the conversation:

- 🗣 **Voice-first**: you talk; the agent writes tasks, focus and decisions through a CLI (`wr.py`), and the page updates live in about 0.25 s.
- ⚡ **Commands drive the UI**: one command adds a task, logs a decision, links two notes or posts a Markdown card — faster and far cheaper in tokens than an agent clicking around a browser (`wr brief` reads the board in ~300 tokens).
- 🧭 **Humans decide**: anything waiting on you floats into "Blocked / waiting for you"; a decision tree records which branch was chosen and which was kept for later. You only look, drag and tick with the mouse.

### Features

- Clean Notion-style UI: line icons, soft tags, light motion, light/dark themes
- Multi-project boards; cards can be dragged, resized, folded and shown fullscreen
- Tasks with status, owner, due date, priority and subtasks; tasks due soon float to the top
- Searchable event log with numbered decisions; decision-tree widget (newest on top)
- Canvas: sticky notes, images, architecture graph, embedded HTML, links between items, box select, minimap
- Markdown cards (clickable checkboxes), pomodoro timer, "today" summary
- 📥 Inbox: paste links → the agent reads and summarizes them → you archive them into a Markdown reading wiki

### Quick start

```bash
cp -R template/warroom ~/my-project/tools/warroom
cd ~/my-project/tools/warroom
python3 -B server.py --port 8490      # open http://127.0.0.1:8490/
python3 -B wr.py add "First task" doing
python3 -B wr.py brief
```

Python 3.9+ only, no dependencies; binds to 127.0.0.1 only. The UI text is in Traditional Chinese.

### Use it as an AI skill

Put this folder in `~/.claude/skills/warroom-kit/` (or your agent's skills folder). `SKILL.md` tells the agent how to set it up, how to operate it and which pitfalls to avoid.

---

MIT License · 授權：MIT
