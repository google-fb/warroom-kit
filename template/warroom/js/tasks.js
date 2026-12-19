/* 戰情室：任務卡（多選篩選、多層排序、歸檔）。
   載入順序見 index.html；各檔共用全域變數，順序不能亂。 */
/* ---------- 任務：篩選（多選）、多層排序（拖曳排優先順序、升降冪）、時間 ---------- */
const STS=[["doing","進行中"],["blocked","卡住"],["todo","未開始"],["done","完成"]];
const WHO=[["R","R"],["Claude","Claude"]];
const OL={urgent:"快到期優先",pri:"優先級",status:"依狀態",recent:"最近更新",done:"完成時間",default:"加入順序",due:"截止日"};
const OLD_O=[{k:"status",d:"asc",on:true},{k:"recent",d:"desc",on:false},{k:"done",d:"desc",on:false},{k:"default",d:"asc",on:false}];
const DEF_O=[{k:"urgent",d:"asc",on:true},{k:"pri",d:"asc",on:true},...OLD_O,{k:"due",d:"asc",on:false}];
const DEF_TV={f:"doing,blocked,todo",w:"",o:DEF_O,q:""};
function normTV(v){
  v=v||{};let f=v.f??DEF_TV.f;
  f={open:"doing,blocked,todo",all:"",R:"doing,blocked,todo"}[f]??f;   // 舊版單選值
  let w=v.w??(v.f==="R"?"R":"");
  let o=v.o;
  if(typeof o==="string")o=DEF_O.map(x=>({...x,on:x.k===o})).sort((a,b)=>(b.k===o)-(a.k===o));
  if(!Array.isArray(o))o=DEF_O;
  const seen=new Set();o=o.filter(x=>OL[x.k]&&!seen.has(x.k)&&seen.add(x.k)).map(x=>({k:x.k,d:x.d==="desc"?"desc":"asc",on:!!x.on}));
  if(JSON.stringify(o)===JSON.stringify(OLD_O)){o=DEF_O.map(x=>({...x}));o.forEach(x=>seen.add(x.k))}   // 舊的預設排序 → 新預設（快到期、優先級排前面）
  DEF_O.forEach(x=>{if(!seen.has(x.k))o.push({...x,on:false})});
  return {f:String(f),w:String(w),o,q:String(v.q||"")};
}
let tv=normTV(DEF_TV);
const setOf=s=>new Set(String(s||"").split(",").filter(Boolean));
function when(t){
  if(t.status==="done")return "完成 "+(t.doneAt||t.t||"");
  if(t.status==="doing")return "開始 "+(t.started||t.t||"");
  if(t.status==="blocked")return "卡住 "+(t.t||"");
  return "建立 "+(t.created||t.t||"");
}
/* 截止日 'MM-DD' 沒有年份：先當今年；比今天早超過 180 天就算明年（和 wr.py due_date 一樣） */
const PRI={1:"高",2:"中",3:"低"},DUE_SOON=2;
function dueDate(md){
  const m=/^(\d\d)-(\d\d)$/.exec(md||"");if(!m)return null;
  const now=new Date(),t0=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const mk=y=>{const d=new Date(y,+m[1]-1,+m[2]);return d.getMonth()===+m[1]-1?d:new Date(y,1,28)};   // 02-29 遇平年 → 02-28
  let d=mk(t0.getFullYear());if((t0-d)/864e5>180)d=mk(t0.getFullYear()+1);return d;
}
function dueLeft(t){const d=dueDate(t.due);if(!d)return null;const n=new Date();return Math.round((d-new Date(n.getFullYear(),n.getMonth(),n.getDate()))/864e5)}
const isoD=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const isSoon=t=>t.status!=="done"&&t.due&&dueLeft(t)!==null&&dueLeft(t)<=DUE_SOON;
const RK={doing:0,blocked:1,todo:2,done:3};
const KEYF={default:t=>t._i,recent:t=>t.t||"",done:t=>t.doneAt||"",status:t=>RK[t.status]??9,
  urgent:t=>isSoon(t)?isoD(dueDate(t.due)):"",          // 未完成、逾期或 2 天內到期：依日期（逾期的最前面）；其他＝不參與
  pri:t=>t.pri||"",due:t=>t.due&&dueDate(t.due)?isoD(dueDate(t.due)):""};
function metaHTML(t,ro){   // 優先級徽章＋截止日標籤；點一下開設定框（ro＝歸檔，只看不改）
  const a=ro?"span":"button",at=ro?"":` data-meta="${esc(t.id)}"`;
  let p="",d="";
  if(t.pri&&PRI[t.pri])p=`<${a} class="tpri p${t.pri}"${at} title="優先級：${PRI[t.pri]}${ro?"":"（點一下修改）"}">${PRI[t.pri]}</${a}>`;
  if(t.due){const n=dueLeft(t),open=t.status!=="done";
    const [c,w]=!open||n===null?["",""]:n<0?["over","逾期"]:n===0?["soon","今天"]:n===1?["soon","明天"]:["",""];
    d=`<${a} class="tdue ${c}"${at} title="截止 ${esc(t.due)}${w?"（"+w+"）":""}${ro?"":"，點一下修改"}">${icon("cal")} ${esc(t.due)}${w?" "+w:""}</${a}>`}
  const add=!ro&&!t.due&&!t.pri&&t.status!=="done"?`<button class="tmeta" data-meta="${esc(t.id)}" title="設定優先級／截止日">${icon("calPlus")}</button>`:"";
  return {p,d:d+add};
}
/* ---------- 子任務（一層）與決策樹綁定 ---------- */
/* 展開狀態只存在這台電腦的瀏覽器（wr.subOpen，不寫進專案檔），每個專案分開記 */
const subOpen=new Set((()=>{try{const v=JSON.parse(localStorage.getItem("wr.subOpen")||"[]");return Array.isArray(v)?v:[]}catch(e){return []}})());
const subKey=id=>(BID||"_")+":"+id;
function setSubOpen(id,on){on?subOpen.add(subKey(id)):subOpen.delete(subKey(id));try{localStorage.setItem("wr.subOpen",JSON.stringify([...subOpen]))}catch(e){}}
function treeNodeLabel(id){   // 節點顯示文字：有 src 就用事件紀錄裡那筆決策（和 widgets/tree.html 一樣）
  const n=((cur&&cur.tree&&cur.tree.nodes)||[]).find(x=>x.id===id);if(!n)return "（決策樹上找不到 "+id+"）";
  if(n.src){const e=((cur&&cur.log)||[]).find(x=>x.id===n.src);if(e)return e.msg||""}
  return n.label||id;
}
/* 剛打勾的子任務：0.4 秒內重畫的話，用負的 animation-delay 接續同一段動畫（SSE 重畫不會重播） */
const subJust=new Map();
/* 剛展開／收起子任務：0.25 秒內重畫一樣用負 delay 接續（▸ 轉向、清單淡入） */
const subTog=new Map();
function subTogCls(id){const t0=subTog.get(id);if(t0===undefined)return "";const el=performance.now()-t0;if(el>250){subTog.delete(id);return ""}return ` sl-in" style="--sld:-${Math.round(el)}ms`}
function subJustCls(tid,x){const k=tid+":"+x.id,t0=subJust.get(k);if(t0===undefined)return "";
  const el=performance.now()-t0;if(!x.done||el>400){subJust.delete(k);return ""}return ` ck-in" style="--ckd:-${Math.round(el)}ms`}
function subHTML(t,ro){   // 回傳 {tg:前面的 ▸, pr:進度條, add:滑過才出現的「＋ 子任務」, node:🌳, list:展開的清單}
  const S=Array.isArray(t.subs)?t.subs:[],out={tg:"",pr:"",add:"",node:"",list:""};
  if(t.node)out.node=ro?`<span class="tnode" title="決策樹：${esc(treeNodeLabel(t.node))}">${icon("fork")}</span>`
    :`<button class="tnode" data-tnode="${esc(t.node)}" title="決策樹：${esc(treeNodeLabel(t.node))}（點一下在樹上看）">${icon("fork")}</button>`;
  if(!S.length){if(!ro&&t.status!=="done")out.add=`<button class="tsubadd" data-subadd="${esc(t.id)}" title="加子任務">${icon("plus")}子任務</button>`;return out}
  const dn=S.filter(x=>x.done).length,pct=Math.round(dn/S.length*100),open=!ro&&subOpen.has(subKey(t.id));
  const a=ro?"span":"button",at=ro?"":` data-subt="${esc(t.id)}"`;
  if(!ro)out.tg=`<button class="tsubt${open?" open":""}${subTogCls(t.id)}" data-subt="${esc(t.id)}" title="${open?"收起":"展開"}子任務">${icon("chevR")}</button>`;
  out.pr=`<${a} class="tsp ${dn===S.length?"full":""}"${at} title="子任務完成 ${dn}／${S.length}${ro?"":"（點一下"+(open?"收起":"展開")+"）"}"><i><b style="width:${pct}%"></b></i>${dn}／${S.length}</${a}>`;
  if(open)out.list=`<div class="subs${subTogCls(t.id)}">${S.map(x=>`<div class="sub ${x.done?"done":""}${subJustCls(t.id,x)}"><button class="sbx" data-sub="${esc(x.id)}" data-stid="${esc(t.id)}" title="${x.done?"取消打勾":"打勾"}">${icon(x.done?"boxCk":"box")}</button><span class="stx" data-sub="${esc(x.id)}" data-stid="${esc(t.id)}" title="點一下打勾／取消">${esc(x.text)}</span><button class="sdel" data-sdel="${esc(x.id)}" data-stid="${esc(t.id)}" title="移除這個子任務">${icon("x")}</button></div>`).join("")}<button class="subadd" data-subadd="${esc(t.id)}" title="再加一個子任務">${icon("plus")} 子任務</button></div>`;
  return out;
}
function cmpBy(o){
  const act=o.filter(x=>x.on);
  return (a,b)=>{
    for(const x of act){
      const va=KEYF[x.k](a),vb=KEYF[x.k](b);
      if(va===vb)continue;
      if(va===""||vb==="")return va===""?1:-1;            // 沒有時間的一律排最後
      const r=va<vb?-1:1;return x.d==="asc"?r:-r;
    }
    return a._i-b._i;
  };
}
function renderMenu(cnt){
  const F=setOf(tv.f),W=setOf(tv.w),act=tv.o.filter(x=>x.on);
  document.getElementById("tfMenu").innerHTML=
    `<h3>狀態<span class="mh">可多選，都不選＝全部</span></h3><div class="tbar">${STS.map(([k,l])=>`<button class="chip ${F.has(k)?"on":""}" data-fs="${k}">${l} ${cnt[k]||0}</button>`).join("")}</div>`
   +`<h3>負責人</h3><div class="tbar">${WHO.map(([k,l])=>`<button class="chip ${W.has(k)?"on":""}" data-fw="${k}">${l} ${cnt["w"+k]||0}</button>`).join("")}</div>`
   +`<div class="tbar"><button class="chip ghost" data-preset="open">只看未完成</button><button class="chip ghost" data-preset="all">全部清除</button></div>`
   +`<h3>排序<span class="mh">點名稱開關・拖 ⠿ 排優先順序・點箭頭切換升降冪</span></h3><ol class="sorts" id="sorts">${tv.o.map(x=>{const n=act.indexOf(x)+1;
      return `<li class="${x.on?"on":""}" data-k="${x.k}"><span class="sh" title="拖曳調整順序">${icon("grip")}</span><span class="sn">${x.on?n:""}</span><button class="sk">${OL[x.k]}</button><button class="sd" title="${x.d==="asc"?"升冪（小到大），點一下改降冪":"降冪（大到小），點一下改升冪"}">${x.d==="asc"?icon("up")+" 升冪":icon("down")+" 降冪"}</button></li>`}).join("")}</ol>`
   +`<div class="tbar"><button class="chip ghost" data-preset="sort">排序還原預設</button></div>`;
}
function renderTasks(s){
  const T=(s.tasks||[]).map((t,i)=>({...t,_i:i,who:t.who||"Claude"})),cnt={};
  T.forEach(t=>{cnt[t.status]=(cnt[t.status]||0)+1;cnt["w"+t.who]=(cnt["w"+t.who]||0)+1});
  const F=setOf(tv.f),W=setOf(tv.w);
  if(!document.getElementById("sorts")||!sortDrag)renderMenu(cnt);
  const isDef=tv.f===DEF_TV.f&&!tv.w&&JSON.stringify(tv.o)===JSON.stringify(DEF_O);
  document.getElementById("tfBtn").classList.toggle("act",!isDef);
  document.getElementById("tqBtn").classList.toggle("act",!!tv.q);
  const q=(tv.q||"").trim().toLowerCase(),hit=t=>!q||(t.text||"").toLowerCase().includes(q)||(t.id||"").toLowerCase()===q;
  const okW=t=>!W.size||W.has(t.who);
  const pick=t=>(!F.size||F.has(t.status))&&okW(t)&&hit(t);
  const fdesc=[F.size&&F.size<4&&tv.f!==DEF_TV.f?[...F].map(k=>STS.find(x=>x[0]===k)[1]).join("、"):"",W.size&&W.size<2?"負責人 "+[...W].join("、"):""].filter(Boolean).join("・");
  const ce=document.getElementById("cnt");ce.textContent=(ce.dataset.base||"")+(fdesc?"　篩選："+fdesc:"")+(q?"　搜尋："+tv.q:"");
  const mine=t=>t.who==="R";
  const row=(t,ro)=>{const m=metaHTML(t,ro),u=subHTML(t,ro);return `<li class="${t.status} ${!ro&&changed("tasks",(s.tasks||[])[t._i]||t)?"hl":""}" data-tid="${esc(t.id)}">${u.tg}<span class="st ${t.status}">${LABEL[t.status]||t.status}</span>${mine(t)?'<span class="who" title="負責人：R">R</span>':""}${m.p}<span class="tx">${esc(t.text)}</span>${u.pr}${u.node}${m.d}${u.add}<span class="when">${esc(when(t))}</span>${u.list}</li>`};
  const L=T.filter(pick).sort(cmpBy(tv.o));
  const html=L.map(t=>row(t)).join("")||`<li class="muted">${q?"找不到「"+esc(tv.q)+"」":"沒有符合的任務"}</li>`;
  let dh="";
  if(F.size&&!F.has("done")){   // 沒選「完成」：已完成的收在最下面
    const D=T.filter(t=>t.status==="done"&&okW(t)&&hit(t)).sort((a,b)=>(b.doneAt||"").localeCompare(a.doneAt||""));
    if(D.length)dh=`<details class="donebox" ${tasksDoneOpen?"open":""}><summary>已完成 ${D.length} 筆</summary><ul>${D.map(t=>row(t)).join("")}</ul></details>`;
  }
  const na=s.archived||0;   // 完成超過 30 天的任務已移到歸檔檔，展開時才去讀
  if(na)dh+=`<details class="donebox arcbox" ${arcOpen?"open":""}><summary>已歸檔 ${na} 筆（完成超過 30 天）</summary><ul id="arcList"><li class="muted">讀取中…</li></ul></details>`;
  document.getElementById("tasks").innerHTML=html;
  document.getElementById("tasksDone").innerHTML=dh;
  const db=document.querySelector(".donebox:not(.arcbox)");if(db)db.ontoggle=()=>{tasksDoneOpen=db.open};
  const ab=document.querySelector(".arcbox");
  if(ab){const fill=async()=>{try{const A=await (await fetch("/archive?b="+encodeURIComponent(BID||""))).json();
      const H=A.filter(t=>okW(t)&&hit(t)).reverse().map(t=>row(t,1)).join("")||'<li class="muted">沒有符合的任務</li>';
      const ul=document.getElementById("arcList");if(ul)ul.innerHTML=H}catch(e){}};
    ab.ontoggle=()=>{arcOpen=ab.open;if(ab.open)fill()};if(ab.open)fill()}
  if(duePop.classList.contains("open")&&document.activeElement!==duePop.querySelector("input"))fillDue(duePop.dataset.id);
}
/* ---------- 截止日／優先級設定框：點任務上的徽章、⏰ 標籤或 ⏰＋ 開啟；點選就存，不必按鍵盤 ---------- */
const duePop=document.createElement("div");duePop.id="duePop";duePop.setAttribute("role","dialog");duePop.setAttribute("aria-label","優先級與截止日");document.body.appendChild(duePop);
function fillDue(id){
  const t=((cur&&cur.tasks)||[]).find(x=>x.id===id);if(!t){duePop.classList.remove("open");return}
  duePop.dataset.id=id;const d=dueDate(t.due),day=n=>{const x=new Date();x.setDate(x.getDate()+n);return isoD(x).slice(5)};
  duePop.innerHTML=`<div class="dph"><b>優先級與截止日</b><button class="dpx" title="關閉">${icon("x")}</button></div><div class="dpt">${esc(t.text)}</div>`
   +`<h4>優先級</h4><div class="tbar">${[1,2,3,0].map(p=>`<button class="chip pp${p} ${(t.pri||0)===p?"on":""}" data-pri="${p}">${PRI[p]||"無"}</button>`).join("")}</div>`
   +`<h4>截止日${t.due?`<span class="mh">目前 ${esc(t.due)}</span>`:""}</h4><div class="tbar"><input type="date" class="dpd" value="${d?isoD(d):""}" title="點一下開日曆"></div>`
   +`<div class="tbar">${[["今天",0],["明天",1],["後天",2],["下週",7]].map(([l,n])=>`<button class="chip ${t.due===day(n)?"on":""}" data-due="${day(n)}">${l}</button>`).join("")}<button class="chip ghost" data-due="">清除</button></div>`;
}
function openDue(btn){
  fillDue(btn.dataset.meta);duePop.classList.add("open");
  const r=btn.getBoundingClientRect(),w=duePop.offsetWidth,h=duePop.offsetHeight;
  duePop.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left))+"px";
  duePop.style.top=(r.bottom+6+h>innerHeight?Math.max(8,r.top-h-6):r.bottom+6)+"px";
}
async function saveMeta(o){const r=await post({op:"task",id:duePop.dataset.id,...o});if(!r.ok)toast("沒有存到："+await r.text())}
["tasks","tasksDone"].forEach(id=>document.getElementById(id).addEventListener("click",e=>{
  const b=e.target.closest("[data-meta]");if(!b)return;e.stopPropagation();
  duePop.classList.contains("open")&&duePop.dataset.id===b.dataset.meta?duePop.classList.remove("open"):openDue(b)}));
duePop.addEventListener("click",e=>{e.stopPropagation();const b=e.target.closest("button");
  if(e.target.matches(".dpd")){try{e.target.showPicker()}catch(_){}return}   // 純滑鼠：點輸入框任何地方都開日曆
  if(!b)return;
  if(b.classList.contains("dpx"))return duePop.classList.remove("open");
  if(b.dataset.pri!==undefined)return saveMeta({pri:+b.dataset.pri||""});
  if(b.dataset.due!==undefined)return saveMeta({due:b.dataset.due});
});
duePop.addEventListener("change",e=>{if(e.target.matches(".dpd")){const v=e.target.value;e.target.blur();saveMeta({due:v?v.slice(5):""})}});
addEventListener("pointerdown",e=>{if(duePop.classList.contains("open")&&!duePop.contains(e.target)&&!e.target.closest("[data-meta]"))duePop.classList.remove("open")});
addEventListener("keydown",e=>{if(e.key==="Escape"&&duePop.classList.contains("open")){e.stopImmediatePropagation();duePop.classList.remove("open")}},true);
addEventListener("scroll",e=>{if(duePop.classList.contains("open")&&!duePop.contains(e.target))duePop.classList.remove("open")},true);
/* 子任務：▸ 展開、點方框或文字打勾、✕ 移除（先問）、「＋ 子任務」用頁內對話框輸入；🌳 跳到決策樹 */
async function subPost(o){const r=await post({op:"sub",...o});if(!r.ok)toast("沒有存到："+await r.text());return r.ok}
["tasks","tasksDone"].forEach(id=>document.getElementById(id).addEventListener("click",async e=>{
  const b=e.target.closest("[data-subt],[data-subadd],[data-sub],[data-sdel],[data-tnode]");if(!b)return;e.stopPropagation();
  if(b.dataset.subt){subTog.set(b.dataset.subt,performance.now());setSubOpen(b.dataset.subt,!subOpen.has(subKey(b.dataset.subt)));renderTasks(cur);return}
  if(b.dataset.tnode){treeNodeFocus(b.dataset.tnode);return}
  if(b.dataset.subadd){const tid=b.dataset.subadd,t=((cur&&cur.tasks)||[]).find(x=>x.id===tid);
    const v=await ask("加子任務到「"+(t?t.text:tid)+"」：",{input:"",ok:"加入"});if(!v||!v.trim())return;
    if(await subPost({act:"add",id:tid,text:v.trim()})){setSubOpen(tid,true);renderTasks(cur)}return}
  if(b.dataset.sdel){const t=((cur&&cur.tasks)||[]).find(x=>x.id===b.dataset.stid),x=t&&(t.subs||[]).find(z=>z.id===b.dataset.sdel);
    if(!await ask("移除子任務「"+(x?x.text:b.dataset.sdel)+"」？",{ok:"移除"}))return;
    subPost({act:"rm",id:b.dataset.stid,sub:b.dataset.sdel});return}
  if(b.dataset.sub){const row=b.closest(".sub"),on=row.classList.toggle("done");   // 先在畫面上打勾（勾勾畫出來＋輕彈），存檔後重畫會接著同一段動畫，不重播
    const sb=row.querySelector(".sbx");if(sb)sb.innerHTML=icon(on?"boxCk":"box");
    if(on){subJust.set(b.dataset.stid+":"+b.dataset.sub,performance.now());row.classList.add("ck-in")}else row.classList.remove("ck-in");
    subPost({act:"set",id:b.dataset.stid,sub:b.dataset.sub})}
}));
/* 從決策樹側欄點任務：捲到任務卡那一筆並閃一下（被篩選藏起來就提示） */
function unfoldCard(id){const x=layout.find(z=>z.id===id);if(x&&x.c){x.c=false;applyLayout();saveLayout();if(cur){renderIdeas(cur);drawGraph(cur)}}}
function taskFocus(id){
  if(ov.classList.contains("open"))closeOverlay();
  const full=document.querySelector(".w.full");if(full&&full.id!=="w-tasks")setFull(full);
  unfoldCard("tasks");
  const sel=`li[data-tid="${CSS.escape(id)}"]`;
  let li=document.querySelector("#tasks "+sel)||document.querySelector("#tasksDone "+sel);
  const box=li&&li.closest("details");if(box&&!box.open){box.open=true;if(!box.classList.contains("arcbox"))tasksDoneOpen=true}
  if(!li){const t=((cur&&cur.tasks)||[]).find(x=>x.id===id);
    toast(t?"「"+t.text+"」目前被任務卡的篩選或搜尋藏起來了":"找不到任務 "+id+"（可能已歸檔）");return}
  li.scrollIntoView({block:"center",behavior:"smooth"});li.classList.add("flash");setTimeout(()=>li.classList.remove("flash"),2000);
}
let tasksDoneOpen=false,arcOpen=false,sortDrag=null;
const tfMenu=document.getElementById("tfMenu"),tfBtn=document.getElementById("tfBtn");
function setTV(o){tv=normTV({...tv,...o});renderMenu({});renderTasks(cur);post({op:"ui",taskView:tv})}
tfBtn.onclick=e=>{
  e.stopPropagation();
  if(tfMenu.classList.toggle("open")){const r=tfBtn.getBoundingClientRect();
    tfMenu.style.top=(r.bottom+6)+"px";tfMenu.style.left=Math.max(8,Math.min(innerWidth-tfMenu.offsetWidth-8,r.right-tfMenu.offsetWidth))+"px"}
};
const tog=(str,k)=>{const S=setOf(str);S.has(k)?S.delete(k):S.add(k);return [...S].join(",")};
tfMenu.addEventListener("click",e=>{e.stopPropagation();
  const b=e.target.closest("button");if(!b)return;
  if(b.dataset.fs)return setTV({f:tog(tv.f,b.dataset.fs)});
  if(b.dataset.fw)return setTV({w:tog(tv.w,b.dataset.fw)});
  if(b.dataset.preset==="open")return setTV({f:DEF_TV.f,w:""});
  if(b.dataset.preset==="all")return setTV({f:"",w:""});
  if(b.dataset.preset==="sort")return setTV({o:DEF_O});
  const li=b.closest("li[data-k]");if(!li)return;
  const o=tv.o.map(x=>x.k===li.dataset.k?(b.classList.contains("sd")?{...x,d:x.d==="asc"?"desc":"asc"}:{...x,on:!x.on}):x);
  setTV({o});
});
tfMenu.addEventListener("pointerdown",e=>{
  const h=e.target.closest(".sh");if(!h)return;
  e.preventDefault();const li=h.closest("li"),ol=li.parentNode;li.classList.add("dragging");sortDrag=li;
  const mv=ev=>{const sib=[...ol.children].filter(x=>x!==li);
    const after=sib.find(x=>{const r=x.getBoundingClientRect();return ev.clientY<r.top+r.height/2});
    after?ol.insertBefore(li,after):ol.appendChild(li)};
  const up=()=>{removeEventListener("pointermove",mv);removeEventListener("pointerup",up);li.classList.remove("dragging");sortDrag=null;
    const ord=[...ol.children].map(x=>x.dataset.k);setTV({o:ord.map(k=>tv.o.find(x=>x.k===k))})};
  addEventListener("pointermove",mv);addEventListener("pointerup",up);
});
document.addEventListener("click",()=>tfMenu.classList.remove("open"));
addEventListener("scroll",e=>{if(!tfMenu.contains(e.target))tfMenu.classList.remove("open")},true);
const srch=document.getElementById("srch"),tq=document.getElementById("tq");
document.getElementById("tqBtn").onclick=e=>{e.stopPropagation();
  if(!srch.classList.contains("open")){srch.classList.add("open");tq.focus()}
  else if(!tq.value){srch.classList.remove("open")}else tq.focus()};
tq.addEventListener("input",()=>{tv={...tv,q:tq.value};renderTasks(cur);clearTimeout(tq.t);tq.t=setTimeout(()=>post({op:"ui",taskView:tv}),400)});
tq.addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation();tq.value="";srch.classList.remove("open");tq.blur();setTV({q:""})}});

