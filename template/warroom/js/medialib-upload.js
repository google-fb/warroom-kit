/* 媒體庫（二）上傳彈窗：把檔案（或整個資料夾）拖進來，或點一下選檔案（平板也能用）。
   mlUpload({})                    新增
   mlUpload({mode:"update",id})     重新匯入：換成新版本，標籤和描述保留
   一個一個傳，顯示進度。大檔案先問（建議直接搬進媒體庫資料夾）；內容和現有的一樣時，問要跳過還是當新版本。 */
function mlUpload(o){
  const upd=o.mode==="update";
  const ov=document.createElement("div");ov.className="ml-up-ov";
  ov.innerHTML=`<div class="ml-up" role="dialog" aria-modal="true" aria-label="上傳到媒體庫">
    <div class="ml-up-h"><b>${icon("box")} ${upd?"重新匯入："+esc(o.name||""):"上傳到媒體庫"}</b><button type="button" class="ml-up-x" aria-label="關閉">${icon("x")}</button></div>
    ${upd?"":`<label class="ml-src"><span>來源</span><input placeholder="檔案原本放在哪個資料夾（可以不填）"></label>`}
    <label class="ml-drop"><input type="file" ${upd?"":"multiple"} hidden>${icon("plus")}<b>${upd?"把新版本拖到這裡":"把檔案或資料夾拖到這裡"}</b><small>或點一下選檔案</small></label>
    <div class="ml-q-list"></div>
    <div class="ml-up-f"><button type="button" class="ml-up-done">完成</button></div></div>`;
  document.body.appendChild(ov);
  const box=ov.querySelector(".ml-up"),drop=ov.querySelector(".ml-drop"),inp=drop.querySelector("input"),list=ov.querySelector(".ml-q-list"),src=ov.querySelector(".ml-src input");
  let busy=false;const queue=[];
  // 點彈窗裡的東西不要關掉收件匣面板（它會在 document 上聽點擊）
  ov.addEventListener("click",e=>{e.stopPropagation();if(e.target===ov||e.target.closest(".ml-up-x,.ml-up-done"))close()});
  const kd=e=>{if(e.key==="Escape"&&!dlg.classList.contains("open")){e.stopImmediatePropagation();e.preventDefault();close()}};
  addEventListener("keydown",kd,true);
  function close(){if(busy&&!confirm("還在上傳，要關掉嗎？（已傳完的會留著）"))return;removeEventListener("keydown",kd,true);ov.remove()}
  inp.addEventListener("change",()=>{add([...inp.files].map(f=>({f,dir:""})));inp.value=""});
  ["dragenter","dragover"].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.add("over")}));
  ["dragleave","drop"].forEach(t=>drop.addEventListener(t,()=>drop.classList.remove("over")));
  drop.addEventListener("drop",async e=>{e.preventDefault();add(await mlDropped(e.dataTransfer))});
  ov.addEventListener("dragover",e=>e.preventDefault());ov.addEventListener("drop",e=>e.preventDefault());

  function add(fs){
    if(upd)fs=fs.slice(0,1);
    fs.forEach(x=>{const row=document.createElement("div");row.className="ml-q-it";
      row.innerHTML=`<span class="ml-q-n">${esc(x.f.name)}</span><span class="ml-q-s">${mlSize(x.f.size)}</span><span class="ml-q-st">等待</span><i class="ml-q-bar"><i></i></i>`;
      list.appendChild(row);queue.push(Object.assign(x,{row}))});
    run()}
  const st=(x,t,cls)=>{const s=x.row.querySelector(".ml-q-st");s.textContent=t;x.row.className="ml-q-it "+(cls||"")};
  async function run(){
    if(busy)return;busy=true;
    try{
      while(queue.length){
        const x=queue.shift();
        if(x.f.size>LIB.big){
          const k=await mlChoose(`「${x.f.name}」有 ${mlSize(x.f.size)}。大檔案建議直接搬到媒體庫資料夾，再按「掃描」：\n${LIB.dir}`,[["copy","複製路徑，我自己搬"],["up","仍然上傳","primary"]]);
          if(k==="copy"){try{await navigator.clipboard.writeText(LIB.dir);toast("已複製媒體庫資料夾路徑")}catch(e){toast("複製不了，請照著輸入")}}
          if(k!=="up"){st(x,"略過","skip");continue}}
        const source=upd?"":[(src&&src.value.trim())||"",x.dir].filter(Boolean).join("/");
        const q=new URLSearchParams({name:x.f.name,source,mode:upd?"update":"new"});if(upd)q.set("id",o.id);
        st(x,"上傳中","run");
        let j;try{j=await mlXhr("/api/library/upload?"+q,x.f,p=>x.row.querySelector(".ml-q-bar i").style.width=Math.round(p*100)+"%")}
        catch(err){st(x,"失敗："+err.message,"bad");continue}
        if(j.dup){
          const k=await mlChoose(`「${x.f.name}」和媒體庫裡的「${j.dupName}」內容一樣。`,[["skip","跳過"],["update","當成新版本更新","primary"]]);
          const r=await mlPost({act:"resolve",pending:j.pending,choice:k==="update"?"update":"skip",id:j.dup,name:j.name});
          st(x,r&&r.updated?"已更新成新版本":"已跳過（重複）",r&&r.updated?"ok":"skip");continue}
        st(x,upd?"已換成新版本":"完成","ok");
      }
    }finally{busy=false}
    if(upd&&list.querySelector(".ok"))setTimeout(close,600)}
}
/** 上傳一個檔案（XHR 才拿得到進度） */
function mlXhr(url,file,onp){
  return new Promise((res,rej)=>{const x=new XMLHttpRequest();x.open("POST",url);
    x.upload.onprogress=e=>{if(e.lengthComputable)onp(e.loaded/e.total)};
    x.onload=()=>{if(x.status===200){try{res(JSON.parse(x.responseText))}catch(e){rej(new Error("回應看不懂"))}}else rej(new Error(x.responseText||("HTTP "+x.status)))};
    x.onerror=()=>rej(new Error("連線中斷"));x.send(file)})}
/** 拖進來的東西：檔案直接用；資料夾展開裡面的檔案，dir＝資料夾名稱（當來源的一部分） */
async function mlDropped(dt){
  const out=[],items=[...(dt.items||[])].map(i=>i.webkitGetAsEntry&&i.webkitGetAsEntry()).filter(Boolean);
  if(!items.length)return [...dt.files].map(f=>({f,dir:""}));
  async function walk(en,dir){
    if(en.isFile){const f=await new Promise((r,j)=>en.file(r,j));if(!f.name.startsWith("."))out.push({f,dir});return}
    const rd=en.createReader();let batch;
    do{batch=await new Promise((r,j)=>rd.readEntries(r,j));for(const c of batch)await walk(c,dir?dir+"/"+en.name:en.name)}while(batch.length)}
  for(const en of items)await walk(en,"");
  return out}
