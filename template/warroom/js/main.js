/* 戰情室：啟動：連上伺服器、開始接收更新。
   載入順序見 index.html；各檔共用全域變數，順序不能亂。 */
attachViewer(document.getElementById("cvVp"));
setScale(1.25,false);setTheme("auto",false);fitCols();applyLayout();
const es=new EventSource("/events?b="+encodeURIComponent(BID)),dot=document.getElementById("dot");
es.onopen=()=>dot.classList.add("on");
es.onmessage=ev=>{try{render(JSON.parse(ev.data))}catch(e){console.error(e)}};
es.onerror=()=>dot.classList.remove("on");
