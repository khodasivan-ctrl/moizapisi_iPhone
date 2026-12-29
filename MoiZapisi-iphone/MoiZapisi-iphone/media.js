const urls=new Map();
const fileRec=async id=>(await tx('files','readonly',s=>s.get(id))).result;
const extOf=n=>(n.split('.').pop()||'').toLowerCase();
function kindOf(name,type=''){
  const e=extOf(name);
  if(type.startsWith('image/')||/^(png|jpe?g|gif|webp|bmp|svg|avif|ico)$/.test(e))return'image';
  if(type.startsWith('audio/')||/^(mp3|wav|ogg|oga|m4a|aac|flac|opus|weba)$/.test(e))return'audio';
  if(type.startsWith('video/')||/^(mp4|webm|ogv|mov|m4v|mkv|avi|wmv)$/.test(e))return'video';
  return'file';
}
const CSS=`<style>
:host{display:block;margin:10px 0;user-select:none;white-space:normal;font-size:15px}
.card{display:flex;align-items:center;gap:14px;max-width:420px;padding:12px 14px;border-radius:18px;background:linear-gradient(160deg,rgba(255,255,255,.14),rgba(255,255,255,.04));border:1px solid var(--edge);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 8px 20px rgba(0,0,0,.35);color:var(--text);cursor:pointer}
.ico{flex:none;width:46px;height:46px;border-radius:13px;display:grid;place-items:center;font-size:12px;font-weight:700;color:#fff;background:linear-gradient(145deg,var(--acc),color-mix(in srgb,var(--acc) 45%,#000));box-shadow:0 4px 10px rgba(0,0,0,.4)}
.info{min-width:0;flex:1}.info b,.info small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}small{color:var(--mute)}
button{border:0;cursor:pointer;color:inherit;background:none;font:inherit}
button.ico{border-radius:50%;font-size:17px;color:#fff;background:linear-gradient(145deg,var(--acc),color-mix(in srgb,var(--acc) 45%,#000))}
input{width:100%;margin:8px 0 0;accent-color:var(--acc);cursor:pointer}
.thumb{position:relative;display:inline-block;max-width:min(100%,340px);border-radius:18px;overflow:hidden;box-shadow:0 8px 22px rgba(0,0,0,.45);cursor:zoom-in}
.thumb img,.thumb video{display:block;max-width:100%;max-height:300px}
.play{position:absolute;inset:0;margin:auto;width:56px;height:56px;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;display:grid;place-items:center;font-size:22px}
.x{opacity:.45;padding:4px 6px}.x:hover{opacity:1}
.row{display:flex;align-items:flex-start;gap:4px}
</style>`;
const time=t=>isFinite(t)?String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0'):'--:--';
function open_(kind,url,name){
  const d=$('#view'),m=document.createElement(kind==='video'?'video':'img');
  m.src=url;if(kind==='video'){m.controls=true;m.autoplay=true}
  d.querySelector('.body').replaceChildren(m);d.querySelector('b').textContent=name;
  d.querySelector('.dl').onclick=async()=>{const a=document.createElement('a');a.href=url;a.download=name;a.click()};
  d.showModal();
}
async function draw(host){
  const root=host.attachShadow({mode:'open'}),name=host.dataset.name||'файл';
  const rec=await fileRec(host.dataset.id);
  if(!rec){root.innerHTML=CSS+'<small>Файл не найден</small>';return}
  if(!urls.has(host.dataset.id))urls.set(host.dataset.id,URL.createObjectURL(rec.blob));
  const url=urls.get(host.dataset.id);
  root.innerHTML=CSS+'<div class="row"><div class="box" style="min-width:0;flex:0 1 420px"></div><button class="x" title="Убрать из заметки">✕</button></div>';
  const box=root.querySelector('.box');
  root.querySelector('.x').onclick=()=>{host.remove();changed()};
  const card=()=>{
    box.innerHTML='<div class="card"><div class="ico"></div><div class="info"><b></b><small></small></div></div>';
    box.querySelector('.ico').textContent=extOf(name).slice(0,4).toUpperCase();
    box.querySelector('b').textContent=name;
    box.querySelector('small').textContent=extOf(name).toUpperCase()+' · '+(rec.blob.size/1048576).toFixed(1)+' МБ · нажмите, чтобы скачать';
    box.firstChild.onclick=()=>saveBlob(name,rec.blob);
  };
  const kind=host.dataset.kind;
  if(kind==='image'||kind==='video'){
    box.innerHTML='<div class="thumb"></div>';
    const m=document.createElement(kind==='video'?'video':'img');
    m.onerror=card;
    if(kind==='video'){m.preload='metadata';m.muted=true;m.onloadedmetadata=()=>{if(!m.videoWidth)card()}}
    m.src=kind==='video'?url+'#t=0.1':url;
    box.firstChild.append(m);
    if(kind==='video')box.firstChild.insertAdjacentHTML('beforeend','<span class="play">▶</span>');
    box.firstChild.onclick=()=>open_(kind,url,name);
  }else if(kind==='audio'){
    box.innerHTML='<div class="card" style="display:block;cursor:default"><div style="display:flex;align-items:center;gap:14px"><button class="ico">▶</button><div class="info"><b></b><small></small></div></div><input type="range" min="0" max="1000" value="0" aria-label="Перемотка"></div>';
    const a=new Audio(url),btn=box.querySelector('.ico'),bar=box.querySelector('input'),t=box.querySelector('small');
    box.querySelector('b').textContent=name.replace(/\.[^.]+$/,'');
    const tick=()=>{t.textContent=time(a.currentTime)+' / '+time(a.duration);bar.value=a.currentTime/a.duration*1000||0};
    a.onloadedmetadata=()=>{if(a.duration===Infinity){a.addEventListener('durationchange',()=>a.currentTime=0,{once:true});a.currentTime=1e101}tick()};a.ontimeupdate=a.ondurationchange=tick;
    const marks=document.createElement('div');box.firstChild.append(marks);
    const paint=()=>{
      const list=(host.dataset.marks||'').split(',').filter(Boolean).map(Number);
      const add=document.createElement('button');add.textContent='＋ метка';
      add.onclick=()=>{host.dataset.marks=[...new Set([...list,Math.floor(a.currentTime)])].sort((x,y)=>x-y).join(',');paint();changed()};
      marks.replaceChildren(add,...list.map(s=>{const b=document.createElement('button');b.textContent='⏱ '+time(s);b.title='Правая кнопка: удалить';b.onclick=()=>{a.currentTime=s;tick()};
        b.oncontextmenu=e=>{e.preventDefault();host.dataset.marks=list.filter(v=>v!==s).join(',');paint();changed()};return b}));
    };
    paint();a.onerror=card;
    a.onplay=()=>btn.textContent='❚❚';a.onpause=()=>btn.textContent='▶';
    btn.onclick=()=>{
      if(!a.paused)return a.pause();
      for(const p of players)p.pause();players.add(a);a.play();
    };
    bar.oninput=e=>{e.stopPropagation();if(isFinite(a.duration))a.currentTime=bar.value/1000*a.duration;tick()};
    new MutationObserver((m,o)=>{if(!host.isConnected){a.pause();players.delete(a);o.disconnect()}}).observe(area,{childList:true,subtree:true});
  }else card();
}
const players=new Set();
function attachment(id,name,kind){
  const d=document.createElement('div');d.className='att';d.contentEditable='false';
  Object.assign(d.dataset,{id,name,kind});d.textContent='📎 '+name;return d;
}
function hydrate(){
  for(const a of area.querySelectorAll('a[href^="#file-"]')){
    const name=a.textContent.replace('📎','').trim();
    a.replaceWith(attachment(a.getAttribute('href').slice(1),name,kindOf(name)));
  }
  for(const h of area.querySelectorAll('.att'))if(!h.shadowRoot)draw(h);
}
new MutationObserver(hydrate).observe(area,{childList:true,subtree:true});
area.addEventListener('click',e=>{if(e.target.tagName==='IMG')open_('image',e.target.src,e.target.alt||'фото.jpg')});
upload=async files=>{
  const id=cur;if(!id||!files.length)return;
  for(const f of files){
    status('Добавляю '+f.name+'…');
    try{
      const r=await (await claude.use('assets')).upload(f);
      const node=attachment(r.url.slice(1),f.name,kindOf(f.name,f.type));
      if(cur!==id){const n=data.get(id);if(n){n.html=(n.html??'')+node.outerHTML;persist(id)}continue}
      restore();
      let block=getSelection().anchorNode;
      while(block&&block!==area&&block.parentNode!==area)block=block.parentNode;
      const line=document.createElement('div');line.innerHTML='<br>';
      if(block&&block!==area)block.after(node,line);else area.append(node,line);
      getSelection().collapse(line,0);range=getSelection().getRangeAt(0).cloneRange();
      changed();
    }catch(e){status('Не удалось добавить: '+f.name)}
  }
};
$('#view').onclick=e=>{if(e.target===e.currentTarget||e.target.classList.contains('x'))e.currentTarget.close()};
$('#view').onclose=()=>$('#view .body').replaceChildren();

// перетаскивание границ колонок
{
const box=$('#app');
const grips=[['w1',$('#app nav'),150,360,200],['w2',$('#mid'),200,560,300]].map(([key,col,min,max,def])=>{
  const g=document.createElement('div');g.className='grip';g.title='Потяните, чтобы изменить ширину';
  const set=w=>{document.documentElement.style.setProperty('--'+key,w+'px');place()};
  if(ls.get(key))document.documentElement.style.setProperty('--'+key,ls.get(key)+'px');
  g.onpointerdown=e=>{
    e.preventDefault();g.classList.add('active');
    const x=e.clientX,w=col.offsetWidth;let now=w;
    const move=ev=>{now=Math.min(max,Math.max(min,w+ev.clientX-x));set(now)};
    const up=()=>{g.classList.remove('active');ls.set(key,now);removeEventListener('pointermove',move);removeEventListener('pointerup',up)};
    addEventListener('pointermove',move);addEventListener('pointerup',up);
  };
  g.ondblclick=()=>{ls.set(key,def);set(def)};
  box.append(g);return[g,col];
});
function place(){for(const [g,col] of grips){g.hidden=!col.offsetWidth;g.style.left=col.offsetLeft+col.offsetWidth-1+'px'}}
const ro=new ResizeObserver(place);ro.observe(box);for(const [,col] of grips)ro.observe(col);
new MutationObserver(place).observe(document.body,{attributes:true,attributeFilter:['class']});
}
