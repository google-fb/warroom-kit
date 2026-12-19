/* 戰情室：事件紀錄（類型標籤篩選、列表／樹狀切換、跟決策樹雙向跳轉）。
   載入順序見 index.html；各檔共用全域變數，順序不能亂。 */
/* ---------- 事件紀錄：決策併進來，類型標籤＋多選篩選 ---------- */
const LK=[["decision","決策"],["task","任務"],["pomo","番茄鐘"],["other","其他"]];
let logView="";
function logKind(e){
  if(LK.some(x=>x[0]===e.kind))return e.kind;
  const m=e.msg||"";
  if(m.startsWith("決策："))return "decision";
  if(m.startsWith("任務 ")||m.startsWith("待辦"))return "task";
  if(m.startsWith("🍅")||m.startsWith("番茄鐘"))return "pomo";
  return "other";
}
let logQ="";   // 搜尋字（只在這個分頁，不存檔）
function renderLog(s){
  const L=(s.log||[]).map(e=>({...e,_k:logKind(e)})),F=setOf(logView),cnt={};
  L.forEach(e=>cnt[e._k]=(cnt[e._k]||0)+1);
  // 篩選列分三塊：標籤、搜尋框、列表／樹狀。搜尋框只建一次，重畫時不會打斷打字
  const lf=document.getElementById("lf");
  if(!document.getElementById("logQ"))lf.innerHTML=`<span id="lfChips" style="display:contents"></span><span class="lfq">${icon("search")}<input id="logQ" type="search" placeholder="搜尋紀錄" style="font:inherit;font-size:.7rem;padding:.05rem .55rem .05rem 1.45rem;border:1px solid var(--line);border-radius:1rem;background:var(--bg);color:var(--fg);width:8rem;min-width:5rem;flex:0 1 8rem" title="搜尋事件紀錄（Esc 清除）" autocomplete="off"></span><span id="lfView" class="lvt"></span>`;
  document.getElementById("lfChips").innerHTML=LK.map(([k,l])=>`<button class="chip ${F.has(k)?"on":""} k-${k}" data-lk="${k}" title="篩選：${l}（可多選）">${l} ${cnt[k]||0}</button>`).join("");
  document.getElementById("lfView").innerHTML=`<button class="chip ${logMode==="list"?"on":""}" data-lv="list" title="列表檢視">列表</button><button class="chip ${logMode==="tree"?"on":""}" data-lv="tree" title="決策樹檢視">樹狀</button>`;
  const lt=document.getElementById("logTree"),ul=document.getElementById("log");
  ul.style.display=logMode==="tree"?"none":"";lt.style.display=logMode==="tree"?"":"none";
  if(logMode==="tree"&&!lt.querySelector("iframe"))lt.innerHTML=frameHTML("/widgets/tree.html?view=compact","決策樹");
  const q=logQ.trim().toLowerCase(),hit=e=>!q||(e.msg||"").toLowerCase().includes(q)||(e.id||"").toLowerCase()===q||(e.t||"").includes(q);
  const R=L.filter(e=>(!F.size||F.has(e._k))&&hit(e)).reverse().slice(0,F.size||q?200:60);
  document.getElementById("logCnt").textContent=[F.size?`篩選：${[...F].map(k=>LK.find(x=>x[0]===k)[1]).join("、")}`:"",q?`搜尋「${logQ.trim()}」${R.length} 筆`:""].filter(Boolean).join("　");
  const re=q?new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"gi"):null,mk=t=>re?esc(t).replace(re,m=>`<mark>${m}</mark>`):esc(t);
  const seen=prev&&cur!==prev?new Set((prev.log||[]).map(e=>e.t+"|"+e.msg)):null;   // SSE 新進來的紀錄：加 hl 淡淡閃一下（只閃一次，本機重畫不閃）
  ul.innerHTML=R.map(e=>`<li class="lk-${e._k}${seen&&!seen.has(e.t+"|"+e.msg)?" hl":""}" ${e.id?`data-did="${esc(e.id)}"`:""}><span class="tm">${esc(e.t)}</span>${e._k==="decision"?'<span class="tag">決策</span>':""}<span>${mk(e.msg.replace(/^決策：/,""))}</span>${e._k==="decision"&&e.id?`<button class="totree" data-did="${esc(e.id)}" title="在決策樹上看這筆">${icon("fork")}</button>`:""}</li>`).join("")||`<li class="muted">${q?"找不到「"+esc(logQ.trim())+"」":"沒有符合的紀錄"}</li>`;
}
document.getElementById("lf").addEventListener("input",e=>{if(e.target.id!=="logQ")return;logQ=e.target.value;if(logMode==="tree")setLogMode("list");else renderLog(cur)});
document.getElementById("lf").addEventListener("keydown",e=>{if(e.target.id==="logQ"&&e.key==="Escape"&&logQ){e.stopPropagation();e.preventDefault();e.target.value="";logQ="";renderLog(cur)}});
/* 事件紀錄：列表／樹狀切換。資料只有一份：決策存在事件紀錄，樹用決策 id（src）對到它 */
let logMode=localStorage.getItem("wr.logMode")==="tree"?"tree":"list";
function setLogMode(m){logMode=m;localStorage.setItem("wr.logMode",m);renderLog(cur)}
function treeFocus(did){   // 切到樹狀，把那筆決策標出來
  setLogMode("tree");const fr=document.querySelector("#logTree iframe");if(!fr)return;
  const go=()=>{try{fr.contentWindow.postMessage({type:"warroom-tree-focus",src:did},EMB)}catch(e){}};
  setTimeout(go,400);fr.addEventListener("load",()=>setTimeout(go,200),{once:true});
}
function logFocus(did){    // 切回列表，捲到那筆決策並閃一下
  if(logView&&!setOf(logView).has("decision")){logView="";post({op:"ui",logView})}
  setLogMode("list");const li=document.querySelector(`#log li[data-did="${CSS.escape(did)}"]`);
  if(li){li.scrollIntoView({block:"center",behavior:"smooth"});li.classList.add("flash");setTimeout(()=>li.classList.remove("flash"),2000)}
}
document.getElementById("log").addEventListener("click",e=>{const b=e.target.closest(".totree");if(b){e.stopPropagation();treeFocus(b.dataset.did)}});
const treeFrames=()=>[...document.querySelectorAll("iframe.emb")].filter(f=>/^\/widgets\/tree\.html/.test(f.dataset.src||""));
const fromTree=e=>treeFrames().some(f=>f.contentWindow===e.source);
addEventListener("message",e=>{
  if(e.origin!==EMB||!e.data)return;const d=e.data;
  if(d.type==="warroom-tree-select"){   // 決策樹（內嵌頁）點了節點 → 跳回那筆決策
    const did=typeof d.src==="string"?d.src:"";if(!/^d\d+$/.test(did))return;
    const lt=document.querySelector("#logTree iframe");
    if(!d.go&&lt&&lt.contentWindow===e.source)return;   // 事件紀錄自己的樹狀檢視：點節點只開側欄，不切回列表（側欄的 ↗ 才切）
    if(d.go){if(ov.classList.contains("open"))closeOverlay();const full=document.querySelector(".w.full");if(full&&full.id!=="w-log")setFull(full);unfoldCard("log")}
    logFocus(did);
    if(d.go)document.getElementById("w-log").scrollIntoView({block:"nearest",behavior:"smooth"});
    return}
  if(!fromTree(e))return;   // 下面兩種只收決策樹小工具送來的
  if(d.type==="warroom-tree-gotask"&&typeof d.id==="string")return taskFocus(d.id);
  if(d.type==="warroom-tree-link"){   // 側欄「＋ 綁任務」／✕ 解除：由這裡呼叫伺服器
    const task=String(d.task||""),node=d.node==null||d.node===""?null:String(d.node);
    if(!/^[\w-]{1,40}$/.test(task)||(node!==null&&!/^[\w-]{1,40}$/.test(node)))return;
    post({op:"tasknode",id:task,node}).then(async r=>{if(!r.ok)toast("沒有存到："+await r.text());else if(node===null)toast("已解除綁定")});
  }
});
/* 任務上的 🌳：打開決策樹並標出那一步、順便開側欄。畫布上有決策樹就用全螢幕檢視開（不動版面）；沒有就切事件紀錄的樹狀檢視 */
function treeNodeFocus(node){
  const send=fr=>{const go=()=>{try{fr.contentWindow.postMessage({type:"warroom-tree-focus",id:node,panel:true},EMB)}catch(e){}};
    fr.addEventListener("load",()=>setTimeout(go,250),{once:true});setTimeout(go,450)};
  const el=((cur&&cur.ideas)||[]).find(x=>x.kind==="html"&&/^\/widgets\/tree\.html/.test(x.src||""));
  if(el){openOverlay(el);const fr=ov.querySelector("iframe");if(fr)send(fr);return}
  const full=document.querySelector(".w.full");if(full&&full.id!=="w-log")setFull(full);
  unfoldCard("log");setLogMode("tree");
  document.getElementById("w-log").scrollIntoView({block:"nearest",behavior:"smooth"});
  const fr=document.querySelector("#logTree iframe");if(fr)send(fr);
}
document.getElementById("lf").addEventListener("click",e=>{
  const v=e.target.closest("[data-lv]");if(v){e.stopPropagation();setLogMode(v.dataset.lv);return}
  const b=e.target.closest("[data-lk]");if(!b)return;e.stopPropagation();
  logView=tog(logView,b.dataset.lk);renderLog(cur);post({op:"ui",logView});
});
