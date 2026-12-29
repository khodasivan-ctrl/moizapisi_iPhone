// отмена и повтор
const hist=new Map(),baseChanged=changed;
const caret=()=>{const s=getSelection();if(!s.rangeCount||!area.contains(s.anchorNode))return null;const r=document.createRange();r.selectNodeContents(area);r.setEnd(s.anchorNode,s.anchorOffset);return r.toString().length};
function setCaret(n){
  if(n===null)return;
  const w=document.createTreeWalker(area,NodeFilter.SHOW_TEXT,t=>t.parentElement.closest('.att')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT);
  area.focus();let t,last=null;
  while((t=w.nextNode())){last=t;if(n<=t.length){getSelection().collapse(t,n);return}n-=t.length}
  if(last)getSelection().collapse(last,last.length);
}
changed=e=>{
  const id=cur,h=hist.get(id);baseChanged();if(!h)return;
  const html=area.innerHTML,now=Date.now();
  if(h.s[h.i].html===html)return;
  const typing=/^(insertText|delete)/.test(e?.inputType||''),merge=typing&&h.typing&&now-h.t<700&&h.i>0&&h.i===h.s.length-1;
  h.s.length=merge?h.i:h.i+1;h.s.push({html,pos:caret()});
  if(h.s.length>100)h.s.shift();
  h.i=h.s.length-1;h.t=now;h.typing=typing;buttons();
};
area.oninput=changed;
function step(d){
  const h=hist.get(cur),n=data.get(cur);
  if(!h||!n||n.deleted||!h.s[h.i+d])return;
  h.i+=d;h.typing=false;area.innerHTML=h.s[h.i].html;setCaret(h.s[h.i].pos);baseChanged();buttons();
}
const arrow=(title,path,d)=>{const b=document.createElement('button');b.title=title;b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+path+'"/></svg>';b.onmousedown=e=>e.preventDefault();b.onclick=()=>step(d);return b};
const undoBtn=arrow('Отменить (Ctrl+Z)','M9 5L4 10l5 5M4 10h10a6 6 0 010 12h-2',-1),redoBtn=arrow('Повторить (Ctrl+Shift+Z)','M15 5l5 5-5 5M20 10H10a6 6 0 000 12h2',1);
$('#tlist').after(undoBtn,redoBtn);
function buttons(){const h=hist.get(cur);undoBtn.disabled=!h||h.i===0;redoBtn.disabled=!h||h.i>=h.s.length-1}
const prevRender=render;
render=()=>{
  prevRender();
  const n=data.get(cur);
  if(n?.lock&&!unlocked.has(cur))hist.delete(cur);
  else if(n&&!hist.has(cur))hist.set(cur,{s:[{html:area.innerHTML,pos:null}],i:0,t:0});
  buttons();
};
$('#search').oninput=render;
document.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||(e.code!=='KeyZ'&&e.code!=='KeyY')||e.target.closest?.('input,textarea,dialog')||e.composedPath()[0]?.getRootNode?.()?.host?.tagName==='MATH-FIELD'||e.target.dataset?.kind==='math')return;
  e.preventDefault();step(e.code==='KeyY'||e.shiftKey?1:-1);
},true);
area.addEventListener('beforeinput',e=>{if(e.inputType==='historyUndo'||e.inputType==='historyRedo'){e.preventDefault();step(e.inputType==='historyUndo'?-1:1)}});

// размеры столбцов и строк таблицы
function edge(e){
  const td=e.target.closest?.('td');if(!td||!area.isContentEditable)return null;
  const r=td.getBoundingClientRect();
  if(r.right-e.clientX<7)return{td,col:true};
  if(r.bottom-e.clientY<7)return{td,col:false};
  return null;
}
let dragging=false;
area.addEventListener('pointermove',e=>{if(!dragging){const x=edge(e);area.style.cursor=x?(x.col?'col-resize':'row-resize'):''}});
area.addEventListener('pointerdown',e=>{
  const x=e.button===0&&edge(e);if(!x)return;
  e.preventDefault();dragging=true;
  const {td,col}=x,table=td.closest('table'),row=td.parentElement,index=td.cellIndex,x0=e.clientX,y0=e.clientY,w=td.offsetWidth,h=row.offsetHeight;
  if(col){
    const widths=[...table.rows[0].cells].map(c=>c.offsetWidth);
    for(const tr of table.rows)[...tr.cells].forEach((c,i)=>c.style.width=widths[i]+'px');
    table.style.tableLayout='fixed';table.style.width=widths.reduce((a,b)=>a+b,0)+'px';
  }
  const total=table.offsetWidth;
  const move=ev=>{
    if(col){const nw=Math.max(40,w+ev.clientX-x0);for(const tr of table.rows)if(tr.cells[index])tr.cells[index].style.width=nw+'px';table.style.width=total+nw-w+'px'}
    else row.style.height=Math.max(28,h+ev.clientY-y0)+'px';
  };
  const up=()=>{dragging=false;area.style.cursor='';removeEventListener('pointermove',move);removeEventListener('pointerup',up);changed()};
  addEventListener('pointermove',move);addEventListener('pointerup',up);
});
