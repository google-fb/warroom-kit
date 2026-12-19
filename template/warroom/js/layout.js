/* 戰情室：字級、齒輪與外觀、卡片版面（排序／大小／收合）、雙擊改名、卡片全螢幕。
   載入順序見 index.html；各檔共用全域變數，順序不能亂。 */
/* ---------- 字級 ---------- */
const zoom=document.getElementById("zoom");
function setScale(v,save){
  scale=Math.max(.7,Math.min(2.5,+v||1.25));
  document.documentElement.style.fontSize=(16*scale)+"px";
  zoom.value=scale;document.getElementById("zv").textContent=Math.round(scale*100)+"%";
  document.querySelectorAll(".zb").forEach(b=>b.disabled=b.dataset.zs<0?scale<=.7+1e-6:scale>=2.5-1e-6);
  if(typeof fitCols==="function"&&grid){fitCols();applyLayout()}
  if(cur){renderIdeas(cur);drawGraph(cur)}
  if(save){clearTimeout(setScale.t);setScale.t=setTimeout(()=>post({op:"ui",scale}),300)}
}
zoom.addEventListener("input",e=>setScale(e.target.value,true));
// ＋／－ 微調（R 12-19：拖滑桿一次變太多、畫面跑掉）：每按一次 5%，對齊到 5% 的格子
document.querySelectorAll(".zb").forEach(b=>{b.innerHTML=icon(b.dataset.zs<0?"minus":"plus");
  b.addEventListener("click",e=>{e.stopPropagation();setScale(Math.round((scale+.05*b.dataset.zs)*20)/20,true)})});

/* ---------- 齒輪與外觀 ---------- */
const gear=document.getElementById("gear");
document.getElementById("gearBtn").onclick=e=>{e.stopPropagation();gear.classList.toggle("open")};
document.addEventListener("click",e=>{if(!gear.contains(e.target))gear.classList.remove("open")});
let theme="auto";
function setTheme(v,save){
  theme=["light","dark"].includes(v)?v:"auto";
  if(theme==="auto")document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme",theme);
  document.querySelectorAll("#theme button").forEach(b=>b.classList.toggle("on",b.dataset.v===theme));
  if(cur)drawGraph(cur);
  if(save)post({op:"ui",theme});
}
document.querySelectorAll("#theme button").forEach(b=>b.onclick=()=>setTheme(b.dataset.v,true));

/* ---------- 卡片版面：順序、寬（欄數）、高（列數）、收合 ---------- */
const DEF=[{id:"tasks",w:1,h:8},{id:"pomo",w:1,h:8},{id:"ideas",w:3,h:14},{id:"log",w:1,h:11}];
const imgDefs=()=>((cur&&cur.images)||[]).map(g=>({id:"img-"+g.id,w:2,h:10}));
const grid=document.getElementById("grid");
let layout=DEF.map(x=>({...x,c:false})),layoutKey="";
function cols(){return +getComputedStyle(grid).getPropertyValue("--cols")||2}
function fitCols(){
  const n=Math.max(1,Math.min(4,Math.floor(grid.clientWidth/(16*16*scale))));
  grid.style.setProperty("--cols",n);
}
function mergeLayout(L){
  const out=[],seen=new Set();
  const ALL=DEF.concat(imgDefs());
  (L||[]).forEach(x=>{const d=ALL.find(z=>z.id===x.id);if(d&&!seen.has(x.id)){seen.add(x.id);out.push({id:x.id,w:+x.w||d.w,h:+x.h||d.h,c:!!x.c})}});
  ALL.forEach(d=>{if(!seen.has(d.id))out.push({...d,c:false})});
  return out;
}
function applyLayout(){
  const n=cols();
  const want=layout.map(x=>"w-"+x.id).filter(i=>document.getElementById(i)),have=[...grid.children].map(e=>e.id);
  const reorder=want.join()!==have.join();
  layout.forEach(x=>{
    const el=document.getElementById("w-"+x.id);
    if(!el)return;
    if(reorder)grid.appendChild(el);
    el.style.gridColumn="span "+Math.min(x.w,n);
    el.style.gridRow="span "+(x.c?1:x.h);
    el.classList.toggle("col",x.c&&!el.classList.contains("full"));
    el.querySelector(".size").textContent=x.w+" × "+x.h;
  });
}
function saveLayout(){layoutKey=JSON.stringify(layout);post({op:"layout",layout})}
document.getElementById("resetLayout").onclick=()=>{layout=mergeLayout(null);applyLayout();saveLayout();gear.classList.remove("open")};
new ResizeObserver(()=>{fitCols();applyLayout()}).observe(grid);

grid.addEventListener("click",e=>{
  const f=e.target.closest(".fs");
  if(f){setFull(f.closest(".w"));return}
  const rl=e.target.closest(".rl");
  if(rl){reloadFrame(rl.closest(".w").querySelector("iframe"));return}
  const del=e.target.closest(".imgdel");
  if(del){const id=del.closest(".w").id.slice(6);ask("移除這張卡？（檔案仍保留在 media 資料夾）",{ok:"移除"}).then(y=>y&&post({op:"imgdel",id}));return}
  const t=e.target.closest(".tg,.wt");if(!t||t.closest(".w.full")||e.target.closest("input"))return;
  const el=t.closest(".w"),x=layout.find(z=>"w-"+z.id===el.id);
  const fold=()=>{wrFlip(()=>{x.c=!x.c;applyLayout()},el);saveLayout();if(!x.c&&cur){renderIdeas(cur);drawGraph(cur)}};   // wrFlip：收合／展開的滑動（js/icons.js）
  clearTimeout(foldT);
  if(t.classList.contains("tg"))fold();
  else if(e.detail===1)foldT=setTimeout(fold,280);   // 點標題也能收合；雙擊則改標題
});
let foldT=0;
/* ---------- 雙擊標題改名：Enter 存、Esc 取消、點別處也存；清空＝還原預設 ---------- */
document.addEventListener("dblclick",e=>{
  const t=e.target.closest(".tt");if(!t||t.querySelector("input"))return;
  e.preventDefault();e.stopPropagation();clearTimeout(foldT);
  const old=t.textContent,inp=document.createElement("input");
  inp.className="ttin";inp.value=old;inp.size=Math.max(6,old.length+2);
  t.textContent="";t.appendChild(inp);inp.focus();inp.select();
  let done=false;
  const fin=save=>{if(done)return;done=true;const v=inp.value.trim();
    t.textContent=save&&v?v:(save&&!v&&t.dataset.def?t.dataset.def:old);
    if(save&&v!==old)post({op:"rename",id:t.dataset.card,text:v});};
  inp.addEventListener("keydown",ev=>{ev.stopPropagation();if(ev.key==="Enter")fin(true);else if(ev.key==="Escape")fin(false)});
  inp.addEventListener("blur",()=>fin(true));
  ["pointerdown","click","dblclick"].forEach(n=>inp.addEventListener(n,ev=>ev.stopPropagation()));
},true);
/* 拖曳 ⠿ 換位置 */
grid.addEventListener("pointerdown",e=>{
  const g=e.target.closest(".grip"),r=e.target.closest(".rz");
  if(!g&&!r)return;
  e.preventDefault();busy=true;
  const el=e.target.closest(".w"),x=layout.find(z=>"w-"+z.id===el.id);
  /* 拖曳中鎖住頁面高度，卡片變矮時捲軸不會跳；靠近視窗底邊自動往下捲 */
  grid.style.minHeight=grid.offsetHeight+"px";
  const edge=ev=>{if(ev.clientY>innerHeight-50)scrollBy(0,18);else if(ev.clientY<90)scrollBy(0,-18)};
  /* 放開後：頁面至少保留到目前畫面底部，畫面不會往上縮；重新整理才恢復自然高度 */
  const unlock=()=>{grid.style.minHeight=Math.round(scrollY+innerHeight-grid.offsetTop)+"px"};
  if(g){
    el.classList.add("moving");
    // 防閃爍：大小不同的卡交換後，游標常又落在剛換過的那張上 → 來回互換。
    // 所以剛換過的那張要等游標離開它才能再換，而且兩次交換至少隔 200 毫秒。
    let last=null,lastT=0;
    const mv=ev=>{
      edge(ev);
      const over=document.elementsFromPoint(ev.clientX,ev.clientY).find(z=>z.classList&&z.classList.contains("w")&&z!==el);
      if(over!==last&&last&&over!==null)last=null;
      if(!over){last=null;return}
      if(over===last||performance.now()-lastT<200)return;
      const ox=layout.find(z=>"w-"+z.id===over.id),i=layout.indexOf(x),j=layout.indexOf(ox);
      if(!ox||i===j)return;
      layout.splice(i,1);layout.splice(j,0,x);applyLayout();
      last=over;lastT=performance.now();
    };
    const up=()=>{removeEventListener("pointermove",mv);removeEventListener("pointerup",up);el.classList.remove("moving");busy=false;unlock();saveLayout()};
    addEventListener("pointermove",mv);addEventListener("pointerup",up);
  }else{
    el.classList.add("resizing");
    const gs=getComputedStyle(grid);
    const gap=parseFloat(gs.columnGap)||12,unit=parseFloat(gs.gridAutoRows)||40,n=cols();
    const colW=(grid.clientWidth-parseFloat(gs.paddingLeft)*2-gap*(n-1))/n;
    /* 依「拖了多遠」算大小（跟卡片目前在哪無關）：卡片縮小後被補進上方空位也不會來回跳動 */
    const sx=e.clientX,sy=e.clientY+scrollY,w0=x.w,h0=x.h;
    /* 同一排已經滿了還要拉寬：先把同一排的其他卡縮窄（右邊的先、近的先，每張至少留 1 欄），
       讓它們維持並排（R 12-19）；縮到底還不夠才照舊被擠到下一排。拉回來時它們也跟著恢復。 */
    const er=el.getBoundingClientRect(),LW=z=>{const q=layout.find(t=>"w-"+t.id===z.id);return q?Math.min(q.w,n):0};
    const row=[...grid.children].filter(z=>z.classList.contains("w")&&!z.classList.contains("full")&&z.offsetWidth&&Math.abs(z.getBoundingClientRect().top-er.top)<2);
    const free=Math.max(0,n-row.reduce((t,z)=>t+LW(z),0));
    const nbs=row.filter(z=>z!==el).map(z=>({z,l:z.getBoundingClientRect().left,q:layout.find(t=>"w-"+t.id===z.id)})).filter(b=>b.q)
      .sort((a,b)=>((a.l<er.left)-(b.l<er.left))||(a.l<er.left?b.l-a.l:a.l-b.l)).map(b=>({q:b.q,w0:b.q.w,c0:Math.min(b.q.w,n)}));
    const squeeze=nw=>{let need=Math.max(0,(Math.min(nw,n)-Math.min(w0,n))-free),ch=false;
      const can=nbs.reduce((t,b)=>t+b.c0-1,0);if(need>can)need=0;   // 縮不夠：不縮，照舊換排
      nbs.forEach(b=>{const take=Math.min(need,b.c0-1);need-=take;const w=take?b.c0-take:b.w0;if(b.q.w!==w){b.q.w=w;ch=true}});
      return ch};
    const mv=ev=>{
      edge(ev);
      const nw=Math.max(1,Math.min(n,w0+Math.round((ev.clientX-sx)/(colW+gap))));
      const nh=Math.max(2,Math.min(30,h0+Math.round((ev.clientY+scrollY-sy)/(unit+gap))));
      const ch=squeeze(nw);
      if(ch||nw!==x.w||nh!==x.h){x.w=nw;x.h=nh;applyLayout()}
    };
    const up=()=>{removeEventListener("pointermove",mv);removeEventListener("pointerup",up);el.classList.remove("resizing");busy=false;unlock();saveLayout();if(cur){renderIdeas(cur);drawGraph(cur)}};
    addEventListener("pointermove",mv);addEventListener("pointerup",up);
  }
});

/* ---------- 全螢幕（像 YouTube）：Esc 或再按一次離開 ---------- */
function setFull(el){
  const on=!el.classList.contains("full");
  document.querySelectorAll(".w.full").forEach(z=>{z.classList.remove("full");z.querySelector(".fs").innerHTML=icon("max");z.querySelector(".fs").title="全螢幕"});
  if(on){el.classList.add("full");el.classList.remove("col");el.querySelector(".fs").innerHTML=icon("min");el.querySelector(".fs").title="離開全螢幕（Esc）"}
  document.body.classList.toggle("has-full",on);
  if(!on)applyLayout();  /* 離開全螢幕：恢復原本的收合狀態 */
  if(cur){renderIdeas(cur);drawGraph(cur)}
}
document.getElementById("logBtn").onclick=()=>setFull(document.getElementById("w-log"));
addEventListener("keydown",e=>{if(e.key==="Escape"){const el=document.querySelector(".w.full");if(el)setFull(el)}});
