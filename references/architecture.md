# 架構

## 檔案地圖（`template/warroom/`）

| 檔案 | 作用 |
|---|---|
| `server.py` | HTTP 伺服器（標準函式庫）。主埠提供網頁、`/state`、`/events`（SSE）、`/api`；主埠＋1 只提供 `/widgets/`、`/media/`（嵌入用的另一個來源） |
| `wr.py` | 看板 CLI，也是資料層：`load`/`save`/`apply` 被 server 共用 |
| `tree.py` | 決策樹 CLI（資料存在專案 JSON 的 `tree`） |
| `inbox.py` | 📥 收件匣 CLI，也被 server 共用（全站一份 `boards/_inbox.json`） |
| `index.html` | 只有骨架與卡片外殼 |
| `css/app.css` | 基礎樣式（CSS 變數做淺色／深色、字級） |
| `css/notion.css` | Notion 風格覆寫：色票、標籤、頂列、按鈕（只改外觀） |
| `css/fx.css` | 輕量動態（全部包在 `prefers-reduced-motion: no-preference` 裡），必須在 notion.css 之後載入 |
| `js/*.js` | 前端模組，傳統 script 共用全域，順序：core → icons → layout → tasks → log → render → canvas → boards → cards → main，另有 minimap.js（畫布小地圖，canvas.js 之後）、md.js（安全的 Markdown 渲染）、inbox.js |
| `widgets/tree.html` | 決策樹小工具（iframe，跨來源，用 postMessage 溝通） |
| `widgets/chart.html` | 簡單圖表小工具（`?type=pie` 等） |
| `boards/` | 資料：`_boards.json`（專案清單、目前專案、共用字級／主題、全站番茄鐘）、`<代號>.json`（每專案一份）、`<代號>.archive.json`（舊任務）、`<代號>.logarchive.json`（舊紀錄） |
| `media/` | 上傳或 `wr image` 複製進來的圖片 |

## 資料流

```
AI ──wr.py / tree.py / inbox.py──▶ boards/*.json ◀──POST /api── 網頁（滑鼠操作）
                                       │
                         server 每 0.25 s 看 mtime
                                       │
                              SSE /events ──▶ 網頁重畫
```

- 寫檔一律「先寫 .tmp 再 `os.replace`」，不會寫一半。
- server 端的寫入包在 `LOCK` 裡；收件匣用 `fcntl` 檔案鎖（CLI 與 server 同時寫也安全）。
- 網頁網址帶 `?b=<代號>` 決定看哪個專案；`/api` 也照這個寫。

## 專案 JSON 主要欄位

| 欄位 | 內容 |
|---|---|
| `title` `focus` `updated` | 標題、目前焦點、最後更新 |
| `tasks` | `{id, text, status(todo/doing/done/blocked), who(R/Claude), t, created, doneAt, due('MM-DD'), pri(1/2/3), subs[{id,text,done}], node}` |
| `log` | `{t, msg, kind(decision/task/pomo/other), id(d# 只有決策)}`；非決策超過 120 筆移到 logarchive |
| `tree` | `{nodes[{id,label,parent,status(root/chosen/unchosen/pending/doing/done),order,src(d#),note}], jumps[]}` |
| `ideas` | 畫布元素：便利貼 `{id,text,x,y,w,z}`、`kind:"graph"/"img"/"embed"/"md"` |
| `links` | 畫布連線 `{id:k#, from, to, label}` |
| `images` | 頁面卡片：圖片、嵌入（`type:"embed"`）、Markdown（`type:"md"`, 欄位 `md`，上限 200 KB） |
| `nodes` `edges` | 架構圖（`wr node` / `wr edge`） |
| `pomoLog` | 完成的番茄 `{date,end,mins,task}` |
| `ui` | `layout[{id,w,h,c}]`（卡片順序、寬高、折疊）、篩選、排序、搜尋 |

## 伺服器路由

- `GET /`、`/css/*`、`/js/*`（不快取，改了重新整理就生效）
- `GET /state?b=`、`GET /archive?b=`、`GET /inbox`
- `GET /events?b=`：SSE；`event: state` 推看板，`event: inbox` 推收件匣
- `POST /api?b=`：`{op:...}`，常見 op：`move moveMany link delMany front add size embed md promote del task sub tasknode pomo imgdel rename imgtitle layout ui board inbox`
- `POST /api/upload`：貼上／拖進來的圖片
- 主埠＋1：只有 `/widgets/` `/media/`，嵌入的 HTML 再加 sandbox，碰不到看板

## 小工具協定（postMessage）

- 父 → 小工具：`{type:"warroom", theme, board, scale, state:{title,tasks,pomoLog,log,tree}}`
- 小工具 → 父：`warroom-tree-select`、`warroom-tree-link`、`warroom-tree-gotask`
- 父 → 小工具：`warroom-tree-focus {id?, src?, panel?}`
- 父端一定檢查 `e.origin === EMB`（主埠＋1 的來源）

## 效能（實測）

畫面重畫約 11 ms、載入 24 ms、DOM 約 800 個節點、看板 JSON 約 40 KB。瓶頸不在網頁，在 AI 讀太多：所以有 `wr brief` / `wr q`。
