/* 手繪（一）SVG 小工具：開新圖、把筆跡點變成平滑路徑、讀進來時清理。不碰畫面，node 也能測。
   允許的標籤與屬性和 sketch.py 的 sanitize() 一樣（伺服器存檔時會再清一次）。 */
(function(root){
const NS="http://www.w3.org/2000/svg";
const TAGS=new Set(["svg","g","path","polyline","polygon","line","rect","circle","ellipse","text","tspan","defs","title","desc",
  "marker","linearGradient","radialGradient","stop","clipPath","mask","use","symbol"]);
const ATTRS=new Set(["id","class","d","points","x","y","x1","y1","x2","y2","cx","cy","r","rx","ry","width","height","viewBox",
  "preserveAspectRatio","transform","fill","fill-opacity","fill-rule","stroke","stroke-width","stroke-opacity","stroke-linecap",
  "stroke-linejoin","stroke-dasharray","stroke-miterlimit","opacity","font-size","font-family","font-weight","text-anchor",
  "dominant-baseline","dx","dy","offset","stop-color","stop-opacity","markerWidth","markerHeight","refX","refY","orient",
  "markerUnits","gradientUnits","clip-path","mask","marker-start","marker-mid","marker-end","vector-effect","paint-order",
  "href","data-by","data-t","version"]);

/** 空白畫紙：白底（深色主題下筆跡也看得清楚），底色那塊標 data-by="bg"，橡皮擦不會擦到 */
function blank(w,h){w=w||1200;h=h||800;
  return `<svg xmlns="${NS}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect data-by="bg" x="0" y="0" width="${w}" height="${h}" fill="#ffffff"/></svg>`}

/** 筆跡點 [[x,y],…] → 平滑的 path d（中點二次曲線；一個點畫成小圓點） */
function smooth(P){
  const f=n=>Math.round(n*10)/10;
  if(!P.length)return "";
  if(P.length===1){const[x,y]=P[0];return `M${f(x)} ${f(y)}l0.1 0`}
  if(P.length===2)return `M${f(P[0][0])} ${f(P[0][1])}L${f(P[1][0])} ${f(P[1][1])}`;
  let d=`M${f(P[0][0])} ${f(P[0][1])}`;
  for(let i=1;i<P.length-1;i++){const mx=(P[i][0]+P[i+1][0])/2,my=(P[i][1]+P[i+1][1])/2;d+=`Q${f(P[i][0])} ${f(P[i][1])} ${f(mx)} ${f(my)}`}
  const L=P[P.length-1];return d+`L${f(L[0])} ${f(L[1])}`}

/** 太密的點去掉（距離小於 minD 的略過），檔案小、線也比較順 */
function thin(P,minD){minD=minD||1.5;const out=[];
  for(const p of P){const q=out[out.length-1];if(!q||Math.hypot(p[0]-q[0],p[1]-q[1])>=minD)out.push(p)}
  if(P.length&&out[out.length-1]!==P[P.length-1])out.push(P[P.length-1]);return out}

function safeVal(v){const low=String(v).replace(/\s/g,"").toLowerCase();
  return !low.includes("url(")||low.split("url(").slice(1).every(x=>x.startsWith("#"))}

/** 清理一個 SVG 元素樹（就地改）：不在清單的標籤整個拿掉，不在清單的屬性拿掉，href 只能是 #id */
function clean(el){
  [...el.children].forEach(ch=>{if(ch.namespaceURI!==NS||!TAGS.has(ch.localName))ch.remove();else clean(ch)});
  [...el.attributes].forEach(a=>{const n=a.localName;
    if(!ATTRS.has(n)||!safeVal(a.value)){el.removeAttributeNode(a);return}
    if(n==="href"&&(a.namespaceURI||!a.value.startsWith("#"))){el.removeAttributeNode(a);if(a.value.startsWith("#"))el.setAttribute("href",a.value)}});
  return el}

/** SVG 文字 → 清理過的 <svg> 元素（給畫板用）；壞掉的就回 null */
function parse(text){
  if(typeof DOMParser==="undefined")return null;
  const doc=new DOMParser().parseFromString(String(text||""),"image/svg+xml");
  const svg=doc.documentElement;
  if(!svg||svg.localName!=="svg"||svg.namespaceURI!==NS||doc.getElementsByTagName("parsererror").length)return null;
  clean(svg);
  if(!svg.getAttribute("viewBox")){const w=parseFloat(svg.getAttribute("width"))||1200,h=parseFloat(svg.getAttribute("height"))||800;svg.setAttribute("viewBox",`0 0 ${w} ${h}`)}
  return document.importNode(svg,true)}

function serialize(svg){const c=svg.cloneNode(true);c.removeAttribute("style");c.removeAttribute("class");
  return new XMLSerializer().serializeToString(c)}

const api={NS,blank,smooth,thin,clean,parse,serialize,safeVal};
root.SketchSVG=api;
if(typeof module!=="undefined")module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
