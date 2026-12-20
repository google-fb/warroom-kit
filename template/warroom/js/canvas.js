/* 戰情室：畫布（便利貼／圖片／流程圖／HTML／Markdown）、ⓘ 說明、平移縮放。
   載入順序見 index.html；各檔共用全域變數，順序不能亂。 */
/* ---------- 畫布：便利貼、圖片、流程圖。座標與寬度存未縮放的 px，顯示時乘字級 scale ---------- */
function ranked(I){return I.filter(d=>(d.kind||"note")==="note").sort((a,b)=>Math.round(a.y/30)-Math.round(b.y/30)||a.x-b.x)}
function renderIdeas(s){
  const I=s.ideas||[],cv=document.getElementById("canvas"),rk={};
  ranked(I).forEach((d,i)=>rk[d.id]=i+1);
  const html=I.map(d=>{
    const k=d.kind||"note",w=(d.w||(k==="note"?160:k==="graph"?360:k==="html"||k==="md"?420:320))*scale;
    const base=`class="idea k${k} ${changed("ideas",d)?"hl":""}${sel.has(d.id)?" sel":""}" data-id="${esc(d.id)}" style="left:${d.x*scale}px;top:${d.y*scale}px;width:${w}px;z-index:${d.z||0}"`;
    const EB=`<button class="efs" title="全螢幕">${icon("max")}</button>`,LP=`<span class="lkp" title="拖曳到另一個元素來連線">${icon("plus")}</span>`,XB=`<button class="x" title="從畫布移除">${icon("x")}</button>`;
    if(k==="html")return `<div ${base}><span class="cap">${icon("web")} <span class="tt" data-card="${esc(d.id)}">${esc(d.title)}</span></span><button class="erl" title="重新載入">${icon("refresh")}</button>${EB}${XB}<div class="ehtml" style="height:${(d.h||280)*scale}px">${frameHTML(d.src,d.title)}<div class="eshield" title="按住滑鼠中鍵拖曳＝移動畫布；按住左鍵拖曳＝移動這張卡；點一下＝開始操作這張網頁"><span>點一下操作網頁・中鍵拖曳移動畫布</span></div></div><span class="irz" title="拖曳改大小"></span>${LP}</div>`;
    if(k==="md")return `<div ${base}><span class="cap">${icon("file")} <span class="tt" data-card="${esc(d.id)}">${esc(d.title)}</span></span><button class="mdpen emd" title="編輯（也可以雙擊內容）">${icon("pencil")}</button>${EB}${XB}<div class="ehtml" style="height:${(d.h||320)*scale}px">${mdBoxHTML("canvas:"+d.id)}</div><span class="irz" title="拖曳改大小"></span>${LP}</div>`;
    if(k==="image")return `<div ${base}><span class="cap">${icon(d.sketch?"pencil":"image")} <span class="tt" data-card="${esc(d.id)}">${esc(d.title)}</span></span>${d.sketch?sketchPenHTML("canvas",d.id):""}${EB}${XB}<img src="${esc(sketchSrc(d))}" alt="${esc(d.title)}"><span class="irz" title="拖曳改大小"></span>${LP}</div>`;
    if(k==="graph")return `<div ${base}><span class="cap">架構／流程圖</span>${EB}${XB}<div id="graph"></div><span class="irz" title="拖曳改大小"></span>${LP}</div>`;
    return `<div ${base}><span class="rk">#${rk[d.id]}</span><button class="up" title="升級成任務">${icon("upright")}</button>${XB}<span class="tt" data-card="${esc(d.id)}">${esc(d.text)}</span><span class="irz" title="拖曳改大小"></span>${LP}</div>`;
  });
  /* 逐一更新（不整片重畫）：內嵌 HTML 的位置、大小、標題就地改，不會每次更新都重新載入 */
  if(!I.length){sel.clear();selLink=null;cv.innerHTML='<div class="muted" style="padding:1rem">畫布是空的。按「＋ 便利貼」「＋ 插入」，或請 Claude 放上來。</div>';return}
  cv.querySelectorAll(":scope > .muted").forEach(x=>x.remove());
  const keep=new Set(I.map(d=>d.id));
  cv.querySelectorAll(":scope > .idea").forEach(x=>{if(!keep.has(x.dataset.id))x.remove()});
  const tmp=document.createElement("div");
  I.forEach((d,i)=>{
    tmp.innerHTML=html[i];const nu=tmp.firstElementChild,old=cv.querySelector(`:scope > .idea[data-id="${CSS.escape(d.id)}"]`);
    if(old&&d.kind==="html"&&old.classList.contains("khtml")&&old.querySelector("iframe").dataset.src===d.src){
      const lv=old.classList.contains("live");old.style.cssText=nu.style.cssText;old.className=nu.className;if(lv)old.classList.add("live");   // 正在操作的網頁不要被更新蓋回保護層
      if(!old.querySelector(".eshield"))old.querySelector(".ehtml").insertAdjacentHTML("beforeend",nu.querySelector(".eshield").outerHTML);
      old.querySelector(".ehtml").style.height=nu.querySelector(".ehtml").style.height;
      const t=old.querySelector(".tt");if(!t.querySelector("input"))t.textContent=d.title;
    }else if(old&&d.kind==="md"&&old.classList.contains("kmd")){   // Markdown：就地更新，編輯到一半不會被蓋掉
      old.style.cssText=nu.style.cssText;old.className=nu.className;
      old.querySelector(".ehtml").style.height=nu.querySelector(".ehtml").style.height;
      const t=old.querySelector(".tt");if(!t.querySelector("input"))t.textContent=d.title;
      mdPaintBox(old.querySelector(".mdbox"),d.md);
    }else{if(old)old.replaceWith(nu);else cv.appendChild(nu);if(d.kind==="md")mdPaintBox(nu.querySelector(".mdbox"),d.md)}
  });
  sel.forEach(id=>{if(!keep.has(id))sel.delete(id)});
  drawGraph(s);
  cv.querySelectorAll(":scope > .idea").forEach(x=>lkRO.observe(x));
  drawLinks(s);
}
const cv=document.getElementById("canvas"),cvVp=document.getElementById("cvVp");
/* 畫布上的 HTML 卡（R 12-19「很大的問題」）：網頁會吃掉滑鼠，畫面被 HTML 卡占滿時就拖不動畫布。
   所以 HTML 卡上蓋一層透明保護層：中鍵拖曳＝移動畫布（交給 attachViewer），左鍵拖曳＝移動卡片，
   點一下＝拿掉保護層、開始操作網頁；點卡片外面（或 Esc）就蓋回去。滾輪會穿過保護層去捲網頁。 */
function liveFrame(el){cv.querySelectorAll(":scope > .idea.live").forEach(x=>{if(x!==el)x.classList.remove("live")});el.classList.add("live")}
document.addEventListener("pointerdown",e=>{if(!e.target.closest(".idea.live"))cv.querySelectorAll(":scope > .idea.live").forEach(x=>x.classList.remove("live"))},true);
addEventListener("keydown",e=>{if(e.key==="Escape")cv.querySelectorAll(":scope > .idea.live").forEach(x=>x.classList.remove("live"))});
cv.addEventListener("wheel",e=>{const s=e.target.closest(".eshield");if(!s||e.ctrlKey||e.metaKey)return;
  e.preventDefault();s.classList.add("thru");clearTimeout(s._t);s._t=setTimeout(()=>s.classList.remove("thru"),700)},{passive:false});
// 點到的元素浮到最上層並記住（z 存進資料）；用 z-index 不搬 DOM，內嵌 HTML 才不會重新載入
function toFront(el,id){
  const I=cur.ideas||[],top=Math.max(0,...I.map(z=>z.z||0)),it=I.find(z=>z.id===id);
  if(!it||((it.z||0)===top&&I.filter(z=>(z.z||0)===top).length===1))return;
  it.z=top+1;el.style.zIndex=it.z;post({op:"front",id,z:it.z});
}
cv.addEventListener("pointerdown",e=>{
  const el=e.target.closest(".idea");if(!el||e.button!==0||e.target.closest("input,textarea,.mded,.mdb a,.skpen"))return;
  const mb=e.target.closest(".mdb");if(mb&&e.target===mb&&(e.offsetX>mb.clientWidth||e.offsetY>mb.clientHeight))return;   // Markdown 內容的捲軸：照常捲動，不拖元素
  const id=el.dataset.id;
  if(e.target.classList.contains("x")){ask("從畫布移除這個元素？",{ok:"移除"}).then(y=>y&&post({op:"del",id}));return}
  if(e.target.classList.contains("up")){post({op:"promote",id});return}
  if(e.target.classList.contains("efs")){const d=(cur.ideas||[]).find(z=>z.id===id);if(d)openOverlay(d);return}
  if(e.target.classList.contains("erl")){reloadFrame(el.querySelector("iframe"));return}
  if(e.pointerType==="touch"&&typeof phoneLite==="function"&&phoneLite(cvVp))return;   // 手機：不拖元素（全螢幕才拖），手指照常捲頁面
  e.preventDefault();e.stopPropagation();
  toFront(el,id);
  const k=(cvVp._pz&&cvVp._pz.k)||1,sx=e.clientX,sy=e.clientY,rs=e.target.classList.contains("irz"),onShield=!!e.target.closest(".eshield");
  const l0=parseFloat(el.style.left),t0=parseFloat(el.style.top),w0=el.offsetWidth;
  const eh=el.querySelector(".ehtml"),h0=eh?eh.offsetHeight:0;let nh=h0;
  el.classList.add("drag");dragging={id};
  let nw=w0,nl=l0,nt=t0;
  // 框選了好幾個、拖的是其中一個：全部一起移動
  const grp=!rs&&sel.has(id)&&sel.size>1?[...sel].map(i=>{const g=cv.querySelector(`:scope > .idea[data-id="${CSS.escape(i)}"]`);
    return g&&{id:i,el:g,l0:parseFloat(g.style.left),t0:parseFloat(g.style.top)}}).filter(Boolean):null;
  const mv=ev=>{
    if(rs){nw=Math.max(60*scale,w0+(ev.clientX-sx)/k);el.style.width=nw+"px";
      if(eh){nh=Math.max(60*scale,h0+(ev.clientY-sy)/k);eh.style.height=nh+"px"}}
    /* 不再夾在 0 以上（R 12-19：往上拖會卡住）：畫布可以平移，元素放在負座標也拿得回來；CLI 放的元素本來就可能是負的 */
    else if(grp){const ddx=(ev.clientX-sx)/k,ddy=(ev.clientY-sy)/k;
      grp.forEach(g=>{g.el.style.left=(g.l0+ddx)+"px";g.el.style.top=(g.t0+ddy)+"px"});nl=l0+ddx;nt=t0+ddy}
    else{nl=l0+(ev.clientX-sx)/k;nt=t0+(ev.clientY-sy)/k;el.style.left=nl+"px";el.style.top=nt+"px"}
    drawLinks(cur);
  };
  const up=()=>{
    removeEventListener("pointermove",mv);removeEventListener("pointerup",up);
    dragging=null;el.classList.remove("drag");
    const it=(cur.ideas||[]).find(z=>z.id===id);
    if(nw===w0&&nl===l0&&nt===t0&&nh===h0){if(onShield)liveFrame(el);return}   // 只是點一下（可能是雙擊改標題）：不重畫；點在 HTML 卡的保護層上＝開始操作那張網頁
    if(rs){const w=Math.round(nw/scale),h=eh?Math.round(nh/scale):0;if(it){it.w=w;if(h)it.h=h}post(h?{op:"size",id,w,h}:{op:"size",id,w})}
    else if(grp){const items=grp.map(g=>({id:g.id,x:Math.round(parseFloat(g.el.style.left)/scale),y:Math.round(parseFloat(g.el.style.top)/scale)}));
      items.forEach(m=>{const d=(cur.ideas||[]).find(z=>z.id===m.id);if(d){d.x=m.x;d.y=m.y}});post({op:"moveMany",items})}
    else{const x=Math.round(nl/scale),y=Math.round(nt/scale);if(it){it.x=x;it.y=y}post({op:"move",id,x,y})}
    renderIdeas(cur);
  };
  addEventListener("pointermove",mv);addEventListener("pointerup",up);
});
document.getElementById("add").onclick=async()=>{
  const t=await ask("新的便利貼：",{input:""});if(!t||!t.trim())return;
  const I=(cur&&cur.ideas)||[],maxY=I.reduce((m,d)=>Math.max(m,d.y),-80);
  post({op:"add",text:t.trim(),x:20,y:maxY+80});
};

/* ---------- ⓘ 操作說明：滑過、聚焦或點一下顯示（浮在頁面上，小卡片也不會被切掉） ---------- */
const tip=document.getElementById("tip");
function showTip(b){tip.textContent=b.dataset.tip;tip.classList.add("on");
  const r=b.getBoundingClientRect(),h=tip.offsetHeight,w=tip.offsetWidth;
  tip.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left))+"px";
  tip.style.top=(r.top-h-6>8?r.top-h-6:r.bottom+6)+"px"}
const hideTip=()=>{tip.classList.remove("on");document.querySelectorAll(".vinfo.on").forEach(x=>x.classList.remove("on"))};
document.addEventListener("pointerover",e=>{const b=e.target.closest(".vinfo");if(b)showTip(b)});
document.addEventListener("pointerout",e=>{const b=e.target.closest(".vinfo");if(b&&!b.classList.contains("on"))tip.classList.remove("on")});
document.addEventListener("click",e=>{const b=e.target.closest(".vinfo");
  if(b){e.stopPropagation();const on=!b.classList.contains("on");hideTip();if(on){b.classList.add("on");showTip(b)}}else hideTip()},true);
addEventListener("scroll",hideTip,true);

/* ---------- 平移縮放：左鍵／中鍵拖曳、Ctrl＋滾輪（觸控板捏合）縮放、雙擊還原 ---------- */
function attachViewer(vp){
  const layer=vp.querySelector(".pzl");let k=1,x=0,y=0;
  let apply=()=>{layer.style.transform=`translate(${x}px,${y}px) scale(${k})`;if(vp._onPz)vp._onPz()};
  const zoomAt=(mx,my,f)=>{const nk=Math.max(.2,Math.min(16,k*f));x=mx-(mx-x)*nk/k;y=my-(my-y)*nk/k;k=nk;apply()};
  vp.addEventListener("wheel",e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();
    const r=vp.getBoundingClientRect();zoomAt(e.clientX-r.left,e.clientY-r.top,Math.exp(-e.deltaY*.01))},{passive:false});
  vp.addEventListener("mousedown",e=>{if(e.button===1)e.preventDefault()});
  vp.addEventListener("auxclick",e=>e.preventDefault());
  vp.addEventListener("pointerdown",e=>{
    if(e.target.closest(".vctl,.vinfo")||(e.button!==0&&e.button!==1)||(e.button===0&&e.target.closest(".idea,.lk,.lkl,.lkx")))return;
    if(e.pointerType==="touch"&&typeof phoneLite==="function"&&phoneLite(vp))return;   // 手機：一指留給捲頁面，兩指平移縮放在 touch.js
    e.preventDefault();const sx=e.clientX-x,sy=e.clientY-y;vp.classList.add("panning");
    const mv=ev=>{x=ev.clientX-sx;y=ev.clientY-sy;apply()};
    const up=()=>{removeEventListener("pointermove",mv);removeEventListener("pointerup",up);vp.classList.remove("panning")};
    addEventListener("pointermove",mv);addEventListener("pointerup",up);
  });
  vp.addEventListener("dblclick",e=>{if(!e.target.closest(".vctl,.idea,.vinfo,.lk,.lkl,.lkx")){k=1;x=0;y=0;apply()}});
  vp._pz={get k(){return k},get x(){return x},get y(){return y},go(nx,ny){x=nx;y=ny;apply()},zoomAt};   // 小地圖（js/minimap.js）用 go 移動畫布
  // 檢視窗是 overflow:hidden，但瀏覽器跟著焦點或 scrollIntoView 還是會偷偷捲動它，內容就歪一邊、左上角的操作列也被捲走；平移一律用 transform，所以捲動一律歸零
  vp.addEventListener("scroll",()=>{if(vp.scrollLeft||vp.scrollTop){vp.scrollLeft=0;vp.scrollTop=0}});
  // 記住位置（R 12-19：重新整理後回到上次的位置）：停下來 0.8 秒後存進這台電腦的瀏覽器，每個專案分開
  const pzName=vp.id||((vp.closest("section.w[id]")||{}).id)||"";
  if(pzName&&!vp.closest("#ov")){
    const key=()=>"wr.pz."+(BID||"_")+"."+pzName;let saveT=0;
    const save=()=>{clearTimeout(saveT);saveT=setTimeout(()=>{try{localStorage.setItem(key(),JSON.stringify({k,x,y}))}catch(_){}},800)};
    const raw=apply;apply=()=>{raw();save()};
    vp._pzLoad=()=>{try{const v=JSON.parse(localStorage.getItem(key())||"null");if(v&&isFinite(v.k)){k=v.k;x=v.x;y=v.y}else{k=1;x=0;y=0}}catch(_){}raw()};
    vp._pzLoad();(window.PZV=window.PZV||new Set()).add(vp);
  }
  vp.querySelector(".vctl").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
    const r=vp.getBoundingClientRect();
    if(b.dataset.z==="fit"){k=1;x=0;y=0;apply()}else zoomAt(r.width/2,r.height/2,b.dataset.z==="in"?1.25:.8)});
}

/* ---------- 連線：元素之間的箭頭。SVG 放在元素後面（#canvas 裡），跟著平移縮放 ---------- */
let sel=new Set(),selLink=null,lkMid={};
const lkRO=new ResizeObserver(()=>schedLinks()),MC=document.createElement("canvas").getContext("2d");
const pzK=()=>(cvVp._pz&&cvVp._pz.k)||1;
function schedLinks(){if(schedLinks.r)return;schedLinks.r=requestAnimationFrame(()=>{schedLinks.r=0;if(cur)drawLinks(cur)})}
cv.addEventListener("load",e=>{if(e.target.tagName==="IMG")schedLinks()},true);   // 圖片載入後高度才確定
function lkSvg(){
  let g=cv.querySelector(":scope > svg.lks");if(g)return g;
  const mk=(id)=>`<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0L10,5L0,10z"/></marker>`;
  cv.insertAdjacentHTML("afterbegin",`<svg class="lks" width="1" height="1"><defs>${mk("lkA")}${mk("lkAs")}</defs><g class="lkg"></g><g class="lkt"></g><path class="lkr" marker-end="url(#lkAs)" style="display:none"/></svg>`);
  return cv.querySelector(":scope > svg.lks");
}
function ideaEl(id){return cv.querySelector(`:scope > .idea[data-id="${CSS.escape(id)}"]`)}
function boxOf(id){const el=ideaEl(id);if(!el||!el.offsetWidth)return null;return{x:el.offsetLeft,y:el.offsetTop,w:el.offsetWidth,h:el.offsetHeight}}
// 從框中心往 (dx,dy) 方向，交在框的邊上（不是中心）
function edgePt(b,dx,dy,pad){const hw=b.w/2+pad,hh=b.h/2+pad,t=Math.min(dx?hw/Math.abs(dx):1e9,dy?hh/Math.abs(dy):1e9);return[b.x+b.w/2+dx*t,b.y+b.h/2+dy*t]}
function drawLinks(s){
  if(!s)return;
  const svg=lkSvg(),G=svg.querySelector(".lkg"),T=svg.querySelector(".lkt"),lines=[],labs=[];
  const fs=parseFloat(getComputedStyle(document.documentElement).fontSize)*.68;
  MC.font=`${fs}px -apple-system,"PingFang TC","Noto Sans TC",sans-serif`;
  let W=0,H=0;lkMid={};
  cv.querySelectorAll(":scope > .idea").forEach(el=>{W=Math.max(W,el.offsetLeft+el.offsetWidth);H=Math.max(H,el.offsetTop+el.offsetHeight)});
  (s.links||[]).forEach(l=>{
    const a=boxOf(l.from),b=boxOf(l.to);if(!a||!b)return;
    const dx=(b.x+b.w/2)-(a.x+a.w/2),dy=(b.y+b.h/2)-(a.y+a.h/2);if(!dx&&!dy)return;
    let p=edgePt(a,dx,dy,1),q=edgePt(b,-dx,-dy,2),d,mx,my;const f1=v=>v.toFixed(1);
    if((q[0]-p[0])*dx+(q[1]-p[1])*dy<=6){   // 兩個框疊在一起：改從兩框上緣拉一條弧線，從上方繞過去
      const ax=a.x+a.w/2,bx=b.x+b.w/2,top=Math.min(a.y,b.y),sp=Math.abs(ax-bx)<40?60:0;
      const below=top<60,bot=Math.max(a.y+a.h,b.y+b.h);   // 太靠畫布頂端就改從下方繞
      p=[ax-(sp?10:0),below?a.y+a.h+1:a.y-1];q=[bx+(sp?10:0),below?b.y+b.h+2:b.y-2];const cy=below?bot+55:top-55;
      d=`M${f1(p[0])},${f1(p[1])}C${f1(p[0]-sp)},${f1(cy)} ${f1(q[0]+sp)},${f1(cy)} ${f1(q[0])},${f1(q[1])}`;mx=(p[0]+q[0])/2;my=below?cy-14:cy+14;
    }else{d=`M${f1(p[0])},${f1(p[1])}L${f1(q[0])},${f1(q[1])}`;mx=(p[0]+q[0])/2;my=(p[1]+q[1])/2}
    lines.push({l,d});lkMid[l.id]=[mx+14,my-14];
    if(l.label){const w=MC.measureText(l.label).width+fs*1.1,h=fs*1.75;labs.push({l,x:mx-w/2,y:my-h/2,w,h})}
  });
  // 標籤互撞：往下挪到不重疊
  const placed=[];
  labs.forEach(r=>{for(let n=0;n<40;n++){const o=placed.find(p=>r.x<p.x+p.w+3&&p.x<r.x+r.w+3&&r.y<p.y+p.h+3&&p.y<r.y+r.h+3);if(!o)break;r.y=o.y+o.h+4}
    placed.push(r);lkMid[r.l.id]=[r.x+r.w+12,r.y+r.h/2]});
  const f=v=>v.toFixed(1);
  G.innerHTML=lines.map(({l,d})=>{const on=l.id===selLink;
    return `<g class="lk${on?" on":""}" data-k="${esc(l.id)}"><title>點一下選取，雙擊改標籤</title><path class="lkh" d="${d}"/><path class="lkv" d="${d}" marker-end="url(#${on?"lkAs":"lkA"})"/></g>`}).join("");
  T.innerHTML=labs.map(r=>`<g class="lkl${r.l.id===selLink?" on":""}" data-k="${esc(r.l.id)}"><title>雙擊改標籤</title><rect x="${f(r.x)}" y="${f(r.y)}" width="${f(r.w)}" height="${f(r.h)}" rx="${f(r.h/2)}"/><text x="${f(r.x+r.w/2)}" y="${f(r.y+r.h/2)}" font-size="${f(fs)}">${esc(r.l.label)}</text></g>`).join("");
  svg.setAttribute("width",Math.ceil(W+200));svg.setAttribute("height",Math.ceil(H+200));
  if(selLink&&!(s.links||[]).some(l=>l.id===selLink))selLink=null;
  placeLkX();
}
// 選到的連線旁邊放一顆 ✕
function placeLkX(){
  let x=cv.querySelector(":scope > .lkx");const m=selLink&&lkMid[selLink];
  if(!m){if(x)x.remove();return}
  if(!x){x=document.createElement("button");x.type="button";x.className="lkx";x.title="移除這條連線（Delete）";x.innerHTML=icon("x");cv.appendChild(x)}
  x.style.left=m[0]+"px";x.style.top=m[1]+"px";
}
function selectLink(id){
  selLink=id;clearSel();
  lkSvg().querySelectorAll(".lk,.lkl").forEach(g=>{const on=g.dataset.k===id;g.classList.toggle("on",on);
    const v=g.querySelector(".lkv");if(v)v.setAttribute("marker-end",`url(#${on?"lkAs":"lkA"})`)});
  placeLkX();
}
function delLink(id){
  if(!id)return;if(cur&&cur.links)cur.links=cur.links.filter(l=>l.id!==id);
  selLink=null;drawLinks(cur);post({op:"link",act:"del",id});
}
async function editLinkLabel(id){
  const l=((cur&&cur.links)||[]).find(z=>z.id===id);if(!l)return;
  const v=await ask("連線的標籤（留空＝不顯示）：",{input:l.label||""});if(v===null)return;
  l.label=v.trim().slice(0,80);drawLinks(cur);post({op:"link",act:"label",id,label:l.label});
}
/* ---------- 框選：Shift＋拖曳空白處；Shift＋點元素加選／取消 ---------- */
function markSel(){cv.querySelectorAll(":scope > .idea").forEach(el=>el.classList.toggle("sel",sel.has(el.dataset.id)));selBar()}
/* 框選模式（R 12-19：只用滑鼠）：標題列「⬚ 框選」開關；選到東西時左上角出現操作列 */
let boxMode=false;
(()=>{const st=document.createElement("style");st.textContent=`
#boxMode.on{background:var(--doing);color:#fff;border-color:var(--doing)}
#cvVp.boxing{cursor:crosshair}
.selbar{position:absolute;left:10px;top:10px;z-index:30;display:none;gap:.35rem;align-items:center;background:var(--card);border:1px solid var(--doing);
  border-radius:.6rem;padding:.3rem .45rem;box-shadow:0 4px 14px #0002;font-size:.8rem}
.selbar.on{display:flex}.selbar button{font:inherit;padding:.2rem .6rem;border-radius:.45rem;border:1px solid var(--line);background:var(--bg);color:var(--fg);cursor:pointer}
.selbar button.del{color:#c92a2a;border-color:#c92a2a}`;document.head.appendChild(st)})();
const sb=document.createElement("div");sb.className="selbar";sb.innerHTML=`<span class="n"></span><button type="button" class="del" title="把選到的元素從畫布移除（會先問你）">${icon("trash")} 移除</button><button type="button" class="cl" title="取消選取">${icon("x")} 取消選取</button>`;
cvVp.appendChild(sb);
sb.addEventListener("pointerdown",e=>e.stopPropagation(),true);
sb.querySelector(".cl").addEventListener("click",()=>clearSel());
sb.querySelector(".del").addEventListener("click",()=>{const ids=[...sel];if(!ids.length)return;
  ask(`移除選取的 ${ids.length} 個元素？`,{ok:"移除"}).then(y=>{if(!y)return;clearSel();post({op:"delMany",ids})})});
function selBar(){sb.classList.toggle("on",sel.size>0);sb.querySelector(".n").textContent=`已選 ${sel.size} 個・拖其中一個會一起移動`}
function setBoxMode(on){boxMode=on;cvVp.classList.toggle("boxing",on);const b=document.getElementById("boxMode");
  b.classList.toggle("on",on);b.innerHTML=icon("boxsel")+(on?" 框選中":" 框選");if(on)toast("框選模式：在空白處拖曳就能框選，點元素可加選；再點「框選中」關閉")}
document.getElementById("boxMode").addEventListener("click",()=>setBoxMode(!boxMode));
function clearSel(){if(!sel.size)return;sel.clear();markSel()}
function toLayer(ev,r0,k){return[(ev.clientX-r0.left)/k,(ev.clientY-r0.top)/k]}
function startBox(e){
  const r0=cv.getBoundingClientRect(),k=pzK(),p0=toLayer(e,r0,k),base=new Set(sel);
  const bx=document.createElement("div");bx.className="lkbox";cv.appendChild(bx);
  const mv=ev=>{const p=toLayer(ev,r0,k),x=Math.min(p0[0],p[0]),y=Math.min(p0[1],p[1]),w=Math.abs(p[0]-p0[0]),h=Math.abs(p[1]-p0[1]);
    Object.assign(bx.style,{left:x+"px",top:y+"px",width:w+"px",height:h+"px"});
    sel=new Set(base);
    cv.querySelectorAll(":scope > .idea").forEach(el=>{const l=el.offsetLeft,t=el.offsetTop;
      if(l<=x+w&&x<=l+el.offsetWidth&&t<=y+h&&y<=t+el.offsetHeight)sel.add(el.dataset.id)});   // 碰到框就算
    markSel()};
  const up=()=>{removeEventListener("pointermove",mv);removeEventListener("pointerup",up);bx.remove();
    };
  addEventListener("pointermove",mv);addEventListener("pointerup",up);
}
/* ---------- 拉線：從元素右側 ⊕ 拖到另一個元素 ---------- */
function startConnect(e){
  const el=e.target.closest(".idea"),from=el.dataset.id,r0=cv.getBoundingClientRect(),k=pzK(),rb=lkSvg().querySelector(".lkr");
  let tgt=null;el.classList.add("lkfrom");
  const hit=ev=>{const t=document.elementFromPoint(ev.clientX,ev.clientY),te=t&&t.closest(".idea");return te&&te.parentNode===cv&&te!==el?te:null};
  const mv=ev=>{
    const te=hit(ev);if(te!==tgt){if(tgt)tgt.classList.remove("lktgt");tgt=te;if(tgt)tgt.classList.add("lktgt")}
    const a=boxOf(from),p=toLayer(ev,r0,k);if(!a)return;
    let q=p;const b=tgt&&boxOf(tgt.dataset.id);
    const dx=(b?b.x+b.w/2:p[0])-(a.x+a.w/2),dy=(b?b.y+b.h/2:p[1])-(a.y+a.h/2);if(!dx&&!dy)return;
    if(b)q=edgePt(b,-dx,-dy,2);
    const s=edgePt(a,dx,dy,1);rb.setAttribute("d",`M${s[0]},${s[1]}L${q[0]},${q[1]}`);rb.style.display="";
  };
  const up=ev=>{
    removeEventListener("pointermove",mv);removeEventListener("pointerup",up);
    rb.style.display="none";el.classList.remove("lkfrom");if(tgt)tgt.classList.remove("lktgt");
    const te=hit(ev);if(!te)return;   // 放在空白處：取消
    const to=te.dataset.id;
    if(((cur&&cur.links)||[]).some(l=>l.from===from&&l.to===to)){toast("這兩個元素已經連過了");return}
    post({op:"link",act:"add",from,to}).then(r=>{if(!r.ok)r.text().then(t=>toast("連線失敗："+t))});
  };
  addEventListener("pointermove",mv);addEventListener("pointerup",up);
}
/* 畫布上的滑鼠：先攔下連線、框選、Shift 點選，其餘交給原本的拖曳與平移 */
cvVp.addEventListener("pointerdown",e=>{
  if(e.button!==0||e.target.closest(".vctl,.vinfo"))return;
  const t=e.target,stop=()=>{e.stopPropagation();e.preventDefault()};
  if(t.closest(".lkx")){stop();delLink(selLink);return}
  if(t.closest(".lkp")){stop();startConnect(e);return}
  const lk=t.closest(".lk,.lkl");
  if(lk){stop();selectLink(lk.dataset.k);return}
  const el=t.closest(".idea");
  if(e.shiftKey){stop();if(el){const id=el.dataset.id;sel.has(id)?sel.delete(id):sel.add(id);markSel()}else startBox(e);return}
  if(boxMode&&!t.closest("button,.irz,.lkp,textarea,.mded,input,.mdb a")){   // 框選模式：空白處拖＝框選；點沒選到的元素＝加選；選到的元素照常拖（一起移動）
    if(!el){stop();if(selLink)selectLink(null);startBox(e);return}
    if(!sel.has(el.dataset.id)){stop();sel.add(el.dataset.id);markSel();return}
  }
  if(selLink)selectLink(null);
  if(!el)clearSel();
  else if(!sel.has(el.dataset.id)&&!t.closest("button,.irz"))clearSel();   // 點沒選到的元素：只動它
},true);
cvVp.addEventListener("dblclick",e=>{const lk=e.target.closest(".lk,.lkl");if(!lk)return;e.stopPropagation();e.preventDefault();editLinkLabel(lk.dataset.k)},true);
/* 鍵盤：Delete／Backspace 移除選取，Esc 取消選取（打字、改標題、對話框開著時不作用） */
addEventListener("keydown",e=>{
  if(!["Delete","Backspace","Escape"].includes(e.key)||e.isComposing)return;
  const a=document.activeElement;
  if(a&&(a.matches("input,textarea,select")||a.isContentEditable))return;
  if(document.querySelector(".tt input")||document.getElementById("dlg").classList.contains("open")||document.getElementById("ov").classList.contains("open"))return;
  if(e.key==="Escape"){if(selLink)selectLink(null);clearSel();return}
  if(selLink){e.preventDefault();delLink(selLink);return}
  if(!sel.size)return;
  e.preventDefault();const ids=[...sel];
  ask(`移除選取的 ${ids.length} 個元素？`,{ok:"移除"}).then(y=>{if(!y)return;clearSel();post({op:"delMany",ids})});
});
