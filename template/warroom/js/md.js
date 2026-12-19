/* 戰情室：Markdown 轉 HTML（自己寫的小型安全版，不用外部函式庫、不連網）。
   安全：所有文字先跳脫；Markdown 裡的 HTML 一律當文字顯示；連結只接受 http(s)、mailto、相對路徑。
   支援：標題、段落、粗體／斜體／刪除線、行內程式碼、程式碼區塊、引言、有序／無序清單（可巢狀）、
   連結（另開分頁）、圖片網址、分隔線、表格、待辦勾選框 - [ ] / - [x]。
   勾選框帶 data-ln＝原文第幾行（0 起算），mdToggle(src, ln) 切換那一行的 [ ]／[x]。 */
(function(root){
const ESC={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
const escH=s=>String(s).replace(/[&<>"']/g,c=>ESC[c]);
const unesc=s=>s.replace(/&(amp|lt|gt|quot|#39);/g,(m,k)=>({amp:"&",lt:"<",gt:">",quot:'"',"#39":"'"}[k]));
const P0="\uE000",P1="\uE001";

/* 連結／圖片網址：只放行 http(s)、mailto（圖片不含 mailto）、相對路徑；其他（javascript: data: vbscript: …）不給連結 */
function safeUrl(u,img){
  u=String(u||"").replace(/[\u0000-\u0020\u007f-\u009f]/g,"");
  if(!u)return null;
  if(/^https?:\/\//i.test(u))return u;
  if(!img&&/^mailto:/i.test(u))return u;
  const c=u.indexOf(":"),cut=u.search(/[\/?#]/);
  if(/&#|&colon;/i.test(u))return null;   // 用 HTML 實體藏協定的：不給連結
  if(c===-1||(cut!==-1&&cut<c))return u;   // 相對路徑（冒號出現在 / ? # 之後不算協定）
  return null;
}

/* ---------- 行內 ---------- */
function inline(src,noLinks){
  const keep=[];const put=h=>P0+(keep.push(h)-1)+P1;
  let s=String(src).replace(/[\uE000\uE001]/g,"");
  s=s.replace(/\\([\\`*_{}\[\]()#+\-.!|~>])/g,(m,c)=>put(escH(c)));                 // \* 之類：照字面
  s=s.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g,(m,f,c)=>put("<code>"+escH(c.replace(/^ (.*) $/,"$1"))+"</code>"));
  if(!noLinks){
    s=s.replace(/!\[([^\]\n]*)\]\(\s*<?([^\s)<>]+)>?(?:\s+"([^"\n]*)")?\s*\)/g,(m,alt,u,t)=>{
      const v=safeUrl(u,true);if(!v)return put(escH(m));
      return put(`<img src="${escH(v)}" alt="${escH(alt)}"${t?` title="${escH(t)}"`:""} loading="lazy" referrerpolicy="no-referrer">`)});
    s=s.replace(/\[((?:[^\[\]\n]|\[[^\[\]\n]*\])+)\]\(\s*<?([^\s)<>]+)>?(?:\s+"([^"\n]*)")?\s*\)/g,(m,txt,u,t)=>{
      const v=safeUrl(u,false);if(!v)return put(escH("["))+txt+put(escH("]("+u+")"));
      return put(`<a href="${escH(v)}" target="_blank" rel="noopener noreferrer"${t?` title="${escH(t)}"`:""}>`)+txt+put("</a>")});
    s=s.replace(/<((?:https?:\/\/|mailto:)[^\s<>]+)>/gi,(m,u)=>put(`<a href="${escH(u)}" target="_blank" rel="noopener noreferrer">${escH(u)}</a>`));
    s=s.replace(/(^|[^\w\/"'=\uE001])(https?:\/\/[^\s<>\uE000]+[^\s<>\uE000.,;:!?)\]'"，。；：！？）」』])/gi,(m,pre,u)=>pre+put(`<a href="${escH(u)}" target="_blank" rel="noopener noreferrer">${escH(u)}</a>`));
  }
  s=escH(s);
  // 強調只在同一行內、最長 400 字（避免長段落沒有收尾記號時跑很久）
  s=s.replace(/\*\*\*(?=\S)([^\n]{0,400}?\S)\*\*\*/g,"<strong><em>$1</em></strong>");
  s=s.replace(/\*\*(?=\S)([^\n]{0,400}?\S)\*\*/g,"<strong>$1</strong>")
     .replace(/(^|[^\w])__(?=\S)([^\n]{0,400}?\S)__(?![\w])/g,"$1<strong>$2</strong>")
     .replace(/\*(?=[^\s*])([^\n]{0,400}?[^\s*])\*/g,"<em>$1</em>")
     .replace(/\*(?=[^\s*])([^*\n])\*/g,"<em>$1</em>")
     .replace(/(^|[^\w])_(?=[^\s_])([^\n]{0,400}?[^\s_]|[^\s_])_(?![\w])/g,"$1<em>$2</em>")
     .replace(/~~(?=\S)([^\n]{0,400}?\S)~~/g,"<del>$1</del>");
  s=s.replace(/( {2,}|\\)?\n/g,"<br>");
  for(let i=0;i<4&&s.indexOf(P0)!==-1;i++)s=s.replace(/\uE000(\d+)\uE001/g,(m,n)=>keep[+n]);
  return s;
}

/* ---------- 區塊 ---------- */
const RE={
  fence:/^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)/,
  head:/^ {0,3}(#{1,6})(?:\s+(.*?))?\s*#*\s*$/,
  hr:/^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/,
  quote:/^ {0,3}>/,
  item:/^([ \t]*)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/,
  emptyItem:/^([ \t]*)([-*+]|\d{1,9}[.)])[ \t]*$/,
  tsep:/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/,
  task:/^\[([ xX])\][ \t]+([\s\S]*)$/,
};
const ind=s=>{let n=0;for(const c of s){if(c===" ")n++;else if(c==="\t")n+=4;else break}return n};
const isItem=l=>RE.item.test(l)||RE.emptyItem.test(l);
function startsBlock(l){return RE.fence.test(l)||RE.head.test(l)&&/^ {0,3}#{1,6}(\s|$)/.test(l)||RE.hr.test(l)||RE.quote.test(l)||isItem(l)}
function cells(l){
  let t=l.trim();if(t.startsWith("|"))t=t.slice(1);if(t.endsWith("|")&&!t.endsWith("\\|"))t=t.slice(0,-1);
  const out=[];let cur="";
  for(let i=0;i<t.length;i++){if(t[i]==="\\"&&t[i+1]==="|"){cur+="\\|";i++}else if(t[i]==="|"){out.push(cur);cur=""}else cur+=t[i]}
  out.push(cur);return out.map(c=>c.trim());
}

/* lines：[{t:文字, n:原文行號}]；depth 防止惡意深層巢狀 */
function blocks(L,depth){
  let out="",i=0;
  while(i<L.length){
    const l=L[i].t;
    if(!l.trim()){i++;continue}
    let m;
    if((m=RE.fence.exec(l))){                                   // ``` 程式碼區塊
      const f=m[1],lang=m[2],pad=ind(l),code=[];i++;
      while(i<L.length&&!new RegExp("^ {0,3}"+f[0]+"{"+f.length+",}\\s*$").test(L[i].t)){code.push(L[i].t.replace(new RegExp("^ {0,"+pad+"}"),""));i++}
      i++;
      out+=`<pre><code${lang?` class="lang-${escH(lang)}"`:""}>${escH(code.join("\n"))}</code></pre>`;continue}
    if(RE.hr.test(l)){out+="<hr>";i++;continue}
    if((m=RE.head.exec(l))&&/^ {0,3}#{1,6}(\s|$)/.test(l)){const n=m[1].length;out+=`<h${n}>${inline(m[2]||"")}</h${n}>`;i++;continue}
    if(RE.quote.test(l)){                                        // > 引言
      const q=[];
      while(i<L.length&&L[i].t.trim()&&(RE.quote.test(L[i].t)||q.length&&!startsBlock(L[i].t))){q.push({t:L[i].t.replace(/^ {0,3}> ?/,""),n:L[i].n});i++}
      out+="<blockquote>"+(depth<6?blocks(q,depth+1):escH(q.map(x=>x.t).join("\n")))+"</blockquote>";continue}
    if(l.includes("|")&&i+1<L.length&&RE.tsep.test(L[i+1].t)&&L[i+1].t.includes("-")){   // 表格
      const H=cells(l),al=cells(L[i+1].t).map(c=>/^:-+:$/.test(c)?"center":/-:$/.test(c)?"right":/^:-/.test(c)?"left":"");
      const st=k=>al[k]?` style="text-align:${al[k]}"`:"";
      let h=`<div class="mdtw"><table><thead><tr>${H.map((c,k)=>`<th${st(k)}>${inline(c)}</th>`).join("")}</tr></thead><tbody>`;i+=2;
      while(i<L.length&&L[i].t.trim()&&L[i].t.includes("|")&&!startsBlock(L[i].t)){
        const C=cells(L[i].t);h+="<tr>"+H.map((_,k)=>`<td${st(k)}>${inline(C[k]||"")}</td>`).join("")+"</tr>";i++}
      out+=h+"</tbody></table></div>";continue}
    if(isItem(l)){                                               // 清單
      const r=list(L,i,depth);out+=r.html;i=r.i;continue}
    const p=[];                                                  // 段落
    while(i<L.length&&L[i].t.trim()&&!(p.length&&startsBlock(L[i].t))&&!(p.length&&L[i].t.includes("|")&&i+1<L.length&&RE.tsep.test(L[i+1].t))){p.push(L[i].t.trim());i++}
    if(!p.length){p.push(l.trim());i++}
    out+=`<p>${inline(p.join("\n"))}</p>`;
  }
  return out;
}

function list(L,i,depth){
  const first=RE.item.exec(L[i].t)||RE.emptyItem.exec(L[i].t),base=ind(first[1]),ordered=/\d/.test(first[2]);
  const items=[];let blank=false;
  while(i<L.length){
    const l=L[i].t;
    if(!l.trim()){blank=true;if(items.length)items[items.length-1].kids.push({t:"",n:L[i].n});i++;continue}
    const m=RE.item.exec(l)||RE.emptyItem.exec(l),n=ind(l);
    if(m&&n<base+2&&n>=base){                                     // 同一層的新項目
      if(/\d/.test(m[2])!==ordered)break;
      items.push({ln:L[i].n,num:parseInt(m[2],10),head:m[3]||"",kids:[]});blank=false;i++;continue}
    if(!items.length||n<base)break;
    if(n>=base+2){items[items.length-1].kids.push({t:l.replace(new RegExp("^[ \\t]{0,"+(base+2)+"}"),""),n:L[i].n});i++;continue}   // 縮排：屬於上一項（子清單或續行）
    if(blank||startsBlock(l))break;
    items[items.length-1].kids.push({t:l.trim(),n:L[i].n,lazy:true});i++;   // 沒縮排的續行
  }
  const tag=ordered?"ol":"ul",start=ordered&&items[0].num!==1?` start="${items[0].num}"`:"";
  let h=`<${tag}${start}${items.some(x=>RE.task.test(x.head))?' class="mdtl"':""}>`;
  items.forEach(it=>{
    let head=it.head,box="",cls="";
    const t=RE.task.exec(head);
    if(t){const on=t[1]!==" ";box=`<input type="checkbox" class="mdck" data-ln="${it.ln}"${on?" checked":""} title="點一下勾選／取消">`;head=t[2];cls=` class="mdti${on?" on":""}"`}
    // 續行併進第一段；其餘（子清單、程式碼…）照區塊處理
    const lead=[head];let k=0;
    while(k<it.kids.length&&it.kids[k].t.trim()&&!startsBlock(it.kids[k].t)){lead.push(it.kids[k].t.trim());k++}
    const rest=it.kids.slice(k);
    h+=`<li${cls}>${box}${t?"<span>":""}${inline(lead.join("\n"))}${t?"</span>":""}${rest.length?(depth<6?blocks(rest,depth+1):escH(rest.map(x=>x.t).join("\n"))):""}</li>`;
  });
  return {html:h+`</${tag}>`,i};
}

function mdRender(src){
  const L=String(src??"").replace(/\r\n?/g,"\n").split("\n").map((t,n)=>({t,n}));
  return blocks(L,0);
}

/* 勾選框：切換原文第 ln 行的 [ ]／[x]；那一行不是待辦項目就原樣回傳 */
function mdToggle(src,ln){
  const nl=/\r\n/.test(src)?"\r\n":"\n",L=String(src).split(/\r?\n/);
  const m=/^([ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[)([ xX])(\][ \t]+.*)$/.exec(L[ln]||"");
  if(!m||!mdRender(src).includes(`data-ln="${ln}"`))return src;   // 只切換畫面上真的有勾選框的那一行（程式碼區塊裡的不算）
  L[ln]=m[1]+(m[2]===" "?"x":" ")+m[3];
  return L.join(nl);
}

root.mdRender=mdRender;root.mdToggle=mdToggle;root.mdSafeUrl=safeUrl;
if(typeof module!=="undefined")module.exports={mdRender,mdToggle,safeUrl};
})(typeof window!=="undefined"?window:globalThis);
