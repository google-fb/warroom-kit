/* 連結不離開戰情室（R 12-19）
   Claude 桌面版的瀏覽器窗格不讓網頁自己開新分頁：連本機的連結會在原分頁導走；外部連結開的新分頁蓋在前面，
   看起來也像整頁被導走。所以 target=_blank 的連結（Markdown、收件匣）由戰情室接手：
   - 本機網頁（127.0.0.1／localhost）→ 開在戰情室裡的視窗（右上角 × 關掉就回到原本的畫面）
   - 外部網站 → 請本機伺服器用預設瀏覽器開新分頁（/api/open）；不行才退回瀏覽器自己開
   戰情室不是在本機看的（別台電腦連進來）時，外部連結照瀏覽器原本的做法。 */
const LOCAL_HOSTS=new Set(["127.0.0.1","localhost","[::1]"]);
const boardIsLocal=LOCAL_HOSTS.has(location.hostname);
async function openOutside(u){
  try{const r=await fetch("/api/open",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:u})});
    if(r.ok){toast("已用瀏覽器開新分頁："+new URL(u).host);return true}}catch(e){}
  return false}
function openLinkView(u){
  const x=new URL(u),own=x.origin===location.origin||x.origin===EMB,src=own?x.pathname+x.search+x.hash:x.href;   // 戰情室自己的頁面走內嵌專用的連接埠（小工具才拿得到看板資料）
  const shown=(own?"":x.host)+x.pathname+x.search;
  ov.innerHTML=`<div class="ovh"><b title="${esc(x.href)}">${icon("link")} ${esc(shown)}</b><button class="ovr" title="重新載入">${icon("refresh")}</button>`+
    `<button class="ovout" title="用瀏覽器開新分頁">${icon("upright")} 用瀏覽器開</button><button class="ovx" title="關閉（Esc）">${icon("x")}</button></div>`+
    `<div class="ovb">${frameHTML(src,shown)}</div>`;
  ov.dataset.url=x.href;ov.classList.add("open")}
ov.addEventListener("click",e=>{if(!e.target.closest(".ovout"))return;const u=ov.dataset.url;
  if(u)openOutside(u).then(ok=>{if(!ok)window.open(u,"_blank","noopener")})});
document.addEventListener("click",e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const a=e.target.closest('a[target="_blank"][href]');if(!a||a.closest("#ov .ovh"))return;
  let x;try{x=new URL(a.getAttribute("href"),location.href)}catch(err){return}
  if(x.protocol!=="http:"&&x.protocol!=="https:")return;   // mailto: 等照舊
  const local=x.origin===location.origin||(boardIsLocal&&LOCAL_HOSTS.has(x.hostname));
  if(!local&&!boardIsLocal)return;
  e.preventDefault();
  if(local)return openLinkView(x.href);
  openOutside(x.href).then(ok=>{if(!ok)window.open(x.href,"_blank","noopener")});
},true);
