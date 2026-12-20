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
/* 空白排（R 12-19）：版面裡 id 為 br-xxx 的項目。它橫跨整排，後面的卡一律從它下一排開始排。
   從右上角「＋ 新增 → 空白排」加入；拖左邊把手放到某張卡上，就插在那張卡後面（底下）；按 × 刪除。 */
const isBrk=id=>/^br-[a-z0-9]{1,16}$/.test(id);
function brkEl(id){
  let el=document.getElementById("w-"+id);if(el)return el;
  el=document.createElement("section");el.className="w brk";el.id="w-"+id;
  el.innerHTML=`<div class="wh"><span class="grip" title="拖曳：游標在卡片上半部＝插在它上面，下半部＝插在它底下">${icon("grip")}</span><span class="brl">空白排：下面的卡從新的一排開始・按住左邊把手可拖動</span><button class="ib brdel" title="刪除這條空白排（卡片不會被刪）">${icon("x")}</button></div>`;
  grid.appendChild(el);return el;
}
/* 隱藏空白排的把手和 ×（R 12-19）：只是看不到，空白排還在、版面不變；存在這台瀏覽器 */
function setBrkHide(on){if(on)localStorage.setItem("wr.brk.hide","1");else localStorage.removeItem("wr.brk.hide");document.body.classList.toggle("brk-hidden",!!on)}
setBrkHide(localStorage.getItem("wr.brk.hide")==="1");
/* 拖空白排（R 12-19「像 Notion 一樣」）：整條浮起來跟著游標，下面一條藍色瞄準線標出會插在哪張卡底下；
   拖的時候其他卡都不動，放開才真的移動；Esc 或放在離卡片太遠的地方＝取消 */
function dragBrk(e,el,x,edge,unlock){
  const name=c=>{const t=c.querySelector(".tt");return t&&t.textContent.trim()?t.textContent.trim().slice(0,18):"這張卡"};
  const r0=el.getBoundingClientRect(),ox=e.clientX-r0.left,oy=e.clientY-r0.top;
  const gh=document.createElement("div");gh.className="brk-ghost";gh.innerHTML=icon("grip")+"<span>空白排</span>";
  gh.style.width=Math.min(r0.width,420)+"px";gh.style.height=r0.height+"px";
  const aim=document.createElement("div");aim.className="brk-aim";aim.innerHTML="<b></b>";
  document.body.append(gh,aim);el.classList.add("lifted");document.body.classList.add("brk-dragging");
  let tgt=null,at=-1,ev0=e;   // at：放開後空白排在版面裡的位置（不算自己）
  const pick=ev=>{let best=null,bd=1e9;
    [...grid.children].forEach(c=>{if(!c.classList.contains("w")||c.classList.contains("brk")||c.classList.contains("full")||!c.offsetWidth)return;
      const b=c.getBoundingClientRect(),dx=Math.max(b.left-ev.clientX,0,ev.clientX-b.right),dy=Math.max(b.top-ev.clientY,0,ev.clientY-b.bottom),d=Math.hypot(dx,dy);
      if(d<bd){bd=d;best=c}});
    return bd<90?best:null};
  const draw=()=>{const ev=ev0;
    gh.style.left=(ev.clientX-Math.min(ox,60))+"px";gh.style.top=(ev.clientY-oy)+"px";
    tgt=pick(ev);
    if(!tgt){at=-1;aim.style.display="none";gh.classList.remove("ok");return}
    /* 像 Notion：游標在卡片上半部＝插在它上面，下半部＝插在它底下；第一張卡的上半部＝放在最上面 */
    const tb=tgt.getBoundingClientRect(),above=ev.clientY<tb.top+tb.height/2;
    const L=layout.filter(z=>z!==x),i=L.findIndex(z=>"w-"+z.id===tgt.id);at=above?i:i+1;
    const cs=getComputedStyle(grid),gr=grid.getBoundingClientRect(),pl=parseFloat(cs.paddingLeft)||0,pr=parseFloat(cs.paddingRight)||0,gap=parseFloat(cs.rowGap)||0;
    let y=null;   // 線畫在「排在它前面的卡」最低的底邊下面；前面沒有卡＝最上面那張卡的頂邊上面
    L.slice(0,at).forEach(z=>{const c=document.getElementById("w-"+z.id);if(c&&!isBrk(z.id)&&c.offsetWidth&&!c.classList.contains("full")){const b=c.getBoundingClientRect().bottom;if(y===null||b>y)y=b}});
    if(y===null){let t=tb.top;L.forEach(z=>{const c=document.getElementById("w-"+z.id);if(c&&c.offsetWidth&&!isBrk(z.id))t=Math.min(t,c.getBoundingClientRect().top)});y=t-gap}
    aim.style.display="block";aim.style.left=(gr.left+pl)+"px";aim.style.width=(gr.width-pl-pr)+"px";aim.style.top=(y+gap/2-1.5)+"px";
    aim.querySelector("b").textContent=at===0?"放在最上面":above?"插在「"+name(tgt)+"」上面":"插在「"+name(tgt)+"」底下";gh.classList.add("ok")};
  const mv=ev=>{ev0=ev;edge(ev);draw()};
  const end=drop=>{removeEventListener("pointermove",mv);removeEventListener("pointerup",up);removeEventListener("keydown",key,true);removeEventListener("scroll",draw);
    gh.remove();aim.remove();el.classList.remove("lifted");document.body.classList.remove("brk-dragging");busy=false;unlock();
    if(!drop||!tgt||at<0)return;
    const L=layout.filter(z=>z!==x);
    L.splice(Math.min(at,L.length),0,x);if(L.every((z,k)=>z===layout[k]))return;
    wrFlip(()=>{layout=L;applyLayout()},el);saveLayout();
    el.classList.remove("hl");void el.offsetWidth;el.classList.add("hl")};
  const up=()=>end(true),key=ev=>{if(ev.key==="Escape"){ev.preventDefault();end(false)}};
  addEventListener("pointermove",mv);addEventListener("pointerup",up);addEventListener("keydown",key,true);addEventListener("scroll",draw,{passive:true});
  draw();
}
/* 自由擺放的拖曳：卡片浮起來跟著游標，原地出現藍色虛線框＝放開後的位置；被蓋到的卡往下讓，拖走了又回來；Esc 取消 */
function dragFree(e,el,x,edge,unlock){
  const S=layout.map(z=>[z,z.col,z.row]),restore=()=>S.forEach(([z,c,r])=>{z.col=c;z.row=r});
  const r0=el.getBoundingClientRect(),gx=e.clientX-r0.left,gy=e.clientY-r0.top;
  const slot=document.createElement("div");slot.className="fp-slot";grid.appendChild(slot);
  el.classList.add("fdrag");document.body.classList.add("brk-dragging");freeFixed=x.id;
  let ev0=e,cell="";
  const follow=()=>{const dl=ev0.clientX-gx,dt=ev0.clientY-gy;el.style.transform="";const b=el.getBoundingClientRect();el.style.transform=`translate(${dl-b.left}px,${dt-b.top}px)`};
  const draw=()=>{
    const gs=getComputedStyle(grid),n=cols(),gap=parseFloat(gs.columnGap)||12,rg=parseFloat(gs.rowGap)||12,unit=parseFloat(gs.gridAutoRows)||40;
    const pl=parseFloat(gs.paddingLeft)||0,pt=parseFloat(gs.paddingTop)||0,gr=grid.getBoundingClientRect(),colW=(grid.clientWidth-pl*2-gap*(n-1))/n;
    const w=isBrk(x.id)?n:Math.min(x.w,n);
    const col=Math.max(1,Math.min(n-w+1,Math.round((ev0.clientX-gx-gr.left-pl)/(colW+gap))+1));
    const row=Math.max(1,Math.round((ev0.clientY-gy-gr.top-pt)/(unit+rg))+1);
    if(col+","+row!==cell){cell=col+","+row;
      wrFlip(()=>{restore();x.col=col;x.row=row;applyLayout(x.id)},el);
      slot.style.gridColumn=el.style.gridColumn;slot.style.gridRow=el.style.gridRow}
    follow()};
  const mv=ev=>{ev0=ev;edge(ev);draw()};
  const end=drop=>{removeEventListener("pointermove",mv);removeEventListener("pointerup",up);removeEventListener("keydown",key,true);removeEventListener("scroll",draw);
    slot.remove();el.classList.remove("fdrag");el.style.transform="";document.body.classList.remove("brk-dragging");busy=false;freeFixed=null;
    if(drop){freeCommit()}else{restore();applyLayout()}
    unlock();saveLayout()};
  const up=()=>end(true),key=ev=>{if(ev.key==="Escape"){ev.preventDefault();end(false)}};
  addEventListener("pointermove",mv);addEventListener("pointerup",up);addEventListener("keydown",key,true);addEventListener("scroll",draw,{passive:true});
  draw();
}
function addBreak(){
  if(document.body.classList.contains("brk-hidden")){setBrkHide(false);toast("已關掉「隱藏」，新的空白排才看得到、拖得動")}
  /* 插在畫面上最上面那張看得到的卡後面，馬上就看得到；之後拖曳換位置 */
  const hd=document.querySelector("header"),top=hd?hd.getBoundingClientRect().bottom:0;
  const vis=layout.filter(x=>!isBrk(x.id)).map(x=>[x,document.getElementById("w-"+x.id)]).filter(([x,e])=>e&&e.offsetWidth&&e.getBoundingClientRect().bottom>top+8);
  const id="br-"+Date.now().toString(36).slice(-6)+Math.random().toString(36).slice(2,5);
  const at=vis.length?layout.indexOf(vis[0][0])+1:0;
  layout.splice(at,0,{id,w:1,h:1,c:false});applyLayout();saveLayout();
  const el=document.getElementById("w-"+id);
  if(el){el.scrollIntoView({block:"nearest",behavior:"smooth"});el.classList.remove("hl");void el.offsetWidth;el.classList.add("hl")}
  toast("已加入空白排：按住左邊把手拖，藍線指到哪裡就放在哪裡（也能放最上面）");
}
function mergeLayout(L){
  const out=[],seen=new Set();
  const ALL=DEF.concat(imgDefs());
  const pos=x=>+x.row>0&&+x.col>0?{col:+x.col,row:+x.row}:{};   // 自由擺放的格子位置
  (L||[]).forEach(x=>{if(isBrk(x.id)&&!seen.has(x.id)){seen.add(x.id);out.push({id:x.id,w:1,h:1,c:false,...pos(x)});return}
    const d=ALL.find(z=>z.id===x.id);if(d&&!seen.has(x.id)){seen.add(x.id);out.push({id:x.id,w:+x.w||d.w,h:+x.h||d.h,c:!!x.c,...pos(x)})}});
  ALL.forEach(d=>{if(!seen.has(d.id))out.push({...d,c:false})});
  return out;
}
/* ---------- 自由擺放（R 12-19）：卡片放在哪一格就停在哪一格，空白會留著；
   只有被蓋到的卡會被往下推（不會自己往上補空位）。開關在齒輪 → 版面，所有專案共用。 ---------- */
let freeMode=false,lastP=new Map(),freeFixed=null;   // freeFixed：拖曳／拉大小中的那張卡優先佔位（版面因其他原因重畫時也一樣）
function freePlace(n,fixedId){
  const items=layout.filter(z=>{const e=document.getElementById("w-"+z.id);return e&&!e.classList.contains("full")});
  const box=z=>isBrk(z.id)?{w:n,h:1}:{w:Math.min(z.w,n),h:z.c?1:z.h};
  const has=items.filter(z=>z.row).sort((a,b)=>(a.id===fixedId?-1:b.id===fixedId?1:0)||a.row-b.row||a.col-b.col);
  const placed=[],P=new Map();
  has.concat(items.filter(z=>!z.row)).forEach(z=>{const {w,h}=box(z);
    let col=z.row?Math.max(1,Math.min(z.col||1,n-w+1)):1,row=z.row||placed.reduce((m,p)=>Math.max(m,p.row+p.h),1),hit;
    while((hit=placed.filter(p=>p.col<col+w&&col<p.col+p.w&&p.row<row+h&&row<p.row+p.h)).length)row=Math.max(...hit.map(p=>p.row+p.h));
    const r={col,row,w,h};placed.push(r);P.set(z.id,r)});
  return P;
}
function freeCommit(){layout.forEach(z=>{const p=lastP.get(z.id);if(p){z.col=p.col;z.row=p.row}})}
/* 從目前畫面上的位置記下每張卡的格子（打開自由擺放、還原預設時用），畫面不會跳 */
function freeSnapFromDom(){
  const was=freeMode;freeMode=false;applyLayout();
  const gs=getComputedStyle(grid),n=cols(),gap=parseFloat(gs.columnGap)||12,rg=parseFloat(gs.rowGap)||12,unit=parseFloat(gs.gridAutoRows)||40;
  const pl=parseFloat(gs.paddingLeft)||0,pt=parseFloat(gs.paddingTop)||0,colW=(grid.clientWidth-pl*2-gap*(n-1))/n;
  layout.forEach(z=>{const e=document.getElementById("w-"+z.id);if(!e||!e.offsetWidth)return;
    z.col=Math.max(1,Math.round((e.offsetLeft-grid.offsetLeft-pl)/(colW+gap))+1);z.row=Math.max(1,Math.round((e.offsetTop-grid.offsetTop-pt)/(unit+rg))+1)});
  freeMode=was;
}
function syncFreeUI(){const c=document.getElementById("freeMode");if(c)c.checked=freeMode;document.body.classList.toggle("free-mode",freeMode)}
function setFree(on){
  if(on===freeMode)return;
  if(on){freeSnapFromDom();freeMode=true;applyLayout();freeCommit()}
  else{freeMode=false;layout.sort((a,b)=>(a.row||1e9)-(b.row||1e9)||(a.col||0)-(b.col||0));applyLayout()}   // 關掉：照目前上下左右的位置排回自動順序
  syncFreeUI();saveLayout();post({op:"ui",free:on});
  toast(on?"自由擺放：卡片放哪格就停哪格，空白會留著":"已回到自動排列：卡片會往上補空位");
}
function applyLayout(fixedId){
  const n=cols();
  layout.forEach(x=>{if(isBrk(x.id))brkEl(x.id)});
  [...grid.querySelectorAll(":scope > .brk")].forEach(e=>{if(!layout.some(x=>"w-"+x.id===e.id))e.remove()});
  const want=layout.map(x=>"w-"+x.id).filter(i=>document.getElementById(i)),have=[...grid.children].filter(e=>e.classList.contains("w")).map(e=>e.id);
  if(freeMode)lastP=freePlace(n,fixedId||freeFixed);
  const reorder=want.join()!==have.join();
  layout.forEach(x=>{
    const el=document.getElementById("w-"+x.id);
    if(!el)return;
    if(reorder)grid.appendChild(el);
    const p=freeMode&&lastP.get(x.id);
    if(isBrk(x.id)){el.style.gridColumn="1 / -1";el.style.gridRow=p?p.row+" / span 1":"span 1";return}
    el.style.gridColumn=p?p.col+" / span "+p.w:"span "+Math.min(x.w,n);
    el.style.gridRow=p?p.row+" / span "+p.h:"span "+(x.c?1:x.h);
    el.classList.toggle("col",x.c&&!el.classList.contains("full"));
    el.querySelector(".size").textContent=x.w+" × "+x.h;
  });
}
function saveLayout(){if(cols()<2){narrowTip();return}layoutKey=JSON.stringify(layout);post({op:"layout",layout,cols:cols()})}   // 一欄的窄畫面不存排版，免得蓋掉電腦的
let narrowTold=false;function narrowTip(){if(!narrowTold){narrowTold=true;toast("畫面太窄（只有一欄）：卡片排版請在電腦上調整")}}
document.getElementById("resetLayout").onclick=()=>{layout=mergeLayout(null);if(freeMode){freeSnapFromDom();applyLayout();freeCommit()}else applyLayout();saveLayout();gear.classList.remove("open")};
document.getElementById("freeMode").addEventListener("change",e=>setFree(e.target.checked));
document.getElementById("wrVer").textContent="v"+WR_VERSION;
new ResizeObserver(()=>{fitCols();applyLayout()}).observe(grid);

grid.addEventListener("click",e=>{
  const f=e.target.closest(".fs");
  if(f){setFull(f.closest(".w"));return}
  const rl=e.target.closest(".rl");
  if(rl){reloadFrame(rl.closest(".w").querySelector("iframe"));return}
  const bd=e.target.closest(".brdel");
  if(bd){const id=bd.closest(".w").id.slice(2);wrFlip(()=>{layout=layout.filter(z=>z.id!==id);applyLayout()},grid.querySelector(":scope > .w:not(.brk)"));saveLayout();return}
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
  if(cols()<2){narrowTip();return}   // 手機只有一欄：不拖、不拉大小（R 12-20：手機滑一下，電腦的排版全變成一欄）
  e.preventDefault();busy=true;
  const el=e.target.closest(".w"),x=layout.find(z=>"w-"+z.id===el.id);
  /* 拖曳中鎖住頁面高度，卡片變矮時捲軸不會跳；靠近視窗底邊自動往下捲 */
  grid.style.minHeight=grid.offsetHeight+"px";
  const edge=ev=>{if(ev.clientY>innerHeight-50)scrollBy(0,18);else if(ev.clientY<90)scrollBy(0,-18)};
  /* 放開後：頁面至少保留到目前畫面底部，畫面不會往上縮；重新整理才恢復自然高度 */
  const unlock=()=>{grid.style.minHeight=Math.round(scrollY+innerHeight-grid.offsetTop)+"px"};
  if(g&&freeMode){dragFree(e,el,x,edge,unlock);return}
  if(g&&el.classList.contains("brk")){dragBrk(e,el,x,edge,unlock);return}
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
    const sx=e.clientX,sy=e.clientY+scrollY,w0=x.w,h0=x.h,S=layout.map(z=>[z,z.col,z.row]);if(freeMode)freeFixed=x.id;
    /* 同一排已經滿了還要拉寬：先把同一排的其他卡縮窄（右邊的先、近的先，每張至少留 1 欄），
       讓它們維持並排（R 12-19）；縮到底還不夠才照舊被擠到下一排。拉回來時它們也跟著恢復。 */
    const er=el.getBoundingClientRect(),LW=z=>{const q=layout.find(t=>"w-"+t.id===z.id);return q?Math.min(q.w,n):0};
    const row=[...grid.children].filter(z=>z.classList.contains("w")&&!z.classList.contains("full")&&!z.classList.contains("brk")&&z.offsetWidth&&Math.abs(z.getBoundingClientRect().top-er.top)<2);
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
      const ch=freeMode?false:squeeze(nw);   // 自由擺放：不縮旁邊的卡，被蓋到的往下推
      if(ch||nw!==x.w||nh!==x.h){x.w=nw;x.h=nh;if(freeMode){S.forEach(([z,c,r])=>{z.col=c;z.row=r});applyLayout(x.id)}else applyLayout()}
    };
    const up=()=>{removeEventListener("pointermove",mv);removeEventListener("pointerup",up);el.classList.remove("resizing");busy=false;freeFixed=null;unlock();if(freeMode)freeCommit();saveLayout();if(cur){renderIdeas(cur);drawGraph(cur)}};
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
