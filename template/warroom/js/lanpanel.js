/* 齒輪選單最下面：平板／手機連線（伺服器用 --lan 啟動才會顯示；只在這台電腦上看得到存取碼）。後端在 lan.py */
(async function(){
  const box=document.getElementById("wrLan");if(!box)return;
  let j;try{const r=await fetch("/api/lan",{cache:"no-store"});j=r.ok?await r.json():null}catch(e){j=null}
  if(!j||!j.on||j.remote||!j.url)return;
  const tip="同一個 Wi-Fi 的平板或手機：打開這個網址，輸入存取碼就能用（記住 30 天）。";
  box.innerHTML=`<div class="wl-h">${icon("web")} 平板連線<button type="button" class="vinfo wl-i" aria-label="說明" data-tip="${esc(tip)}">${icon("info")}</button></div>`+
    `<div class="wl-row"><code class="wl-url" title="${esc(j.url)}">${esc(j.url.replace(/^https?:\/\//,"").replace(/\/$/,""))}</code><button type="button" class="wl-cp" data-v="${esc(j.url)}" title="複製網址" aria-label="複製網址">${icon("copy")}</button></div>`+
    `<div class="wl-row"><span>存取碼</span><code class="wl-code">${esc(j.code)}</code></div>`;
  box.hidden=false;
  box.addEventListener("click",async e=>{const b=e.target.closest(".wl-cp");if(!b)return;
    try{await navigator.clipboard.writeText(b.dataset.v);toast("已複製網址")}catch(err){toast("複製不了，請照著輸入")}});
})();
