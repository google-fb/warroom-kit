/* 戰情室：圖片／HTML／Markdown 卡、番茄鐘、流程圖繪製。
   載入順序見 index.html；各檔共用全域變數，順序不能亂。 */
/* ---------- 圖片卡：齒輪左邊 ＋ 上傳，或 Claude 用 wr image ---------- */
const imgFile=document.getElementById("imgFile");
document.getElementById("addBtn").onclick=e=>{e.stopPropagation();addMenu.classList.contains("open")?addMenu.classList.remove("open"):openAdd(e.currentTarget,false)};
document.getElementById("addCImg").onclick=e=>{e.stopPropagation();openAdd(e.currentTarget,true)};
imgFile.onchange=async()=>{
  const f=imgFile.files[0];imgFile.value="";if(!f)return;
  const t=await ask("標題：",{input:f.name.replace(/\.[^.]+$/,"")});if(t===null)return;
  const r=await fetch(`/api/upload?b=${encodeURIComponent(BID)}&to=${addTo}&name=${encodeURIComponent(f.name)}&title=${encodeURIComponent(t)}`,{method:"POST",body:f});
  if(!r.ok)toast("上傳失敗："+await r.text());
};
function syncImages(s){
  const G=s.images||[],keep=new Set(G.map(g=>"w-img-"+g.id));
  document.querySelectorAll('section[id^="w-img-"]').forEach(el=>{if(!keep.has(el.id))el.remove()});
  G.forEach(g=>{
    let el=document.getElementById("w-img-"+g.id);
    const isH=g.type==="html",isM=g.type==="md";
    if(el&&el.dataset.type!==(isH?"html":isM?"md":"img")){el.remove();el=null}
    if(!el&&isM){
      el=document.createElement("section");el.className="w";el.id="w-img-"+g.id;el.dataset.type="md";
      el.innerHTML=`<div class="wh"><span class="grip" title="拖曳換位置">${icon("grip")}</span><h2 class="wt">${icon("file")} <span class="tt"></span></h2><button class="ib mdpen" title="編輯（也可以雙擊內容）">${icon("pencil")}</button><button class="ib imgdel" title="從頁面移除這張卡">${icon("x")}</button><button class="fs" title="全螢幕">${icon("max")}</button><button class="tg" title="收合／展開">${icon("chevD")}</button></div>
        <div class="wb mdwrap">${mdBoxHTML("page:"+g.id)}</div><span class="size"></span><span class="rz" title="拖曳改大小"></span>`;
      grid.appendChild(el);
    }
    if(!el&&isH){
      el=document.createElement("section");el.className="w";el.id="w-img-"+g.id;el.dataset.type="html";
      el.innerHTML=`<div class="wh"><span class="grip" title="拖曳換位置">${icon("grip")}</span><h2 class="wt">${icon("web")} <span class="tt"></span></h2><button class="ib rl" title="重新載入">${icon("refresh")}</button><button class="ib imgdel" title="從頁面移除這張卡">${icon("x")}</button><button class="fs" title="全螢幕">${icon("max")}</button><button class="tg" title="收合／展開">${icon("chevD")}</button></div>
        <div class="wb ifwrap">${frameHTML(g.src,g.title)}</div><span class="size"></span><span class="rz" title="拖曳改大小"></span>`;
      grid.appendChild(el);
    }
    if(!el){
      el=document.createElement("section");el.className="w";el.id="w-img-"+g.id;el.dataset.type="img";
      el.innerHTML=`<div class="wh"><span class="grip" title="拖曳換位置">${icon("grip")}</span><h2 class="wt">${icon(g.sketch?"pencil":"image")} <span class="tt"></span></h2>${g.sketch?sketchPenHTML("page",g.id):""}<button class="ib imgdel" title="從頁面移除這張卡">${icon("x")}</button><button class="fs" title="全螢幕">${icon("max")}</button><button class="tg" title="收合／展開">${icon("chevD")}</button></div>
        <div class="wb vpwrap"><div class="vp"><div class="pzl"><img alt=""></div><button class="vinfo" type="button" aria-label="操作說明" data-tip="左鍵或中鍵拖曳：移動圖片
Ctrl＋滾輪：縮放
右下角 ＋／－／⟲：放大、縮小、回預設大小
雙擊圖片：還原
雙擊標題：改名">${icon("info")}</button>${VCTL()}</div></div><span class="size"></span><span class="rz" title="拖曳改大小"></span>`;
      grid.appendChild(el);attachViewer(el.querySelector(".vp"));
    }
    const tt=el.querySelector(".tt");tt.dataset.card="img-"+g.id;if(!tt.querySelector("input"))tt.textContent=g.title;
    if(isM){mdPaintBox(el.querySelector(".mdbox"),g.md);return}
    if(isH){const fr=el.querySelector("iframe");if(fr.dataset.src!==g.src){fr.dataset.src=g.src;fr.setAttribute("src",embSrc(g.src))}return}
    const im=el.querySelector("img"),want=sketchSrc(g);if(im.getAttribute("src")!==want){im.src=want;im.alt=g.title}   // 手繪圖檔改了，網址跟著變
  });
}

/* ---------- Markdown 卡（頁面 images type=md）／畫布元素（ideas kind=md）：內容存在專案資料 ----------
   ref＝"page:g3" 或 "canvas:c5"；.mdbox[data-mdref] 包住顯示區 .mdb 與編輯區 .mded（全螢幕的放大版也用同一個 ref） */
const MD_MAX=200*1024;
function mdBoxHTML(ref){return `<div class="mdbox" data-mdref="${esc(ref)}"><div class="mdb md"></div></div>`}
function mdItem(ref){const i=ref.indexOf(":"),w=ref.slice(0,i),id=ref.slice(i+1);
  return w==="page"?((cur&&cur.images)||[]).find(g=>g.id===id&&g.type==="md"):((cur&&cur.ideas)||[]).find(d=>d.id===id&&d.kind==="md")}
const mdId=ref=>ref.slice(ref.indexOf(":")+1);
function mdHTML(md){return md&&md.trim()?mdRender(md):`<p class="muted">（空白）按右上角 ${icon("pencil")}，或雙擊這裡開始寫。</p>`}
/* 只在內容變了才重畫（保留捲動位置）；編輯中不動 */
function mdPaintBox(box,md,force){if(!box||box.classList.contains("editing"))return;const b=box.querySelector(".mdb");
  if(!force&&b._md===(md||""))return;const top=b.scrollTop;b._md=md||"";b.innerHTML=mdHTML(md);b.scrollTop=top}
function mdRefresh(ref){const it=mdItem(ref);if(!it)return;
  document.querySelectorAll(".mdbox[data-mdref]").forEach(x=>{if(x.dataset.mdref===ref)mdPaintBox(x,it.md,true)})}
function mdEdit(box){
  if(!box||box.classList.contains("editing"))return;
  const it=mdItem(box.dataset.mdref);if(!it)return toast("找不到這張 Markdown 卡（可能已被移除）");
  box.classList.add("editing");
  const ed=document.createElement("div");ed.className="mded";
  ed.innerHTML=`<textarea spellcheck="false" aria-label="Markdown 內容" placeholder="# 標題&#10;- [ ] 待辦&#10;**粗體**、[連結](https://…)、| 表格 |"></textarea><div class="mdeb"><span class="mdhint">可右鍵貼上；⌘／Ctrl＋Enter 也是完成</span><button type="button" class="mdcancel">取消</button><button type="button" class="mdok">完成</button></div>`;
  const ta=ed.querySelector("textarea");ta.value=it.md||"";ta._orig=ta.value;box.appendChild(ed);
  ta.addEventListener("keydown",e=>{if(e.key==="Escape")e.stopPropagation();   // Esc 不要關掉全螢幕（改到一半會不見）
    else if(e.key==="Enter"&&(e.metaKey||e.ctrlKey)){e.preventDefault();mdSave(box)}});
  ["pointerdown","dblclick"].forEach(n=>ed.addEventListener(n,e=>e.stopPropagation()));
  setTimeout(()=>{ta.focus();ta.setSelectionRange(0,0);ta.scrollTop=0},40);   // 等按鈕的點擊結束再把游標放進去
}
function mdClose(box){const ed=box.querySelector(".mded");if(ed)ed.remove();box.classList.remove("editing")}
async function mdSave(box){
  const ta=box.querySelector(".mded textarea");if(!ta||box._saving)return;
  const ref=box.dataset.mdref,v=ta.value;
  if(new Blob([v]).size>MD_MAX)return toast("內容超過 200 KB，請刪短一點");
  if(v===ta._orig){mdClose(box);mdRefresh(ref);return}
  box._saving=true;
  try{const r=await post({op:"md",act:"set",id:mdId(ref),md:v});
    if(!r.ok)return toast("存檔失敗："+await r.text());   // 失敗：編輯區留著，內容不會不見
    const it=mdItem(ref);if(it)it.md=v.replace(/\r\n?/g,"\n");
    mdClose(box);mdRefresh(ref);
  }catch(e){toast("存檔失敗："+e.message)}finally{box._saving=false}
}
async function mdCancel(box){const ta=box.querySelector(".mded textarea");
  if(ta&&ta.value!==ta._orig&&!await ask("放棄這次的修改？",{ok:"放棄"}))return;
  mdClose(box);mdRefresh(box.dataset.mdref)}
/* 新增後自動打開編輯區（等伺服器推送新卡過來） */
function mdOpenWhenReady(ref,n=0){
  const box=[...document.querySelectorAll(".mdbox[data-mdref]")].find(x=>x.dataset.mdref===ref&&!x.closest("#ov"));
  if(!box){if(n<40)setTimeout(()=>mdOpenWhenReady(ref,n+1),100);return}
  mdEdit(box);
  if(ref.startsWith("page:"))box.closest(".w").scrollIntoView({behavior:"smooth",block:"center"});
  else{const r=box.getBoundingClientRect(),v=cvVp.getBoundingClientRect();
    if(r.top>v.bottom||r.bottom<v.top||r.left>v.right||r.right<v.left)toast("已放到畫布下方：在空白處拖曳就能移過去")}
}
document.addEventListener("click",e=>{
  const pen=e.target.closest(".mdpen");
  if(pen){e.stopPropagation();const host=pen.closest(".idea,.w,#ov");mdEdit(host&&host.querySelector(".mdbox"));return}
  const ok=e.target.closest(".mdok"),no=e.target.closest(".mdcancel");
  if(ok||no){e.stopPropagation();const box=(ok||no).closest(".mdbox");ok?mdSave(box):mdCancel(box);return}
  const ck=e.target.closest(".mdck");
  if(ck){   // 待辦勾選框：改原文那一行的 [ ]／[x]，馬上存
    e.stopPropagation();const box=ck.closest(".mdbox");if(!box)return;
    const ref=box.dataset.mdref,it=mdItem(ref);if(!it){e.preventDefault();return}
    const old=it.md||"",nu=mdToggle(old,+ck.dataset.ln);if(nu===old){e.preventDefault();return}
    it.md=nu;mdRefresh(ref);
    post({op:"md",act:"set",id:mdId(ref),md:nu}).then(async r=>{if(!r.ok){it.md=old;mdRefresh(ref);toast("勾選沒有存到："+await r.text())}});
  }
},true);
document.addEventListener("dblclick",e=>{   // 雙擊內容＝編輯（連結、勾選框除外）
  const b=e.target.closest(".mdb");if(!b||e.target.closest("a,.mdck"))return;
  e.preventDefault();e.stopPropagation();const sel=getSelection();if(sel)sel.removeAllRanges();mdEdit(b.closest(".mdbox"));
});
/* 頁面上的 Markdown 卡：移除時講清楚內容會一起移除（圖片／HTML 卡的檔案還在 media，這種沒有） */
grid.addEventListener("click",e=>{const d=e.target.closest(".imgdel"),w=d&&d.closest(".w");if(!w||w.dataset.type!=="md")return;
  e.stopPropagation();ask("移除這張 Markdown 卡？內容會一起移除。",{ok:"移除"}).then(y=>y&&post({op:"imgdel",id:w.id.slice(6)}))},true);

/* ---------- 番茄鐘 ---------- */
let pmFired=0,actx=null;
function pomoState(){const p=(cur&&cur.pomo)||{};return {mode:p.mode||"focus",focusMin:p.focusMin||25,breakMin:p.breakMin||5,running:!!p.running,endsAt:p.endsAt||0,left:p.left??1500,task:p.task||""}}
function beep(){try{actx=actx||new AudioContext();[0,.35,.7].forEach(t=>{const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=880;o.connect(g);g.connect(actx.destination);
  g.gain.setValueAtTime(.25,actx.currentTime+t);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+t+.3);o.start(actx.currentTime+t);o.stop(actx.currentTime+t+.3)})}catch(e){}}
const mmss=v=>{v=Math.max(0,Math.ceil(v));return String(Math.floor(v/60)).padStart(2,"0")+":"+String(v%60).padStart(2,"0")};
function pomoTick(){
  if(!cur)return;const p=pomoState(),dur=(p.mode==="focus"?p.focusMin:p.breakMin)*60;
  const left=p.running?p.endsAt-Date.now()/1000:p.left;
  document.getElementById("pmTime").textContent=mmss(left);
  document.getElementById("pmBar").style.width=Math.min(100,Math.max(0,(1-left/dur)*100))+"%";
  const pill=document.getElementById("pmPill");
  pill.classList.toggle("on",p.running||left<dur);
  const pk=p.mode+(p.running?"1":"0");   // 圖示只在模式／暫停改變時重畫，每 0.5 秒只換數字
  if(pill.dataset.k!==pk){pill.dataset.k=pk;pill.innerHTML=icon(p.mode==="focus"?"timer":"coffee")+`<span class="pmt"></span>`+(p.running?"":icon("pause","pmp"))}
  pill.querySelector(".pmt").textContent=mmss(left);
  document.title=(p.running?(p.mode==="focus"?"🍅 ":"☕ ")+mmss(left)+"｜":"")+(cur.title||"戰情室");
  if(p.running&&left<=0&&pmFired!==p.endsAt){pmFired=p.endsAt;beep()}
}
setInterval(pomoTick,500);
function renderPomo(s){
  const p=pomoState(),T=s.tasks||[];
  const mode=document.getElementById("pmMode");mode.textContent=p.mode==="focus"?"專注 "+p.focusMin+" 分":"休息 "+p.breakMin+" 分";mode.classList.toggle("break",p.mode!=="focus");
  const go=document.getElementById("pmGo"),gk=p.running?"pause":"play";if(go.dataset.k!==gk){go.dataset.k=gk;go.innerHTML=icon(gk)+(p.running?" 暫停":" 開始")}
  const sel=document.getElementById("pmTask");
  if(document.activeElement!==sel){
    const opts=T.filter(t=>t.status!=="done"||t.id===p.task);
    sel.innerHTML='<option value="">（不指定任務）</option>'+opts.map(t=>`<option value="${esc(t.id)}" ${t.id===p.task?"selected":""}>${t.who==="R"?"［R］":""}${esc(t.text)}</option>`).join("");
  }
  const L=s.pomoLog||[],d0=new Date(),ds=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  const today=ds(d0),TL=L.filter(x=>x.date===today),mins=TL.reduce((a,x)=>a+x.mins,0);
  document.getElementById("pmSum").innerHTML=TL.length?`今天 ${icon("timer")}×${TL.length}・${mins} 分`:"";
  const by={};TL.forEach(x=>{const k=x.text||"（未指定）";by[k]=(by[k]||0)+x.mins});
  document.getElementById("pmToday").innerHTML=TL.length?`<b>今天完成 ${TL.length} 個，專注 ${mins} 分鐘</b><ul>${Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<li><span class="tm">${v} 分</span><span>${esc(k)}</span></li>`).join("")}</ul>`:'<span class="muted">今天還沒有完成的番茄鐘</span>';
  const days=[...Array(7)].map((_,i)=>{const d=new Date(d0);d.setDate(d.getDate()-6+i);return ds(d)});
  const cnt=days.map(d=>L.filter(x=>x.date===d).length),mx=Math.max(1,...cnt);
  document.getElementById("pmWeek").innerHTML=days.map((d,i)=>`<div title="${d}：${cnt[i]} 個"><i style="height:${cnt[i]/mx*75}%"></i>${i===6?"今":d.slice(8)}</div>`).join("");
  pomoTick();
}
document.getElementById("pmGo").onclick=()=>{try{actx=actx||new AudioContext()}catch(e){};post({op:"pomo",act:"toggle"})};
document.querySelectorAll("[data-pa]").forEach(b=>b.onclick=()=>post({op:"pomo",act:b.dataset.pa}));
document.getElementById("pmTask").onchange=e=>post({op:"pomo",act:"task",arg:e.target.value});
document.getElementById("pmPill").onclick=()=>document.getElementById("w-pomo").scrollIntoView({behavior:"smooth",block:"center"});

/* ---------- 流程圖 ---------- */
function drawGraph(s){
  const N=s.nodes||[],E=s.edges||[],box=document.getElementById("graph");
  if(!box)return;
  if(!N.length){box.innerHTML='<div class="muted">還沒有節點。請 Claude 用 wr node／wr edge 畫。</div>';return}
  const ids=new Set(N.map(x=>x.id)),rank={};
  N.forEach(x=>rank[x.id]=0);
  for(let i=0;i<N.length;i++)E.forEach(e=>{if(ids.has(e.from)&&ids.has(e.to)&&rank[e.to]<rank[e.from]+1&&rank[e.from]<N.length)rank[e.to]=rank[e.from]+1});
  const rows=[];N.forEach(x=>(rows[rank[x.id]]=rows[rank[x.id]]||[]).push(x));
  const W=170,H=42,GX=24,GY=54,maxc=Math.max(...rows.map(r=>r?r.length:0));
  const width=Math.max(maxc*(W+GX)-GX,W)+20,pos={};
  rows.forEach((r,ri)=>{if(!r)return;const off=(width-(r.length*(W+GX)-GX))/2;r.forEach((x,ci)=>pos[x.id]={x:off+ci*(W+GX),y:10+ri*(H+GY)})});
  const height=10+rows.length*(H+GY)-GY+10;
  let svg=`<svg viewBox="0 0 ${width} ${height}" width="100%" style="display:block;margin:0 auto;max-width:${width*scale}px"><defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="${COLOR("todo")}"/></marker></defs>`;
  // 線先畫，標籤最後畫在線的正中間、加不透明底色；標籤之間互相避開，文字不會壓在線或別的標籤上
  const labs=[],LH=16,cw=t=>[...t].reduce((n,c)=>n+(c.charCodeAt(0)>255?11:6.4),0)+10;
  E.forEach(e=>{const a=pos[e.from],b=pos[e.to];if(!a||!b)return;
    const x1=a.x+W/2,y1=a.y+H,x2=b.x+W/2,y2=b.y,my=(y1+y2)/2;
    svg+=`<path d="M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}" fill="none" stroke="${COLOR("todo")}" stroke-width="1.5" marker-end="url(#ar)"/>`;
    if(e.label){const w=cw(e.label);let cx=(x1+x2)/2,cy=my;
      for(let k=0;k<8&&labs.some(l=>Math.abs(l.cx-cx)<(l.w+w)/2+4&&Math.abs(l.cy-cy)<LH+2);k++)cx+=(k%2?-1:1)*(k+1)*(w/2+6);
      labs.push({cx,cy,w,t:e.label})}});
  labs.forEach(l=>{svg+=`<g><rect x="${l.cx-l.w/2}" y="${l.cy-LH/2}" width="${l.w}" height="${LH}" rx="${LH/2}" fill="var(--card)" stroke="${COLOR("todo")}55"/><text x="${l.cx}" y="${l.cy+4}" text-anchor="middle" style="font-size:11px;fill:var(--fg)">${esc(l.t)}</text></g>`});
  N.forEach(x=>{const p=pos[x.id],col=COLOR(x.status);
    const lab=x.label.length>14?x.label.slice(0,13)+"…":x.label;
    svg+=`<g><title>${esc(x.label)}（${LABEL[x.status]||x.status}）</title><rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" rx="8" fill="${col}22" stroke="${col}" stroke-width="2" class="${x.status==="doing"?"doing-pulse":""}"/><text x="${p.x+W/2}" y="${p.y+H/2+5}" text-anchor="middle" style="font-size:13px">${esc(lab)}</text></g>`;});
  box.innerHTML=svg+"</svg>";
}
