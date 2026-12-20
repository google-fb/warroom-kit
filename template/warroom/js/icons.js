/* 戰情室：線條圖示＋動態小工具（美術 B，12-19）。
   載入順序見 index.html（core.js 之後）；各檔共用全域變數，順序不能亂。
   圖示：Lucide 風格（24×24、單色 currentColor、圓角端點；路徑參考 Lucide，ISC 授權），全部內嵌，不連外。
   用法：icon("x") 回傳 <svg class="ic ic-x">…</svg>；HTML 裡寫 <i data-ic="x"></i>，載入時換成圖示。
   線寬、大小在 css/fx.css（.ic）。 */
const ICONS={
  inbox:'<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  minus:'<path d="M5 12h14"/>',
  gear:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  log:'<path d="M2 6h4M2 10h4M2 14h4M2 18h4"/><rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9.5 8h5M9.5 12H16M9.5 16H14"/>',
  timer:'<path d="M10 2h4M12 14l3-3"/><circle cx="12" cy="14" r="8"/>',
  coffee:'<path d="M10 2v2M14 2v2M6 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>',
  play:'<path d="M7 4.5v15a.8.8 0 0 0 1.2.7l12-7.5a.8.8 0 0 0 0-1.4l-12-7.5A.8.8 0 0 0 7 4.5z"/>',
  pause:'<path d="M9 5v14M15 5v14"/>',
  skip:'<path d="M5 5.2v13.6a.7.7 0 0 0 1.1.6l9.4-6.8a.7.7 0 0 0 0-1.2L6.1 4.6A.7.7 0 0 0 5 5.2zM19 5v14"/>',
  reset:'<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  refresh:'<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  pencil:'<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/><path d="m15 5 4 4"/>',
  upright:'<path d="M7 17 17 7M7 7h10v10"/>',
  grip:'<circle cx="9" cy="5.5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="18.5" r="1"/><circle cx="15" cy="5.5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="18.5" r="1"/>',
  max:'<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  min:'<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>',
  chevD:'<path d="m6 9 6 6 6-6"/>',
  chevR:'<path d="m9 18 6-6-6-6"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
  filter:'<path d="M10 20a1 1 0 0 0 .55.9l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .52-1.34L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.74 1.67l7.22 7.99A2 2 0 0 1 10 14z"/>',
  boxsel:'<path d="M5 3a2 2 0 0 0-2 2M19 3a2 2 0 0 1 2 2M21 19a2 2 0 0 1-2 2M5 21a2 2 0 0 1-2-2M9 3h1M9 21h1M14 3h1M14 21h1M3 9v1M21 9v1M3 14v1M21 14v1"/>',
  info:'<path d="M12 17v-6"/><path d="M12 7.5h.01"/>',
  file:'<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8M16 13H8M16 17H8"/>',
  web:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 9h20M6 6.5h.01M9 6.5h.01"/>',
  image:'<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
  link:'<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  fork:'<circle cx="12" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><path d="M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9M12 12v3"/>',
  cal:'<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  calPlus:'<path d="M8 2v4M16 2v4"/><path d="M21 12V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7"/><path d="M3 10h18M16 19h6M19 16v6"/>',
  box:'<rect width="17" height="17" x="3.5" y="3.5" rx="3.5"/>',
  boxCk:'<rect width="17" height="17" x="3.5" y="3.5" rx="3.5"/><path class="ck" pathLength="1" d="m8.5 12.3 2.4 2.4 4.6-5"/>',
  trash:'<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/>',
  copy:'<rect width="13" height="13" x="9" y="9" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  clip:'<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
  alert:'<path d="M12 16h.01M12 8v4"/><path d="M15.31 2a2 2 0 0 1 1.42.59l4.68 4.68A2 2 0 0 1 22 8.69v6.62a2 2 0 0 1-.59 1.42l-4.68 4.68a2 2 0 0 1-1.42.59H8.69a2 2 0 0 1-1.42-.59l-4.68-4.68A2 2 0 0 1 2 15.31V8.69a2 2 0 0 1 .59-1.42l4.68-4.68A2 2 0 0 1 8.69 2z"/>',
  up:'<path d="m5 12 7-7 7 7M12 19V5"/>',
  down:'<path d="M12 5v14M19 12l-7 7-7-7"/>'
};
function icon(n,cls){return `<svg class="ic ic-${n}${cls?" "+cls:""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[n]||""}</svg>`}
function hydrateIcons(root){(root||document).querySelectorAll("i[data-ic]").forEach(i=>{i.outerHTML=icon(i.dataset.ic,i.className)})}
hydrateIcons();

/* ---------- 動態小工具：只在使用者自己操作時播（不跟著 SSE 重畫重播），系統設定「減少動態效果」時全部略過 ---------- */
const calmMotion=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
/* 卡片收合／展開：先記下每張卡的位置，改版面，再讓其他卡從舊位置滑過去（FLIP），這張卡的高度跟著過渡 */
function wrFlip(mut,el){
  if(calmMotion()||!el){mut();return}
  const W=[...document.querySelectorAll("#grid > .w")],R=new Map(W.map(w=>[w,w.getBoundingClientRect()]));
  const wb=el.querySelector(":scope > .wb"),disp=wb?getComputedStyle(wb).display:"",h0=el.offsetHeight;
  mut();
  const h1=el.offsetHeight,ease="cubic-bezier(.2,.7,.2,1)",ms=200;
  W.forEach(w=>{if(w===el||w.classList.contains("full"))return;const a=R.get(w),b=w.getBoundingClientRect();if(!b.width)return;
    const dx=a.left-b.left,dy=a.top-b.top;if(Math.abs(dx)<1&&Math.abs(dy)<1)return;
    w.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:"none"}],{duration:ms,easing:ease})});
  if(h0===h1)return;
  const a=R.get(el),b=el.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top;
  if(h1<h0&&wb&&disp!=="none")wb.style.display=disp;   // 收合：內容留到動畫結束，跟著卡片一起被收進去
  const an=el.animate([{height:h0+"px",transform:`translate(${dx}px,${dy}px)`},{height:h1+"px",transform:"none"}],{duration:ms,easing:ease});
  const end=()=>{if(wb)wb.style.display=""};an.onfinish=end;an.oncancel=end;
}
/* 數字變了才彈一下（收件匣徽章） */
function wrBump(el){if(calmMotion()||!el)return;el.classList.remove("bump");void el.offsetWidth;el.classList.add("bump")}
/* 平移縮放檢視器右下角的 ＋／－／⟲ */
const VCTL=()=>`<div class="vctl"><button data-z="in" title="放大">${icon("plus")}</button><button data-z="out" title="縮小">${icon("minus")}</button><button data-z="fit" title="回預設大小">${icon("reset")}</button></div>`;
/* 一次性的動畫播完就拿掉 class：卡片收合／全螢幕會讓元素暫時 display:none，留著 class 會再播一次 */
document.addEventListener("animationend",e=>{const n=e.animationName,t=e.target;
  if(n==="wr-pop"){const r=t.closest&&t.closest(".ck-in");if(r){r.classList.remove("ck-in");r.style.removeProperty("--ckd")}}
  else if(n==="wr-drop"||n==="wr-rot-open"||n==="wr-rot-close"){const r=t.closest&&t.closest(".sl-in");if(r){r.classList.remove("sl-in");r.style.removeProperty("--sld")}}
  else if(n==="wr-bump")t.classList.remove("bump");
});
