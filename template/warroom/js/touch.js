/* 手機上的畫布與圖片卡（R 12-20：一進來是畫布就很難捲動頁面）
   手機（觸控＋窄螢幕）而且卡片沒有全螢幕時：
   - 一指＝捲動整頁（畫布不攔）
   - 兩指＝平移、捏合縮放畫布
   - 便利貼等元素不拖；要拖就按卡片的全螢幕，全螢幕裡和電腦一樣。 */
const phoneMQ=matchMedia("(pointer:coarse) and (max-width:700px)");
function phoneLite(vp){return phoneMQ.matches&&!vp.closest(".w.full,#ov")}
const phoneMark=()=>document.body.classList.toggle("phone",phoneMQ.matches);
phoneMark();phoneMQ.addEventListener("change",phoneMark);

let tp=null;   // 兩指手勢：{vp, mx, my, d}
const mid=t=>({x:(t[0].clientX+t[1].clientX)/2,y:(t[0].clientY+t[1].clientY)/2,d:Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY)});
document.addEventListener("touchstart",e=>{
  const vp=e.target.closest&&e.target.closest(".vp");
  if(!vp||!vp._pz||!phoneLite(vp))return;
  if(e.touches.length===2){e.preventDefault();const m=mid(e.touches);tp={vp,mx:m.x,my:m.y,d:m.d}}
  else if(e.touches.length===1&&!localStorage.getItem("wr.phoneTip")){localStorage.setItem("wr.phoneTip","1");
    toast("手機上：一指捲頁面，兩指移動或縮放畫布；要拖便利貼請按卡片右上角的全螢幕")}
},{passive:false});
document.addEventListener("touchmove",e=>{
  if(!tp)return;
  if(e.touches.length!==2){tp=null;return}
  e.preventDefault();
  const m=mid(e.touches),pz=tp.vp._pz,r=tp.vp.getBoundingClientRect();
  pz.go(pz.x+m.x-tp.mx,pz.y+m.y-tp.my);
  if(tp.d>10&&m.d>10)pz.zoomAt(m.x-r.left,m.y-r.top,m.d/tp.d);
  tp.mx=m.x;tp.my=m.y;tp.d=m.d;
},{passive:false});
document.addEventListener("touchend",e=>{if(tp&&e.touches.length<2)tp=null});
document.addEventListener("touchcancel",()=>{tp=null});

/* 手機上齒輪選單：原本靠右對齊齒輪，齒輪不在最右邊時會超出左邊（R 12-20 截圖）→ 窄螢幕改成貼齊畫面左右 */
document.getElementById("gearBtn").addEventListener("click",()=>{
  const m=gear.querySelector(".menu");if(!m)return;
  if(innerWidth<600){const r=gear.getBoundingClientRect();m.classList.add("menu-phone");m.style.top=(r.bottom+6)+"px"}
  else{m.classList.remove("menu-phone");m.style.top=""}});
