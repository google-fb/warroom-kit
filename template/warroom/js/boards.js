/* 戰情室：頁內對話框、專案切換、＋ 選單、內嵌 HTML、畫布元素全螢幕。
   載入順序見 index.html；各檔共用全域變數，順序不能亂。 */
/* ---------- 頁內對話框：內建瀏覽器不支援 confirm／prompt（會自動按取消），所以自己畫 ---------- */
const dlg=document.getElementById("dlg");
function ask(msg,o={}){
  return new Promise(res=>{
    const isIn=typeof o.input==="string";
    dlg.innerHTML=`<div class="dbox" role="dialog" aria-modal="true"><p>${esc(msg)}</p>${isIn?`<input class="din" value="${esc(o.input)}">`:""}<div class="dbtn"><button class="dno">取消</button><button class="dok">${esc(o.ok||"確定")}</button></div></div>`;
    dlg.classList.add("open");
    const inp=dlg.querySelector(".din"),done=v=>{dlg.classList.remove("open");dlg.innerHTML="";removeEventListener("keydown",kd,true);res(v)};
    const kd=e=>{if(e.key==="Escape"){e.stopImmediatePropagation();e.preventDefault();done(isIn?null:false)}
      else if(e.key==="Enter"&&!e.isComposing){e.stopImmediatePropagation();e.preventDefault();done(isIn?inp.value:true)}};
    addEventListener("keydown",kd,true);
    dlg.querySelector(".dno").onclick=()=>done(isIn?null:false);
    dlg.querySelector(".dok").onclick=()=>done(isIn?inp.value:true);
    dlg.onpointerdown=e=>{if(e.target===dlg)done(isIn?null:false)};
    setTimeout(()=>(inp||dlg.querySelector(".dok")).focus(),0);if(inp)inp.select();
  });
}
function toast(msg){const t=document.createElement("div");t.className="toast";t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),4000)}

/* ---------- 專案：點左上角標題切換或新增，雙擊標題改名 ---------- */
const bMenu=document.getElementById("bMenu"),titleEl=document.getElementById("title");
let bmT=0;
function openBoards(){
  const B=(cur&&cur.boards)||[];
  bMenu.innerHTML=`<h3>專案</h3>${B.map(b=>`<button class="bm ${b.id===BID?"on":""}" data-b="${esc(b.id)}">${b.id===BID?icon("check")+" ":""}${esc(b.title)}</button>`).join("")}<button class="bm new" data-new="1">${icon("plus")} 新專案</button><p class="mh">雙擊標題可以改專案名稱</p>`;
  const r=titleEl.getBoundingClientRect();bMenu.style.left=r.left+"px";bMenu.style.top=(r.bottom+6)+"px";bMenu.classList.add("open");
}
titleEl.addEventListener("click",e=>{e.stopPropagation();if(titleEl.querySelector("input"))return;clearTimeout(bmT);
  if(e.detail===1)bmT=setTimeout(()=>bMenu.classList.contains("open")?bMenu.classList.remove("open"):openBoards(),280)});
titleEl.addEventListener("dblclick",()=>{clearTimeout(bmT);bMenu.classList.remove("open")});
bMenu.addEventListener("click",async e=>{e.stopPropagation();const b=e.target.closest("button");if(!b)return;
  if(b.dataset.new){bMenu.classList.remove("open");const t=await ask("新專案名稱（例如：網站改版）：",{input:""});if(!t||!t.trim())return;
    const r=await post({op:"board",act:"new",title:t.trim()});if(!r.ok)return toast("開新專案失敗："+await r.text());
    const j=await r.json();location.href="?b="+encodeURIComponent(j.id);return}
  if(b.dataset.b===BID){bMenu.classList.remove("open");return}
  await post({op:"board",act:"use",id:b.dataset.b});location.href="?b="+encodeURIComponent(b.dataset.b);
});
document.addEventListener("click",()=>{bMenu.classList.remove("open");addMenu.classList.remove("open")});

/* ---------- ＋ 選單：圖片／HTML 檔案／HTML 網址 × 放到頁面／放到畫布 ---------- */
const addMenu=document.getElementById("addMenu");
let addKind="img",addTo="canvas";
function openAdd(btn,onlyCanvas){
  const rows=[["img",icon("image")+" 圖片","PNG、JPG、GIF、SVG"],["html",icon("web")+" HTML 檔案","報告、圖表頁"],["url",icon("link")+" HTML 網址","有些網站不允許被內嵌，會顯示空白"],["md",icon("file")+" Markdown 卡","筆記、清單、表格；待辦可直接勾"],["sketch",icon("pencil")+" 手繪","像簽名板，存成 SVG；人和 AI 都能接著改"]];
  const brk=onlyCanvas?"":`<div class="arow"><span title="插在卡片底下，後面的卡從新的一排開始；拖左邊把手可移到別張卡底下">${icon("down")} 空白排</span><label class="brk-hide" title="隱藏空白排的把手和 ×，畫面比較乾淨（空白排還在）"><input type="checkbox"${document.body.classList.contains("brk-hidden")?" checked":""}> 隱藏</label><button data-k="brk" data-to="page">放到頁面</button></div>`;
  addMenu.innerHTML=`<h3>新增</h3>`+rows.map(([k,l,h])=>`<div class="arow"><span title="${h}">${l}</span>${onlyCanvas?"":`<button data-k="${k}" data-to="page">放到頁面</button>`}<button data-k="${k}" data-to="canvas">放到畫布</button></div>`).join("")+brk;
  const r=btn.getBoundingClientRect();addMenu.classList.add("open");
  addMenu.style.top=(r.bottom+6)+"px";addMenu.style.left=Math.max(8,Math.min(innerWidth-addMenu.offsetWidth-8,r.right-addMenu.offsetWidth))+"px";
}
addMenu.addEventListener("change",e=>{if(e.target.closest(".brk-hide"))setBrkHide(e.target.checked)});
addMenu.addEventListener("click",async e=>{e.stopPropagation();const b=e.target.closest("button");if(!b)return;
  addMenu.classList.remove("open");addKind=b.dataset.k;addTo=b.dataset.to;
  if(addKind==="brk"){addBreak();return}
  if(addKind==="sketch"){sketchNew(addTo);return}   // 手繪（js/sketch.js）
  if(addKind==="md"){   // 先建一張空白卡，再打開編輯區（內容存在專案資料）
    const t=await ask("Markdown 卡標題：",{input:"筆記"});if(t===null)return;
    const r=await post({op:"md",act:"add",title:t.trim()||"筆記",md:"",to:addTo});if(!r.ok)return toast("加入失敗："+await r.text());
    const j=await r.json();mdOpenWhenReady(j.to+":"+j.id);return}
  if(addKind==="url"){
    const u=await ask("HTML 網址（http:// 或 https:// 開頭）：",{input:"https://"});if(!u||!/^https?:\/\/./.test(u.trim()))return;
    const t=await ask("標題：",{input:u.trim().replace(/^https?:\/\//,"").slice(0,40)});if(t===null)return;
    const r=await post({op:"embed",url:u.trim(),title:t,to:addTo});if(!r.ok)toast("加入失敗："+await r.text());return}
  imgFile.accept=addKind==="html"?".html,.htm,text/html":"image/*,.svg";imgFile.click();
});

/* ---------- 內嵌 HTML：沙盒隔離（不能碰戰情室）；本機的報告／圖表會收到這個專案的資料 ---------- */
/* 本機的內嵌頁改由「連接埠＋1」提供：來源不同，碰不到戰情室；這樣也不會被瀏覽器擋 */
const SANDBOX="allow-scripts allow-same-origin allow-popups allow-forms";
const EMB=location.protocol+"//"+location.hostname+":"+((+location.port||80)+1);
const isLocal=src=>/^\/(media|widgets)\//.test(src||"");
const embSrc=src=>isLocal(src)?EMB+src:src;
function feed(fr){
  if(!cur||!fr.contentWindow||!isLocal(fr.dataset.src))return;
  const th=document.documentElement.dataset.theme||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");
  try{fr.contentWindow.postMessage({type:"warroom",theme:th,board:cur.board,scale:scale||1,state:{title:cur.title,tasks:cur.tasks||[],pomoLog:cur.pomoLog||[],log:cur.log||[],tree:cur.tree||null}},EMB)}catch(e){}
}
function feedAll(){document.querySelectorAll("iframe.emb").forEach(feed)}
function frameHTML(src,title){return `<iframe class="emb" sandbox="${SANDBOX}" data-src="${esc(src)}" src="${esc(embSrc(src))}" title="${esc(title)}" referrerpolicy="no-referrer"></iframe>`}
document.addEventListener("load",e=>{if(e.target.matches&&e.target.matches("iframe.emb"))feed(e.target)},true);
function reloadFrame(fr){if(fr){const s=fr.getAttribute("src");fr.setAttribute("src","about:blank");setTimeout(()=>fr.setAttribute("src",s),30)}}
/* 拖曳中讓 iframe 不吃滑鼠，否則拖到內嵌頁上會卡住 */
document.addEventListener("pointerdown",()=>document.body.classList.add("ptr"),true);
addEventListener("pointerup",()=>document.body.classList.remove("ptr"));

/* ---------- 畫布元素全螢幕（不必先把畫布全螢幕）：Esc 先關這一層 ---------- */
const ov=document.getElementById("ov");
function openOverlay(d){
  const k=d.kind||"note";let body="";
  if(k==="image")body=`<div class="vp"><div class="pzl"><img src="${esc(d.src)}" alt=""></div>${VCTL()}</div>`;
  else if(k==="graph")body=`<div class="vp"><div class="pzl">${(document.getElementById("graph")||{}).innerHTML||""}</div>${VCTL()}</div>`;
  else if(k==="html")body=frameHTML(d.src,d.title);
  else if(k==="md")body=mdBoxHTML("canvas:"+d.id);
  else return;
  ov.innerHTML=`<div class="ovh"><b>${esc(d.title||"架構／流程圖")}</b>${k==="html"?`<button class="ovr" title="重新載入">${icon("refresh")}</button>`:""}${k==="md"?`<button class="mdpen" title="編輯">${icon("pencil")} 編輯</button>`:""}<button class="ovx" title="關閉（Esc）">${icon("x")}</button></div><div class="ovb">${body}</div>`;
  ov.classList.add("open");const vp=ov.querySelector(".vp");if(vp)attachViewer(vp);
  if(k==="md")mdPaintBox(ov.querySelector(".mdbox"),d.md,true);
}
const closeOverlay=()=>{ov.classList.remove("open");ov.innerHTML=""};
ov.addEventListener("click",async e=>{if(e.target.closest(".ovx")){const ta=ov.querySelector(".mded textarea");   // Markdown 改到一半：先問
    if(ta&&ta.value!==ta._orig&&!await ask("放棄這次的修改？",{ok:"放棄"}))return;closeOverlay()}else if(e.target.closest(".ovr"))reloadFrame(ov.querySelector("iframe"))});
addEventListener("keydown",e=>{if(e.key==="Escape"&&ov.classList.contains("open")&&!ov.querySelector(".mdbox.editing")){e.stopImmediatePropagation();closeOverlay()}},true);
