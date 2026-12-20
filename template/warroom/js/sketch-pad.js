/* 手繪（二）畫板：全螢幕的簽名板。滑鼠、觸控、觸控筆都能畫。
   SketchPad.open({title, svg, onSave(svgText,title) → Promise<bool>, onClose})
   工具：顏色、粗細、筆／橡皮擦（點到的那一筆整筆擦掉，AI 加的線條與文字也能擦）、復原、重做、清空。
   只負責畫和產生 SVG 文字；存到哪裡由 sketch.js 決定。 */
(function(root){
const COLORS=[["#1f1f1f","黑"],["#e03e3e","紅"],["#2383e2","藍"],["#0f7b6c","綠"],["#d9730d","橘"]];
const WIDTHS=[[3,"細"],[6,"中"],[12,"粗"]];
let pad=null;   // 同時只開一個

function el(tag,cls,html){const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e}
const ic=n=>typeof icon==="function"?icon(n):"";

function open(o){
  if(pad)pad.close(true);
  const S=root.SketchSVG;
  let svg=S.parse(o.svg||"")||S.parse(innerWidth<600&&innerHeight>innerWidth?S.blank(800,1100):S.blank())   // 手機直向的新畫：直的紙;
  const ov=el("div","skpad");ov.setAttribute("role","dialog");ov.setAttribute("aria-label","手繪");
  const bar=el("div","skbar");
  const title=el("input","sktitle");title.value=o.title||"手繪";title.placeholder="標題";title.setAttribute("aria-label","標題");
  const tools=el("div","sktools");
  tools.innerHTML=
    `<span class="skgrp">${COLORS.map(([c,n],i)=>`<button class="skc${i?"":" on"}" data-c="${c}" title="${n}" aria-label="${n}" style="--c:${c}"></button>`).join("")}</span>`+
    `<span class="skgrp">${WIDTHS.map(([w,n],i)=>`<button class="skw${i===1?" on":""}" data-w="${w}" title="${n}" aria-label="${n}"><i style="height:${Math.min(w,10)}px"></i></button>`).join("")}</span>`+
    `<i class="skbr"></i><span class="skgrp"><button class="skt on" data-t="pen" title="筆">${ic("pencil")}<span class="skl">筆</span></button><button class="skt" data-t="erase" title="橡皮擦：點或劃過哪一筆，就擦掉那一筆">${ic("x")}<span class="skl">橡皮擦</span></button></span>`+
    `<span class="skgrp"><button class="ska" data-a="undo" title="復原">${ic("undo")}<span class="skl">復原</span></button><button class="ska" data-a="redo" title="重做"><span class="flip">${ic("undo")}</span><span class="skl">重做</span></button><button class="ska" data-a="fit" title="還原大小（雙指放大後回到整張紙）" disabled>${ic("refresh")}<span class="skl">還原大小</span></button><button class="ska" data-a="clear" title="全部擦掉">${ic("trash")}<span class="skl">清空</span></button></span>`;
  const acts=el("div","skacts",`<button class="skcancel">取消</button><button class="sksave">${ic("check")} 存檔</button>`);
  bar.append(title,tools,acts);
  const stage=el("div","skstage"),view=el("div","skview");view.appendChild(svg);stage.appendChild(view);   // view：雙指縮放時整張紙一起放大
  ov.append(bar,stage);document.body.appendChild(ov);document.body.classList.add("skopen");

  /* 畫紙照 viewBox 的比例放到最大（畫紙外面不能畫，存檔才不會有看不到的線） */
  function fit(){const vb=svg.viewBox.baseVal,W=stage.clientWidth-16,H=stage.clientHeight-16;if(!vb||!vb.width||W<=0||H<=0)return;
    const k=Math.min(W/vb.width,H/vb.height);svg.style.width=Math.floor(vb.width*k)+"px";svg.style.height=Math.floor(vb.height*k)+"px"}
  fit();const ro=new ResizeObserver(fit);ro.observe(stage);
  let color=COLORS[0][0],width=WIDTHS[1][0],tool="pen",dirty=false,busy=false;
  const undo=[],redo=[];
  const push=a=>{undo.push(a);redo.length=0;dirty=true;sync()};
  function sync(){tools.querySelector('[data-a="undo"]').disabled=!undo.length;tools.querySelector('[data-a="redo"]').disabled=!redo.length}
  sync();

  tools.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
    if(b.dataset.c){color=b.dataset.c;tools.querySelectorAll(".skc").forEach(x=>x.classList.toggle("on",x===b));setTool("pen")}
    else if(b.dataset.w){width=+b.dataset.w;tools.querySelectorAll(".skw").forEach(x=>x.classList.toggle("on",x===b));setTool("pen")}
    else if(b.dataset.t)setTool(b.dataset.t);
    else if(b.dataset.a==="undo")step(undo,redo,true);
    else if(b.dataset.a==="redo")step(redo,undo,false);
    else if(b.dataset.a==="clear")clearAll();
    else if(b.dataset.a==="fit"){vk=1;vx=0;vy=0;applyView()}});
  function setTool(t){tool=t;tools.querySelectorAll(".skt").forEach(x=>x.classList.toggle("on",x.dataset.t===t));stage.classList.toggle("erasing",t==="erase")}

  /* 復原／重做：add＝加了一筆；del＝擦掉幾筆（記住原本的位置） */
  function step(from,to,back){const a=from.pop();if(!a)return;
    if(a.type==="add"){if(back)a.el.remove();else a.parent.insertBefore(a.el,a.next&&a.next.parentNode===a.parent?a.next:null)}
    else a.items.slice()[back?"reverse":"slice"]().forEach(it=>{if(back)it.parent.insertBefore(it.el,it.next&&it.next.parentNode===it.parent?it.next:null);else it.el.remove()});
    to.push(a);dirty=true;sync()}
  function removable(n){return n&&n!==svg&&svg.contains(n)&&n.getAttribute("data-by")!=="bg"&&!n.closest("defs")}
  function topOf(n){while(n.parentNode&&n.parentNode!==svg&&n.parentNode.localName!=="g")n=n.parentNode;
    // 文字的 tspan 算在 text 裡；g 裡面的元素各自可擦
    if(n.localName==="tspan")n=n.closest("text")||n;return n}
  function clearAll(){const items=[...svg.children].filter(removable).map(n=>({el:n,parent:n.parentNode,next:n.nextSibling}));
    if(!items.length)return;items.forEach(it=>it.el.remove());push({type:"del",items})}

  function toSvg(e){const m=svg.getScreenCTM();if(!m)return[0,0];const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());return[p.x,p.y]}
  function scaleK(){const m=svg.getScreenCTM();return m?1/m.a:1}
  let cur=null,erased=null,lastE=null;
  function eraseOne(x,y){const r=6;   // 線很細也點得到：在游標四周多試幾個點
    for(const[dx,dy]of[[0,0],[r,0],[-r,0],[0,r],[0,-r]]){
      for(const n of document.elementsFromPoint(x+dx,y+dy)){if(!svg.contains(n)||n===svg)continue;const t=topOf(n);
        if(removable(t)){erased.push({el:t,parent:t.parentNode,next:t.nextSibling});t.remove();return}}}}
  function eraseAt(e){   // 移動很快時兩個事件之間會跳很遠：中間每 4px 檢查一次，劃過的線都擦得到
    const x=e.clientX,y=e.clientY,p=lastE||[x,y],n=Math.max(1,Math.ceil(Math.hypot(x-p[0],y-p[1])/4));
    for(let i=1;i<=n;i++)eraseOne(p[0]+(x-p[0])*i/n,p[1]+(y-p[1])*i/n);lastE=[x,y]}
  /* 雙指（R 12-20：雙指放大會畫出一大片黑、像兩支筆在畫）：第二根手指一放下，剛開始的那一筆取消，改成縮放／平移整張紙；
     放大後畫的線比較細（線寬照螢幕上的粗細換算）。手指全部離開才會再開始畫。 */
  const P=new Map();let gest=null,vk=1,vx=0,vy=0;
  function applyView(){const z=vk===1&&!vx&&!vy;view.style.transform=z?"":`translate(${vx}px,${vy}px) scale(${vk})`;
    tools.querySelector('[data-a="fit"]').disabled=z}
  function cancelStroke(){if(cur){cur.p.remove();cur=null}
    if(erased){erased.slice().reverse().forEach(it=>it.parent.insertBefore(it.el,it.next&&it.next.parentNode===it.parent?it.next:null));erased=null;lastE=null}}
  function two(){const[a,b]=[...P.values()];return{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)||1}}
  function startGesture(){const m=two(),r=view.getBoundingClientRect();
    gest={m0:m,k0:vk,bx:r.left-vx,by:r.top-vy,lx:(m.x-r.left)/vk,ly:(m.y-r.top)/vk}}
  function moveGesture(){if(P.size<2)return;const m=two();
    vk=Math.max(1,Math.min(8,gest.k0*m.d/gest.m0.d));
    if(vk===1){vx=0;vy=0}else{vx=m.x-gest.bx-gest.lx*vk;vy=m.y-gest.by-gest.ly*vk}
    applyView()}
  stage.addEventListener("pointerdown",e=>{
    if(e.button!==0&&e.pointerType==="mouse")return;
    P.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(e.pointerType==="touch"&&P.size>=2){e.preventDefault();try{stage.setPointerCapture(e.pointerId)}catch(_){}cancelStroke();startGesture();return}
    if(gest||P.size>1)return;
    if(!e.isPrimary||busy)return;
    e.preventDefault();try{stage.setPointerCapture(e.pointerId)}catch(_){}
    if(tool==="erase"){erased=[];lastE=null;eraseAt(e);return}
    const p=document.createElementNS(S.NS,"path");
    p.setAttribute("fill","none");p.setAttribute("stroke",color);p.setAttribute("stroke-width",String(Math.round(width*Math.max(1,scaleK())*10)/10));
    p.setAttribute("stroke-linecap","round");p.setAttribute("stroke-linejoin","round");p.setAttribute("data-by","R");
    svg.appendChild(p);cur={p,pts:[toSvg(e)]};p.setAttribute("d",S.smooth(cur.pts))});
  stage.addEventListener("pointermove",e=>{
    if(P.has(e.pointerId))P.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(gest){moveGesture();return}
    if(erased){eraseAt(e);return}
    if(!cur)return;const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];
    (evs.length?evs:[e]).forEach(x=>cur.pts.push(toSvg(x)));cur.p.setAttribute("d",S.smooth(cur.pts))});
  function end(){
    if(erased){if(erased.length)push({type:"del",items:erased});erased=null;lastE=null}
    if(cur){const pts=S.thin(cur.pts);cur.p.setAttribute("d",S.smooth(pts));push({type:"add",el:cur.p,parent:svg,next:null});cur=null}}
  const lift=e=>{P.delete(e.pointerId);if(gest){if(!P.size)gest=null;else if(P.size>=2)startGesture();return}end()};
  stage.addEventListener("pointerup",lift);stage.addEventListener("pointercancel",lift);
  stage.addEventListener("lostpointercapture",e=>{if(!gest)end()});

  async function close(force){
    if(!force&&dirty&&typeof ask==="function"&&!await ask("還沒存檔，要放棄這次畫的內容嗎？",{ok:"放棄"}))return;
    ro.disconnect();ov.remove();document.body.classList.remove("skopen");removeEventListener("keydown",onKey,true);pad=null;o.onClose&&o.onClose()}
  async function save(){if(busy)return;busy=true;acts.querySelector(".sksave").disabled=true;
    try{const ok=await o.onSave(S.serialize(svg),title.value.trim()||"手繪");if(ok){dirty=false;close(true)}}
    finally{busy=false;const b=acts.querySelector(".sksave");if(b)b.disabled=false}}
  acts.querySelector(".skcancel").addEventListener("click",()=>close(false));
  acts.querySelector(".sksave").addEventListener("click",save);
  function onKey(e){if(e.target===title&&e.key!=="Escape")return;
    if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();close(false)}
    else if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="z"){e.preventDefault();e.shiftKey?step(redo,undo,false):step(undo,redo,true)}}
  addEventListener("keydown",onKey,true);
  pad={close,get svg(){return svg},get dirty(){return dirty}};
  return pad}

root.SketchPad={open,get current(){return pad}};
})(window);
