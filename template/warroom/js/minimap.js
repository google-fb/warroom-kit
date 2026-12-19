/* 戰情室：畫布小地圖（R 12-19，論文 session 轉達）。
   右上角一張縮小的全覽：灰色小方塊＝畫布元素（便利貼是黃色），藍框＝目前看到的範圍。
   只用滑鼠：點一下把那裡移到畫面中央；拖藍框（或在地圖上拖）跟著移動。標題列的按鈕可以收起／展開，記在這台電腦。
   需要 canvas.js 的 attachViewer 先掛好 cvVp._pz（k、x、y、go）。 */
addEventListener("DOMContentLoaded",function(){   // main.js 跑完 attachViewer 之後才有 cvVp._pz
  const vp=cvVp,layer=cv;if(!vp||!vp._pz)return;
  const KEY="wr.mmap.off",NS="http://www.w3.org/2000/svg";
  const box=document.createElement("div");box.className="mmap";
  box.innerHTML=`<div class="mm-h"><span>小地圖</span><button type="button" class="mm-t"></button></div><svg class="mm-s" preserveAspectRatio="xMidYMid meet"><g class="mm-e"></g><rect class="mm-v"/></svg>`;
  vp.appendChild(box);
  const svg=box.querySelector(".mm-s"),G=box.querySelector(".mm-e"),V=box.querySelector(".mm-v"),T=box.querySelector(".mm-t");
  let els=[],raf=0,drag=false,vb=null;
  const setOff=off=>{box.classList.toggle("off",off);T.innerHTML=icon(off?"plus":"minus");T.title=off?"展開小地圖":"收起小地圖";
    try{off?localStorage.setItem(KEY,"1"):localStorage.removeItem(KEY)}catch(_){}if(!off)refresh()};
  T.addEventListener("click",e=>{e.stopPropagation();setOff(!box.classList.contains("off"))});
  // 小地圖上的操作不要傳到畫布（不然會變成平移、框選或雙擊還原）
  ["pointerdown","dblclick","click","mousedown"].forEach(t=>box.addEventListener(t,e=>e.stopPropagation()));
  const view=()=>{const {k,x,y}=vp._pz;return{x:-x/k,y:-y/k,w:vp.clientWidth/k,h:vp.clientHeight/k}};
  function refresh(){   // 元素有變（重畫、拖曳、改大小）：重新收集位置
    els=[];layer.querySelectorAll(":scope > .idea").forEach(el=>{if(!el.offsetWidth)return;
      const kind=(el.className.match(/\bk(\w+)/)||[])[1]||"note";
      const t=(el.querySelector(".cap .tt")||el).textContent.replace(/\s+/g," ").trim().slice(0,40);
      els.push({x:el.offsetLeft,y:el.offsetTop,w:el.offsetWidth,h:el.offsetHeight,kind,t,id:el.dataset.id})});
    G.innerHTML=els.map(r=>`<rect class="mm-i k${esc(r.kind)}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="6"><title>${esc(r.t||r.id)}</title></rect>`).join("");
    sched();
  }
  function upd(){raf=0;if(!vp.offsetWidth||box.classList.contains("off"))return;
    const v=view();
    if(!drag){   // 範圍＝所有元素＋目前視窗；拖曳中固定，不然地圖會跟著縮放而抖動
      let x0=v.x,y0=v.y,x1=v.x+v.w,y1=v.y+v.h;
      els.forEach(r=>{x0=Math.min(x0,r.x);y0=Math.min(y0,r.y);x1=Math.max(x1,r.x+r.w);y1=Math.max(y1,r.y+r.h)});
      const pad=Math.max(x1-x0,y1-y0)*.04;vb=[x0-pad,y0-pad,x1-x0+2*pad,y1-y0+2*pad];
      svg.setAttribute("viewBox",vb.map(n=>n.toFixed(1)).join(" "));
    }
    V.setAttribute("x",v.x);V.setAttribute("y",v.y);V.setAttribute("width",Math.max(1,v.w));V.setAttribute("height",Math.max(1,v.h));
  }
  function sched(){if(!raf)raf=requestAnimationFrame(upd)}
  vp._onPz=sched;
  const toLayer=e=>{const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svg.getScreenCTM().inverse())};
  svg.addEventListener("pointerdown",e=>{if(e.button!==0)return;e.preventDefault();
    const p0=toLayer(e),v=view(),k=vp._pz.k;
    const inV=p0.x>=v.x&&p0.x<=v.x+v.w&&p0.y>=v.y&&p0.y<=v.y+v.h;
    const off=inV?[p0.x-v.x,p0.y-v.y]:[v.w/2,v.h/2];   // 點藍框外：那一點移到中央；拖藍框：抓著哪裡就跟著哪裡
    drag=true;box.classList.add("dragging");
    const go=ev=>{const p=toLayer(ev);vp._pz.go(-(p.x-off[0])*k,-(p.y-off[1])*k)};
    go(e);svg.setPointerCapture(e.pointerId);
    const mv=ev=>go(ev),up=()=>{drag=false;box.classList.remove("dragging");svg.removeEventListener("pointermove",mv);svg.removeEventListener("pointerup",up);svg.removeEventListener("pointercancel",up);sched()};
    svg.addEventListener("pointermove",mv);svg.addEventListener("pointerup",up);svg.addEventListener("pointercancel",up);
  });
  // 元素增減、拖曳、改大小都會改到子元素；畫布本身平移縮放（layer 的 style）不用重新收集
  new MutationObserver(ms=>{if(ms.every(m=>m.target===layer&&m.type==="attributes"))return;
    if(!refresh.r)refresh.r=requestAnimationFrame(()=>{refresh.r=0;refresh()})})
    .observe(layer,{childList:true,subtree:true,attributes:true,attributeFilter:["style"]});
  new ResizeObserver(sched).observe(vp);
  let off=false;try{off=localStorage.getItem(KEY)==="1"}catch(_){}
  setOff(off);
});
