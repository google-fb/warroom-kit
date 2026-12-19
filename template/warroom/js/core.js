/* 戰情室：共用：標籤、顏色、跳脫、送出修改、全域狀態。
   載入順序見 index.html；各檔共用全域變數，順序不能亂。 */
const WR_VERSION="0.1.1";   // 版本號：顯示在齒輪選單最下面（R 12-19）
const LABEL={todo:"未開始",doing:"進行中",done:"完成",blocked:"卡住"};
const COLOR=s=>getComputedStyle(document.documentElement).getPropertyValue("--"+(s||"todo")).trim();
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
let BID=new URLSearchParams(location.search).get("b")||"";
const post=o=>fetch("/api?b="+encodeURIComponent(BID),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(o)});
let prev=null,cur=null,scale=1.25,dragging=null,busy=false;
