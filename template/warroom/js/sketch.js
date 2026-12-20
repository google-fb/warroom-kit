/* 手繪（三）接到戰情室：新增選單的「手繪」、圖片卡上的鉛筆、存檔、AI 改檔後的自動更新。
   畫板本身在 sketch-pad.js，SVG 工具在 sketch-svg.js，伺服器端在 sketch.py。
   資料：頁面卡（images）或畫布元素（ideas kind=image）有 sketch:true；伺服器送來的 v＝SVG 檔的修改時間。 */
function sketchSrc(it){return it.src+(it.sketch&&it.v?(it.src.includes("?")?"&":"?")+"v="+it.v:"")}
function sketchItem(where,id){const L=where==="canvas"?(cur&&cur.ideas)||[]:(cur&&cur.images)||[];return L.find(x=>x.id===id&&x.sketch)}
const sketchPenHTML=(where,id)=>`<button class="ib skpen" data-w="${where}" data-id="${esc(id)}" title="接著畫／修改這張手繪">${icon("pencil")}</button>`;

async function sketchPost(o){
  const r=await fetch("/api/sketch?b="+encodeURIComponent(BID),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(o)});
  if(!r.ok){toast("存檔失敗："+await r.text());return null}return r.json()}

function sketchNew(to){
  SketchPad.open({title:"手繪",svg:"",onSave:async(svg,title)=>{
    const j=await sketchPost({act:"new",to,title,svg});if(!j)return false;
    toast("已存成手繪圖："+title+(to==="canvas"?"（畫布）":"（頁面）"));return true}})}

async function sketchEdit(where,id){
  const it=sketchItem(where,id);if(!it)return toast("找不到這張手繪圖");
  let text="";try{const r=await fetch(sketchSrc(it),{cache:"no-store"});text=r.ok?await r.text():""}catch(e){}
  if(!text)return toast("讀不到這張手繪圖的檔案");
  const v0=it.v;
  SketchPad.open({title:it.title,svg:text,onSave:async(svg,title)=>{
    const now=sketchItem(where,id);
    if(now&&now.v!==v0&&!await ask("這張圖在你畫的時候被改過（可能是 AI），存檔會蓋掉那次修改。還是要存嗎？",{ok:"存檔"}))return false;
    const j=await sketchPost({act:"save",where,id,svg,title});if(!j)return false;
    toast("已存檔："+title);return true}})}

document.addEventListener("click",e=>{const b=e.target.closest(".skpen");if(!b)return;
  e.preventDefault();e.stopPropagation();sketchEdit(b.dataset.w,b.dataset.id)},true);
