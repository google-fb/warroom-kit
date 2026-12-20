/* 媒體庫（一）：收件匣面板分成「連結」「媒體庫」兩個分頁；媒體庫的清單、搜尋、標籤、描述、各項動作。
   上傳彈窗在 medialib-upload.js；伺服器端在 media.py（資料 boards/_library.json，檔案 library/）。
   收件匣原本的程式（inbox.js）不動：這裡把它的輸入區和清單包進「連結」分頁。 */
let LIB={items:[],dir:"",big:200*1024*1024},mlQ="",mlTag="",mlDirty=false;
const mlLocal=["127.0.0.1","localhost","[::1]"].includes(location.hostname);

/* ---------- 分頁 ---------- */
const mlTabs=document.createElement("div");mlTabs.className="ibx-tabs";mlTabs.setAttribute("role","tablist");
mlTabs.innerHTML=`<button type="button" data-tab="url" role="tab">${icon("link")} 連結</button><button type="button" data-tab="media" role="tab">${icon("box")} 媒體庫 <span class="ml-n"></span></button>`;
const mlPaneUrl=document.createElement("div");mlPaneUrl.className="ibx-pane";mlPaneUrl.dataset.p="url";
const mlPane=document.createElement("div");mlPane.className="ibx-pane ml";mlPane.dataset.p="media";
ibx.querySelector(".ibx-h").after(mlTabs);mlTabs.after(mlPaneUrl,mlPane);
mlPaneUrl.append(ibx.querySelector(".ibx-add"),ibx.querySelector(".ibx-list"));
let mlTab=localStorage.getItem("wr.ibx.tab")==="media"?"media":"url";
function mlSetTab(t){mlTab=t;localStorage.setItem("wr.ibx.tab",t);
  mlTabs.querySelectorAll("button").forEach(b=>{const on=b.dataset.tab===t;b.classList.toggle("on",on);b.setAttribute("aria-selected",on)});
  mlPaneUrl.hidden=t!=="url";mlPane.hidden=t!=="media";ibx.classList.toggle("ml-on",t==="media");
  if(t==="media")mlRender();
  if(ibx.classList.contains("open")){const r=ibxBtn.getBoundingClientRect(),w=ibx.offsetWidth;   // 媒體庫比較寬：重新對齊，不要超出畫面
    ibx.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+"px"}}
mlTabs.addEventListener("click",e=>{const b=e.target.closest("[data-tab]");if(b)mlSetTab(b.dataset.tab)});
mlSetTab(mlTab);

/* ---------- 小工具 ---------- */
const mlSize=n=>n>=1<<30?(n/(1<<30)).toFixed(1)+" GB":n>=1<<20?(n/(1<<20)).toFixed(1)+" MB":n>=1024?Math.round(n/1024)+" KB":(n||0)+" B";
const mlKindIcon=k=>k==="image"?"image":k==="text"?"file":"box";
async function mlPost(o,path){
  const r=await fetch(path||"/api/library",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(o)});
  if(!r.ok){toast("媒體庫："+await r.text());return null}return r.json()}
/** 幾個選項的對話框（ask() 只有確定／取消）；回傳按的那個 key，取消回 null */
function mlChoose(msg,opts){
  return new Promise(res=>{
    dlg.innerHTML=`<div class="dbox" role="dialog" aria-modal="true"><p>${esc(msg)}</p><div class="dbtn ml-dbtn"><button class="dno">取消</button>${opts.map(([k,l,cls])=>`<button data-k="${esc(k)}" class="${cls||""}">${esc(l)}</button>`).join("")}</div></div>`;
    dlg.classList.add("open");
    const done=v=>{dlg.classList.remove("open");dlg.innerHTML="";removeEventListener("keydown",kd,true);res(v)};
    const kd=e=>{if(e.key==="Escape"){e.stopImmediatePropagation();e.preventDefault();done(null)}};
    addEventListener("keydown",kd,true);
    dlg.querySelector(".dno").onclick=()=>done(null);
    dlg.querySelectorAll("[data-k]").forEach(b=>b.onclick=()=>done(b.dataset.k));
    dlg.onpointerdown=e=>{if(e.target===dlg)done(null)};
  })}

/* ---------- 畫面 ---------- */
function mlTop(){
  const miss=LIB.items.filter(x=>x.missing).length,wait=LIB.items.filter(x=>x.ai==="wait").length;
  return `<div class="ml-bar"><label class="ml-q">${icon("search")}<input type="search" placeholder="找名稱、標籤、描述、暱稱…" value="${esc(mlQ)}"></label>`+
    `<button type="button" class="ml-upb" data-m="upload">${icon("plus")} 上傳</button>`+
    `<button type="button" class="ml-ib" data-m="ai-all" title="把還沒標記的圖片、文字檔交給 AI 補標籤和描述">${icon("pencil")}<span>AI 標記</span></button>`+
    `<button type="button" class="ml-ib" data-m="scan" title="大檔案直接搬進媒體庫資料夾後，按這裡登記進來">${icon("refresh")}<span>掃描</span></button>`+
    `<button type="button" class="vinfo ml-i" aria-label="說明" data-tip="${esc("檔案放進媒體庫，加上標籤和描述（可以寫暱稱），討論時直接說暱稱，Claude 就知道是哪個檔。\n大檔案（超過 "+mlSize(LIB.big)+"）建議直接搬到媒體庫資料夾，再按「掃描」。\n資料夾："+LIB.dir)}">${icon("info")}</button></div>`+
    (wait?`<div class="ml-note">${icon("pencil")} ${wait} 個檔案等 AI 標記：在對話裡跟 Claude 說「標記媒體庫」。</div>`:"")+
    (miss?`<div class="ml-note warn">${icon("alert")} ${miss} 個檔案不見了 <button type="button" data-m="clean">清掉這些紀錄</button></div>`:"")}
function mlTagsBar(items){
  const c={};items.forEach(x=>(x.tags||[]).forEach(t=>c[t]=(c[t]||0)+1));
  const ts=Object.keys(c).sort((a,b)=>c[b]-c[a]||a.localeCompare(b));
  return ts.length?`<div class="ml-tagbar">${ts.map(t=>`<button type="button" class="ml-tf${t===mlTag?" on":""}" data-tf="${esc(t)}">#${esc(t)} <small>${c[t]}</small></button>`).join("")}</div>`:""}
function mlRow(x){
  const th=x.thumb?`<img src="/libthumb/${encodeURIComponent(x.id)}?v=${encodeURIComponent(x.sha||"")}" alt="" loading="lazy">`:icon(mlKindIcon(x.kind));
  const meta=[x.added&&("加入 "+x.added),x.updated&&("更新 "+x.updated),x.source&&("來自 "+x.source),mlSize(x.size)].filter(Boolean).join(" · ");
  const badge=(x.missing?`<span class="ml-b warn">檔案不見了</span>`:"")+(x.ai==="wait"?`<span class="ml-b">等 AI 標記</span>`:"")+(x.by==="AI"?`<span class="ml-b ai">AI 標的</span>`:"");
  return `<div class="ml-it${x.missing?" missing":""}" data-mid="${esc(x.id)}">
    <div class="ml-th">${th}</div>
    <div class="ml-body">
      <div class="ml-name"><b title="${esc(x.file)}">${esc(x.name||x.file)}</b>${badge}</div>
      <div class="ml-meta">${esc(meta)}</div>
      <div class="ml-tags">${(x.tags||[]).map(t=>`<span class="ml-tag">#${esc(t)}<button type="button" data-m="untag" data-t="${esc(t)}" aria-label="拿掉 ${esc(t)}">${icon("x")}</button></span>`).join("")}<input class="ml-addtag" list="mlTagList" placeholder="+ 標籤" aria-label="加標籤"></div>
      <textarea class="ml-desc" rows="1" placeholder="描述／暱稱…" aria-label="描述">${esc(x.desc||"")}</textarea>
    </div>
    <div class="ml-acts">
      ${mlLocal&&!x.missing?`<button type="button" data-m="open" title="用預設程式打開">${icon("upright")}</button>`:""}
      <button type="button" data-m="reimport" title="重新匯入（換成新版本，標籤和描述保留）">${icon("undo")}</button>
      ${x.ai_ok&&!x.missing?`<button type="button" data-m="ai" title="${x.ai==="wait"?"取消 AI 標記":"交給 AI 標記"}" class="${x.ai==="wait"?"on":""}">${icon("pencil")}</button>`:""}
      <button type="button" data-m="del" title="刪除">${icon("trash")}</button>
    </div></div>`}
function mlRender(){
  const n=mlTabs.querySelector(".ml-n");n.textContent=LIB.items.length||"";
  if(!ibx.classList.contains("open")||mlTab!=="media")return;
  const a=document.activeElement;if(a&&mlPane.contains(a)&&a.matches("textarea,input:not([type=search])")){mlDirty=true;return}   // 正在打字：先不重畫
  mlDirty=false;
  const q=mlQ.trim().toLowerCase();
  const items=LIB.items.slice().reverse().filter(x=>(!mlTag||(x.tags||[]).includes(mlTag))&&
    (!q||[x.name,x.file,x.desc,x.source,(x.tags||[]).join(" ")].join(" ").toLowerCase().includes(q)));
  const all=[...new Set(LIB.items.flatMap(x=>x.tags||[]))];
  const keepQ=a&&a.matches(".ml-q input")?[a.selectionStart,a.selectionEnd]:null;
  mlPane.innerHTML=mlTop()+mlTagsBar(LIB.items)+`<datalist id="mlTagList">${all.map(t=>`<option value="${esc(t)}">`).join("")}</datalist>`+
    `<div class="ml-list">${items.length?items.map(mlRow).join(""):`<p class="ibx-empty">${LIB.items.length?"沒有符合的檔案。":"媒體庫是空的。按「上傳」把檔案拖進來，再加上標籤和描述。"}</p>`}</div>`;
  mlPane.querySelectorAll(".ml-desc").forEach(mlGrow);
  if(keepQ){const i=mlPane.querySelector(".ml-q input");i.focus();i.setSelectionRange(...keepQ)}
}
const mlGrow=t=>{t.style.height="auto";t.style.height=Math.min(160,t.scrollHeight+2)+"px"};
function mlSet(d){if(d&&Array.isArray(d.items))LIB=d;mlRender()}

/* ---------- 動作 ---------- */
const mlItem=id=>LIB.items.find(x=>x.id===id);
async function mlAddTag(inp){
  const id=inp.closest("[data-mid]").dataset.mid,x=mlItem(id),t=inp.value.replace(/^#/,"").trim();inp.value="";
  if(!x||!t||(x.tags||[]).includes(t))return;
  await mlPost({act:"set",id,tags:[...(x.tags||[]),t]})}
mlPane.addEventListener("input",e=>{
  if(e.target.matches(".ml-q input")){mlQ=e.target.value;mlRender()}
  else if(e.target.matches(".ml-desc"))mlGrow(e.target)});
mlPane.addEventListener("keydown",e=>{
  if(e.target.matches(".ml-addtag")&&(e.key==="Enter"||e.key===",")&&!e.isComposing){e.preventDefault();mlAddTag(e.target)}});
mlPane.addEventListener("change",e=>{if(e.target.matches(".ml-addtag")&&e.target.value.trim())mlAddTag(e.target)});
mlPane.addEventListener("focusout",async e=>{
  if(e.target.matches(".ml-desc")){const id=e.target.closest("[data-mid]").dataset.mid,x=mlItem(id);
    if(x&&e.target.value!==(x.desc||""))await mlPost({act:"set",id,desc:e.target.value})}
  setTimeout(()=>{if(mlDirty)mlRender()},0)});
mlPane.addEventListener("click",async e=>{
  const tf=e.target.closest("[data-tf]");if(tf){mlTag=mlTag===tf.dataset.tf?"":tf.dataset.tf;return mlRender()}
  const b=e.target.closest("button[data-m]");if(!b)return;
  const m=b.dataset.m,row=b.closest("[data-mid]"),id=row&&row.dataset.mid,x=id&&mlItem(id);
  if(m==="upload")return mlUpload({});
  if(m==="scan"){const j=await mlPost({act:"scan"});if(j)toast(j.added.length?`登記了 ${j.added.length} 個檔案`:"資料夾裡沒有新的檔案");return}
  if(m==="clean"){if(!await ask("清掉「檔案不見了」的紀錄？（只刪紀錄）",{ok:"清掉"}))return;const j=await mlPost({act:"clean"});if(j)toast(`清掉 ${j.removed} 筆紀錄`);return}
  if(m==="ai-all"){const j=await mlPost({act:"ai"});if(j)mlAiToast(j);return}
  if(!x)return;
  if(m==="untag")return mlPost({act:"set",id,tags:(x.tags||[]).filter(t=>t!==b.dataset.t)});
  if(m==="open"){if(await mlPost({id},"/api/library/open"))toast("已打開："+(x.name||x.file));return}
  if(m==="reimport")return mlUpload({mode:"update",id,name:x.name});
  if(m==="ai"){if(x.ai==="wait"){await mlPost({act:"unai",id});return}const j=await mlPost({act:"ai",ids:[id]});if(j)mlAiToast(j);return}
  if(m==="del"){
    const k=await mlChoose(`刪除「${x.name||x.file}」？`,[["rec","只刪紀錄"],["file","連檔案一起刪","danger"]]);if(!k)return;
    if(k==="file"&&!await ask("檔案會移到媒體庫資料夾裡的 .trash（要找回去那裡拿）。確定？",{ok:"刪除"}))return;
    if(await mlPost({act:"del",id,file:k==="file"}))toast(k==="file"?"已刪除（檔案在 .trash）":"已刪掉紀錄，檔案還在資料夾");return}
});
function mlAiToast(j){
  const msg=[j.queued.length&&`${j.queued.length} 個檔案等 AI 標記，在對話裡跟 Claude 說「標記媒體庫」`,
    j.unsupported.length&&`這些格式不支援自動標記：${j.unsupported.slice(0,4).join("、")}${j.unsupported.length>4?"…":""}`].filter(Boolean);
  toast(msg.join("；")||"沒有需要標記的檔案")}

/* ---------- 資料：先抓一次，之後跟著 SSE 的 event: library 更新 ---------- */
fetch("/library").then(r=>r.json()).then(mlSet).catch(()=>{});
addEventListener("load",()=>{if(typeof es!=="undefined")es.addEventListener("library",ev=>{try{mlSet(JSON.parse(ev.data))}catch(e){console.error(e)}})});
ibxBtn.addEventListener("click",()=>setTimeout(()=>{if(ibx.classList.contains("open"))mlSetTab(mlTab)},0));
