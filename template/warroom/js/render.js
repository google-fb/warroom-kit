/* 戰情室：收到新資料時重畫整頁（render）。
   載入順序見 index.html；各檔共用全域變數，順序不能亂。 */
/* ---------- 內容 ---------- */
function changed(kind,item){
  if(!prev)return false;
  const old=(prev[kind]||[]).find(x=>x.id===item.id);
  return !old||JSON.stringify(old)!==JSON.stringify(item);
}
function render(s){
  cur=s;
  const ui=s.ui||{};
  if((ui.theme||"auto")!==theme)setTheme(ui.theme,false);
  if(ui.scale&&Math.abs(ui.scale-scale)>.001&&document.activeElement!==zoom)setScale(ui.scale,false);
  syncImages(s);renderPomo(s);
  if(!busy&&!!ui.free!==freeMode){freeMode=!!ui.free;syncFreeUI();applyLayout()}   // 自由擺放：所有專案共用（另一個分頁切換也跟著變）
  const lk=JSON.stringify(ui.layout||null);
  if(!busy&&lk!==layoutKey){layoutKey=lk;layout=mergeLayout(ui.layout);applyLayout()}
  if(!BID&&s.board){BID=s.board;history.replaceState(null,"","?b="+encodeURIComponent(BID))}
  if(window.PZV&&render._pzb!==BID){render._pzb=BID;PZV.forEach(v=>v.isConnected?v._pzLoad():PZV.delete(v))}   // 換專案：畫布回到那個專案上次的位置
  if(!titleEl.querySelector("input"))titleEl.textContent=s.title||"戰情室";
  document.title=(s.title||"戰情室")+"｜戰情室";
  setTimeout(feedAll,0);
  document.getElementById("focus").innerHTML=s.focus?"目前焦點：<b>"+esc(s.focus)+"</b>":"今天摘要";
  renderToday(s);
  document.getElementById("upd").textContent="更新於 "+(s.updated||"");
  const T=s.tasks||[],n=T.length||1,c={todo:0,doing:0,done:0,blocked:0};
  T.forEach(t=>c[t.status||"todo"]++);
  document.getElementById("bar").innerHTML=["done","doing","blocked","todo"].map(k=>`<i style="width:${c[k]/n*100}%;background:${COLOR(k)}"></i>`).join("");
  document.getElementById("cnt").dataset.base=T.length?`完成 ${c.done}／${T.length}${c.doing?"　進行中 "+c.doing:""}${c.blocked?"　卡住 "+c.blocked:""}`:"";
  if(ui.taskView){const n=normTV(ui.taskView);
    if(JSON.stringify(n)!==JSON.stringify(tv)){tv=n;const qi=document.getElementById("tq");
      if(document.activeElement!==qi){qi.value=tv.q;document.getElementById("srch").classList.toggle("open",!!tv.q)}}}
  renderTasks(s);
  if(typeof ui.logView==="string"&&ui.logView!==logView)logView=ui.logView;
  renderLog(s);
  if(!dragging&&!cv.querySelector(".tt input"))renderIdeas(s);
  const TT=(s.ui&&s.ui.titles)||{};
  document.querySelectorAll(".tt[data-def]").forEach(t=>{if(!t.querySelector("input"))t.textContent=TT[t.dataset.card]||t.dataset.def});
  drawGraph(s);
  prev=s;
  setTimeout(()=>document.querySelectorAll(".hl").forEach(e=>e.classList.remove("hl")),1800);
}

/* ---------- 今天摘要：滑鼠移到「目前焦點」展開（也可以點一下）。凌晨 5 點前算前一天 ---------- */
(()=>{const st=document.createElement("style");st.textContent=`
#todayPop{display:none;position:fixed;z-index:65;background:var(--card);color:var(--fg);border:1px solid var(--line);border-radius:.7rem;
  box-shadow:0 10px 28px #0003;padding:.7rem .9rem;width:min(24rem,92vw);max-height:75vh;overflow:auto;font-size:.82rem}
#todayPop.open{display:block}
#todayPop .tf{color:var(--doing);font-weight:700;font-size:1rem;margin-bottom:.45rem;line-height:1.4}
#todayPop h4{margin:.55rem 0 .2rem;font-size:.76rem;color:var(--mut);font-weight:600;display:flex;gap:.4rem;align-items:center}
#todayPop h4 .n{background:var(--line);color:var(--fg);border-radius:1rem;padding:0 .45rem;font-size:.7rem}
#todayPop h4.warn .n{background:#d9480f;color:#fff}
#todayPop ul{margin:0;padding-left:1.1rem}#todayPop li{margin:.1rem 0;line-height:1.35}
#todayPop .nx{padding:.15rem 0 .1rem;font-size:.84rem}
#todayPop .stk{background:color-mix(in srgb,#d9480f 10%,transparent);border-left:3px solid #d9480f;padding:.3rem .55rem;border-radius:.35rem;margin:.1rem 0 .45rem;font-size:.8rem}
#todayPop .stk b{color:#d9480f;font-size:.76rem}
#todayPop .sm{margin-top:.45rem;font-size:.72rem;color:var(--mut)}#todayPop .sm summary{cursor:pointer}#todayPop .sm ul{margin-top:.25rem}
#todayPop .mut{color:var(--mut)}
#focus{cursor:help}`;document.head.appendChild(st)})();
const todayPop=document.createElement("div");todayPop.id="todayPop";todayPop.setAttribute("role","dialog");todayPop.setAttribute("aria-label","今天摘要");document.body.appendChild(todayPop);
function stampTime(t){   // 'MM-DD HH:MM' → Date（沒有年份：比現在晚就算去年）
  const m=/^(\d\d)-(\d\d) (\d\d):(\d\d)/.exec(t||"");if(!m)return null;
  const now=new Date(),d=new Date(now.getFullYear(),+m[1]-1,+m[2],+m[3],+m[4]);
  if(d-now>864e5)d.setFullYear(d.getFullYear()-1);return d;
}
function dayStart(){const d=new Date();if(d.getHours()<5)d.setDate(d.getDate()-1);d.setHours(5,0,0,0);return d}
function renderToday(s){
  const T=s.tasks||[],t0=dayStart(),li=x=>`<li>${esc(x)}</li>`;
  const done=T.filter(t=>t.status==="done"&&(stampTime(t.doneAt||t.t)||0)>=t0).sort((a,b)=>(b.doneAt||"").localeCompare(a.doneAt||""));
  const dueL=t=>typeof dueLeft==="function"?dueLeft(t):null;   // dueLeft 在 tasks.js
  const due=T.filter(t=>t.status!=="done"&&t.due&&dueL(t)!==null&&dueL(t)<=0).sort((a,b)=>dueL(a)-dueL(b));   // 逾期＋今天到期
  const dueId=new Set(due.map(t=>t.id));
  const blocked=T.filter(t=>t.status==="blocked"&&!dueId.has(t.id));
  const waitR=T.filter(t=>t.who==="R"&&t.status!=="done"&&t.status!=="blocked"&&!dueId.has(t.id));
  const nodes=(s.tree&&s.tree.nodes)||[],pend=nodes.filter(n=>n.status==="pending");
  const forks=[...new Set(pend.map(n=>n.parent))].map(p=>{const n=nodes.find(x=>x.id===p);return n?(n.label||n.src||p):p});
  const iso=x=>x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+String(x.getDate()).padStart(2,"0");
  const P=(s.pomoLog||[]).filter(p=>{const d=new Date(p.date+"T"+(p.end||"00:00"));return d>=t0});
  const nxt=s.next||((T.find(t=>t.status==="doing")||T.find(t=>t.status==="todo"&&t.who!=="R")||T.find(t=>t.status==="todo"))||{}).text||"";
  const nStuck=due.length+blocked.length+waitR.length+forks.length;
  // 分主次（R 12-19：資訊太多有負擔）：焦點最大 → 有卡住才出現 → 下一步一行 → 最底下一行小灰字
  const more=(arr,n)=>arr.length>n?`<li class="mut">…還有 ${arr.length-n} 件</li>`:"";
  const stuck=[...due.map(t=>"到期："+t.text+"（"+t.due+"）"),...blocked.map(t=>"卡住："+t.text),...waitR.map(t=>"等你："+t.text),...forks.map(f=>"決策樹還沒選："+f)];
  todayPop.innerHTML=`<div class="tf">${s.focus?esc(s.focus):"（還沒有設定焦點）"}</div>`
    +(stuck.length?`<div class="stk"><b>${icon("alert")} 卡住／等你決定 ${stuck.length}</b><ul>${stuck.slice(0,3).map(li).join("")}${more(stuck,3)}</ul></div>`:"")
    +(nxt?`<div class="nx"><span class="mut">下一步</span>　${esc(nxt)}</div>`:"")
    +`<details class="sm"><summary>今天完成 ${done.length}・${icon("timer")} ${P.length} 個（${P.reduce((a,p)=>a+(p.mins||0),0)} 分）</summary>`
    +(done.length?`<ul>${done.slice(0,8).map(t=>li(t.text)).join("")}${more(done,8)}</ul>`:`<div class="mut">今天還沒有完成的任務</div>`)+`</details>`;
}
(()=>{const f=document.getElementById("focus");let hideT=0,pin=false;
  const show=()=>{clearTimeout(hideT);const r=f.getBoundingClientRect();todayPop.style.left=Math.max(8,Math.min(innerWidth-todayPop.offsetWidth-8,r.left))+"px";
    todayPop.style.top=(r.bottom+6)+"px";todayPop.classList.add("open");
    const w=todayPop.offsetWidth;todayPop.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left))+"px"};
  const hide=()=>{if(pin)return;hideT=setTimeout(()=>todayPop.classList.remove("open"),250)};
  f.addEventListener("mouseenter",show);f.addEventListener("mouseleave",hide);
  todayPop.addEventListener("mouseenter",()=>clearTimeout(hideT));todayPop.addEventListener("mouseleave",hide);
  f.addEventListener("click",()=>{pin=!pin;pin?show():todayPop.classList.remove("open")});
  addEventListener("keydown",e=>{if(e.key==="Escape"&&todayPop.classList.contains("open")){pin=false;todayPop.classList.remove("open")}});
  addEventListener("pointerdown",e=>{if(pin&&!todayPop.contains(e.target)&&!f.contains(e.target)){pin=false;todayPop.classList.remove("open")}});
})();
