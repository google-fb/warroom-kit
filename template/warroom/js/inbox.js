/* 戰情室：📥 收件匣（全站共用，資料在 boards/_inbox.json；伺服器用 SSE 的 event: inbox 推送）。
   R 貼連結 → Claude 讀完寫摘要（inbox.py sum）→ R 按 ✓ 歸檔（寫進 ~/Documents/reading-wiki）或 ✕ 丟掉。
   全部用滑鼠就能操作；內建瀏覽器的 confirm／prompt 會自動取消，所以用 ask()／toast()（boards.js）和下面的 askText()。 */
const ibxBtn=document.getElementById("ibxBtn"),ibxN=document.getElementById("ibxN");
const ibx=document.createElement("div");ibx.id="ibx";ibx.className="pop";ibx.setAttribute("role","dialog");ibx.setAttribute("aria-label","收件匣");
ibx.innerHTML=`<div class="ibx-h"><b>${icon("inbox")} 收件匣</b><small class="ibx-hint">待讀的連結由 Claude 讀完寫摘要；在對話裡說「整理收件匣」</small><button class="ibx-x" title="關閉">${icon("x")}</button></div>
<div class="ibx-add"><textarea class="ibx-in" rows="3" placeholder="貼上連結：一行一個，也可以直接貼一段文字"></textarea><button class="ibx-go">加入</button></div>
<div class="ibx-list"></div>`;
document.body.appendChild(ibx);
const ibxIn=ibx.querySelector(".ibx-in"),ibxList=ibx.querySelector(".ibx-list");
let IBX={items:[]},ibxFoot="";   // ibxFoot：展開的頁尾清單（"archived"／"dropped"／""）

const ibxSrc=u=>{let h="";try{h=new URL(u).hostname.replace(/^www\./,"")}catch(e){return u?"其他":"文字"}
  return /^(x|twitter|mobile\.twitter)\.com$/.test(h)?"X":/^(m\.|l\.)?(facebook\.com|fb\.com|fb\.watch)$/.test(h)?"FB":/^threads\./.test(h)?"Threads":h};
const ibxHref=u=>(u&&window.mdSafeUrl&&/^https?:/i.test(u))?mdSafeUrl(u,false):null;
function ibxHead(it){
  const label=it.title||(it.url?it.url.replace(/^https?:\/\/(www\.)?/,""):("（貼上的文字）"+String(it.text||"").slice(0,40)));
  const h=ibxHref(it.url);
  return h?`<a href="${esc(h)}" target="_blank" rel="noopener noreferrer" title="${esc(it.url)}">${esc(label)}</a>`:`<span>${esc(label)}</span>`;
}
function ibxMeta(it,extra){
  const bits=[ibxSrc(it.url),it.added&&("加入 "+it.added),it.project&&("專案 "+it.project),it.author&&("作者 "+it.author)].filter(Boolean);
  return `<div class="ibx-m">${esc(bits.join(" · "))}${extra||""}</div>`;
}
const ibxBy=st=>IBX.items.filter(it=>it.status===st);
const ibxNum=it=>+String(it.id).slice(1)||0;

function ibxBadge(){
  const n=IBX.items.filter(it=>it.status==="new"||it.status==="done"||it.status==="unread").length,hot=ibxBy("done").length;
  const was=ibxN.hidden?"":ibxN.textContent;   // 數字變了（不是第一次）才彈一下
  ibxN.hidden=!n;ibxN.textContent=n>99?"99+":n;ibxN.classList.toggle("hot",hot>0);
  if(n&&ibxBadge.ok&&was!==ibxN.textContent)wrBump(ibxN);ibxBadge.ok=true;
  ibxBtn.classList.toggle("ibx-has",n>0);
}
function ibxRender(){
  ibxBadge();if(!ibx.classList.contains("open"))return;
  const done=ibxBy("done"),nw=ibxBy("new"),un=ibxBy("unread"),ar=ibxBy("archived"),dr=ibxBy("dropped");
  let h="";
  if(done.length)h+=`<h3>待你決定 <span>${done.length}</span></h3>`+done.map(it=>`<div class="ibx-it ibx-done" data-id="${esc(it.id)}">
    <div class="ibx-t">${ibxHead(it)}</div>${ibxMeta(it)}
    ${(it.tags||[]).length?`<div class="ibx-tags">${it.tags.map(t=>`<span class="ibx-tag">${esc(t)}</span>`).join("")}</div>`:""}
    <div class="md ibx-sum">${mdRender(it.summary||"")}</div>
    <div class="ibx-b"><button class="ibx-ok" data-a="archive" title="寫進 ~/Documents/reading-wiki">${icon("check")} 歸檔</button><button data-a="drop" title="不要了（保留紀錄，同網址不會再被默默加入）">${icon("x")} 丟掉</button></div></div>`).join("");
  if(nw.length)h+=`<h3>待讀 <span>${nw.length}</span></h3>`+nw.map(it=>`<div class="ibx-it ibx-row" data-id="${esc(it.id)}">
    <div class="ibx-t">${ibxHead(it)}${it.memo?`<small class="ibx-memo">${esc(it.memo)}</small>`:""}${it.url&&it.text?`<small class="ibx-memo">（已貼內文）</small>`:""}</div>
    <button class="ibx-sx" data-a="rm" title="從收件匣移除">${icon("x")}</button></div>`).join("");
  if(un.length)h+=`<h3>讀不到 <span>${un.length}</span></h3>`+un.map(it=>`<div class="ibx-it" data-id="${esc(it.id)}">
    <div class="ibx-t">${ibxHead(it)}</div><div class="ibx-note">${esc(it.note||"讀不到")}</div>
    <div class="ibx-b"><button data-a="paste" title="打開原文、全選複製，貼到這裡">${icon("clip")} 貼上內文</button><button data-a="drop" title="不要了">${icon("x")} 丟掉</button></div></div>`).join("");
  if(!h)h=`<p class="ibx-empty">收件匣是空的。把想讀的連結貼在上面，Claude 會讀完寫摘要給你決定要不要留。</p>`;
  h+=`<div class="ibx-foot"><button data-f="archived" class="${ibxFoot==="archived"?"on":""}">已歸檔 ${ar.length} 篇</button>${dr.length?`<button data-f="dropped" class="${ibxFoot==="dropped"?"on":""}">丟掉 ${dr.length} 篇</button>`:""}</div>`;
  const last=a=>a.slice().sort((x,y)=>String(y.t||"").localeCompare(String(x.t||""))||ibxNum(y)-ibxNum(x)).slice(0,20);
  if(ibxFoot==="archived")h+=`<div class="ibx-old">${ar.length?last(ar).map(it=>`<div class="ibx-orow"><div class="ibx-t">${ibxHead(it)}</div><code title="~/Documents/reading-wiki/${esc(it.file||"")}">${esc(it.file||"")}</code></div>`).join(""):`<p class="ibx-empty">還沒有歸檔的文章。</p>`}<p class="mh">檔案在 ~/Documents/reading-wiki（總表 index.md）；最多列最近 20 篇</p></div>`;
  if(ibxFoot==="dropped")h+=`<div class="ibx-old">${last(dr).map(it=>`<div class="ibx-orow" data-id="${esc(it.id)}"><div class="ibx-t">${ibxHead(it)}</div><button data-a="revive" title="放回待讀">${icon("undo")} 重新加入</button></div>`).join("")}</div>`;
  ibxList.innerHTML=h;
}
function ibxSet(d){IBX=d&&Array.isArray(d.items)?d:{items:[]};ibxRender()}

/* ---------- 開關：在 📥 下方；點外面、✕ 或 Esc 關閉 ---------- */
function ibxOpen(){
  ibx.classList.add("open");ibxRender();
  const r=ibxBtn.getBoundingClientRect(),w=ibx.offsetWidth;
  ibx.style.top=(r.bottom+6)+"px";ibx.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+"px";
}
const ibxClose=()=>ibx.classList.remove("open");
ibxBtn.addEventListener("click",e=>{e.stopPropagation();ibx.classList.contains("open")?ibxClose():ibxOpen()});
document.addEventListener("click",e=>{if(!ibx.classList.contains("open"))return;
  const p=e.composedPath();if(p.includes(ibx)||p.includes(ibxBtn)||p.includes(dlg))return;ibxClose()});
addEventListener("keydown",e=>{if(e.key==="Escape"&&ibx.classList.contains("open")&&!dlg.classList.contains("open"))ibxClose()});

/* ---------- 多行文字對話框（ask() 只有單行輸入） ---------- */
function askText(msg,ok){
  return new Promise(res=>{
    dlg.innerHTML=`<div class="dbox ibx-dbox" role="dialog" aria-modal="true"><p>${esc(msg)}</p><textarea class="din ibx-dta" rows="10"></textarea><div class="dbtn"><button class="dno">取消</button><button class="dok">${esc(ok||"確定")}</button></div></div>`;
    dlg.classList.add("open");
    const ta=dlg.querySelector("textarea"),done=v=>{dlg.classList.remove("open");dlg.innerHTML="";removeEventListener("keydown",kd,true);res(v)};
    const kd=e=>{if(e.key==="Escape"){e.stopImmediatePropagation();e.preventDefault();done(null)}};
    addEventListener("keydown",kd,true);
    dlg.querySelector(".dno").onclick=()=>done(null);
    dlg.querySelector(".dok").onclick=()=>done(ta.value);
    dlg.onpointerdown=e=>{if(e.target===dlg)done(null)};
    setTimeout(()=>ta.focus(),0);
  });
}

/* ---------- 動作 ---------- */
async function ibxPost(o){
  const r=await post(Object.assign({op:"inbox"},o));
  if(!r.ok){toast("收件匣："+await r.text());return null}
  return r.json();
}
async function ibxAdd(){
  const t=ibxIn.value;if(!t.trim())return toast("先貼上連結或一段文字");
  const go=ibx.querySelector(".ibx-go");go.disabled=true;
  try{
    const j=await ibxPost({act:"add",text:t});if(!j)return;
    ibxIn.value="";
    const dup=j.dup||[],act=dup.filter(x=>x.status!=="dropped"&&x.status!=="archived"),arc=dup.filter(x=>x.status==="archived"),drop=dup.filter(x=>x.status==="dropped");
    const msg=[j.added.length&&`加入 ${j.added.length} 則`,act.length&&`${act.length} 則已在收件匣`,arc.length&&`${arc.length} 則已經歸檔過`].filter(Boolean);
    if(msg.length)toast(msg.join("；"));
    for(const x of drop.slice(0,5))
      if(await ask(`這個連結之前丟掉過：${x.url}　要重新加入嗎？`,{ok:"重新加入"}))await ibxPost({act:"revive",id:x.id});
  }finally{go.disabled=false}
}
ibx.addEventListener("click",async e=>{
  e.stopPropagation();   // 點面板裡的東西不要關掉面板（也不要關到其他選單以外的東西）
  if(e.target.closest(".ibx-x"))return ibxClose();
  if(e.target.closest(".ibx-go"))return ibxAdd();
  const f=e.target.closest("[data-f]");if(f){ibxFoot=ibxFoot===f.dataset.f?"":f.dataset.f;return ibxRender()}
  const b=e.target.closest("button[data-a]");if(!b)return;
  const id=b.closest("[data-id]").dataset.id,a=b.dataset.a;
  if(a==="paste"){
    const t=await askText("把原文貼在這裡（打開原文 → 全選 → 複製 → 貼上）。Claude 會用這段內文寫摘要；只存摘要，不存全文。","送出");
    if(t===null)return;if(!t.trim())return toast("內文是空的");
    if(await ibxPost({act:"text",id,text:t}))toast("已放回待讀");return}
  b.disabled=true;
  const j=await ibxPost({act:a,id});
  if(!j){b.disabled=false;return}
  toast(a==="archive"?`已歸檔 → reading-wiki/${j.file}`:a==="drop"?"已丟掉（可在下方「丟掉」清單重新加入）":a==="revive"?"已放回待讀":"已移除");
});

/* ---------- 資料：先抓一次，之後跟著 SSE 的 event: inbox 更新（es 在 main.js 建立） ---------- */
fetch("/inbox").then(r=>r.json()).then(ibxSet).catch(()=>{});
addEventListener("load",()=>{if(typeof es!=="undefined")es.addEventListener("inbox",ev=>{try{ibxSet(JSON.parse(ev.data))}catch(e){console.error(e)}})});
