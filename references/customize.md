# 客製化

- **使用者代號**：`R` 是人類使用者，`Claude` 是 AI。要換成別的代號，在 `wr.py`、`tree.py`、`js/tasks.js`、`js/render.js`、`js/cards.js` 搜尋 `"R"` 與 `@R` 一起取代（JSON 裡的 `who` 也要一致）。
- **埠號**：`server.py --port N`；嵌入用的埠自動是 N+1（`js/boards.js` 的 `EMB`）。
- **閱讀 wiki 位置**：環境變數 `WARROOM_WIKI`（預設 `~/Documents/reading-wiki`）。有裝 `sag` 會自動建索引，沒裝就只寫 Markdown。
- **介面語言**：介面字串直接寫在 `index.html` 與 `js/*.js`（繁體中文）。翻譯時整批改，不要混語言。
- **加新卡片**：
  1. `index.html` 加 `<section id="新id" class="card">` 外殼。
  2. 在 `js/render.js` 的 `render()` 畫內容。
  3. 需要寫入就在 `server.py` 的 `api()` 加一個 `op`，資料欄位加在專案 JSON。
  4. CLI 在 `wr.py` 的 `apply()` 加同名指令，並補進速查 `SHORT`。
- **加新小工具**：放在 `widgets/`，透過 postMessage 收 `{type:"warroom", state…}`；用 `wr embed "標題" /widgets/x.html canvas` 放上畫布。
