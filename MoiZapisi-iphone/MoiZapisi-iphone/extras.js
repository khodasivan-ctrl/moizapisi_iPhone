const P={math:'M18 5H6l6 7-6 7h12',draw:'M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3',mic:'M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3',lock:'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3',unlock:'M6 11h12v9H6zM8 11V8a4 4 0 017.5-2',bell:'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4'};
const ib=(id,icon,title,fn)=>{const b=document.createElement('button');b.id=id;b.title=title;b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+P[icon]+'"/></svg>';b.onclick=fn;return b};
const make=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e};

// общее окно
const dlg=make('dialog',{className:'box'});document.body.append(dlg);
function ask(title,nodes,value){return new Promise(res=>{
  let out=null;
  dlg.replaceChildren(make('h3',{textContent:title}),...nodes,make('div',{className:'btns'},
    make('button',{textContent:'Отмена',onclick:()=>dlg.close()}),
    make('button',{textContent:'Готово',className:'main',onclick:()=>{out=value();dlg.close()}})));
  dlg.onclose=()=>res(out);dlg.showModal();
})}
function putBlock(node){
  restore();let b=getSelection().anchorNode;
  while(b&&b!==area&&b.parentNode!==area)b=b.parentNode;
  const line=make('div');line.innerHTML='<br>';
  if(b&&b!==area)b.after(node,line);else area.append(node,line);
  changed();
}

// формулы
async function formula(host){
  if(!cur)return;
  const t=make('textarea',{rows:3,value:host?.dataset.tex||''}),view=make('div',{className:'prev'});
  const draw_=()=>view.innerHTML=katex.renderToString(t.value,{output:'mathml',displayMode:true,throwOnError:false});
  t.oninput=draw_;draw_();
  const keys=make('div',{className:'btns'},...[['дробь','\\frac{a}{b}'],['√','\\sqrt{x}'],['степень','x^{2}'],['∫','\\int_{a}^{b} f(x)\\,dx'],['lim','\\lim_{x\\to 0}'],['Σ','\\sum_{n=1}^{\\infty}'],['′',"f'(x)"]].map(([n,v])=>make('button',{textContent:n,onclick:()=>{t.setRangeText(v,t.selectionStart,t.selectionEnd,'end');t.focus();draw_()}})));
  const tex=await ask('Формула',[keys,t,view],()=>t.value.trim());
  if(!tex)return;
  if(host){const n=attachment('','Формула','math');n.dataset.tex=tex;host.replaceWith(n);changed()}
  else{const n=attachment('','Формула','math');n.dataset.tex=tex;putBlock(n)}
}
const baseDraw=draw;
draw=host=>{
  if(host.dataset.kind!=='math')return baseDraw(host);
  const r=host.attachShadow({mode:'open'});
  r.innerHTML='<style>:host{display:block;margin:10px 0;font-size:1.25em;cursor:pointer;user-select:none}</style>'+katex.renderToString(host.dataset.tex,{output:'mathml',displayMode:true,throwOnError:false});
  host.onclick=()=>{if(area.isContentEditable)formula(host)};
};

// рисование
async function sketch(){
  if(!cur)return;
  const c=make('canvas',{width:1200,height:700}),g=c.getContext('2d');
  const clear=()=>{g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height)};clear();
  const color=make('input',{type:'color',value:'#1d1830'}),size=make('input',{type:'range',min:2,max:40,value:4});
  let erase=false,last=null;
  const at=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height]};
  const line=(a,b)=>{g.strokeStyle=erase?'#fff':color.value;g.lineWidth=size.value*(erase?4:1);g.lineCap='round';g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()};
  c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);last=at(e);line(last,last)};
  c.onpointermove=e=>{if(last){const p=at(e);line(last,p);last=p}};
  c.onpointerup=()=>last=null;
  const rub=make('button',{textContent:'Ластик',onclick:()=>{erase=!erase;rub.classList.toggle('on',erase)}});
  const ok=await ask('Рисунок',[make('div',{className:'btns'},color,size,rub,make('button',{textContent:'Очистить',onclick:clear})),c],()=>true);
  if(ok)c.toBlob(b=>upload([new File([b],'Рисунок.png',{type:'image/png'})]));
}

// диктофон
let rec=null;
async function record(){
  const btn=$('#mic');
  if(rec)return rec.stop();
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true}),parts=[],target=cur;
    rec=new MediaRecorder(stream);
    rec.ondataavailable=e=>parts.push(e.data);
    rec.onstop=()=>{
      const rec_type=rec.mimeType;stream.getTracks().forEach(t=>t.stop());rec=null;btn.classList.remove('rec');
      if(data.has(target))open(target);else create('Запись');
      const type=rec_type.split(';')[0]||'audio/webm';
      upload([new File(parts,'Запись '+new Date().toLocaleString('ru-RU').replace(/[:,]/g,'-')+(type.includes('mp4')?'.m4a':'.webm'),{type})]);
    };
    rec.start();btn.classList.add('rec');status('Идёт запись. Нажмите микрофон ещё раз, чтобы остановить');
  }catch(e){status('Микрофон недоступен: разрешите доступ')}
}

// пароли
const unlocked=new Map();
const b64=u=>{let s='';u=new Uint8Array(u);for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function keyFor(pass,salt){
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
window.seal=async(id,v)=>{
  const k=unlocked.get(id);if(!k)return v;
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},k.key,new TextEncoder().encode(JSON.stringify({html:v.html??null,text:v.text})));
  return{...v,html:'',text:'🔒 Защищённая заметка',lock:{salt:k.salt,iv:b64(iv),ct:b64(ct)}};
};
const field=ph=>make('input',{type:'password',placeholder:ph});
async function relock(id){
  if(!unlocked.has(id)||!data.has(id)){unlocked.delete(id);return}
  clearTimeout(timers.get(id));timers.delete(id);
  const s=await seal(id,data.get(id));data.set(id,s);unlocked.delete(id);persist(id);delete area.dataset.src;render();
}
async function protect(){
  const id=cur,n=data.get(id);if(!n)return;
  if(unlocked.has(id))return relock(id);
  if(n.lock)return unlock();
  const a=field('Пароль'),b=field('Повторите пароль');
  const p=await ask('Пароль на заметку',[make('p',{textContent:'Забытый пароль восстановить нельзя. Фото и файлы не шифруются.'}),a,b],()=>a.value&&a.value===b.value?a.value:'');
  if(p===null)return;if(!p)return status('Пароли пустые или не совпали');
  const salt=crypto.getRandomValues(new Uint8Array(16));
  unlocked.set(id,{key:await keyFor(p,salt),salt:b64(salt)});await relock(id);
}
async function unlock(){
  const id=cur,n=data.get(id),a=field('Пароль');
  const p=await ask('Открыть заметку',[a],()=>a.value);if(!p)return;
  try{
    const key=await keyFor(p,un(n.lock.salt));
    const o=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un(n.lock.iv)},key,un(n.lock.ct))));
    unlocked.set(id,{key,salt:n.lock.salt});
    const open_note={...n,text:o.text};if(o.html===null)delete open_note.html;else open_note.html=o.html;
    data.set(id,open_note);delete area.dataset.src;render();
  }catch(e){status('Неверный пароль')}
}
async function unprotect(){const id=cur,n=data.get(id);unlocked.delete(id);delete n.lock;persist(id);render()}

// напоминания
async function remind(){
  const id=cur,n=data.get(id);if(!n)return;
  const i=make('input',{type:'datetime-local'});
  if(n.remind)i.value=new Date(n.remind-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,16);
  const v=await ask('Напоминание',[make('p',{textContent:'Сработает, пока блокнот открыт. Пустое поле убирает напоминание.'}),i],()=>i.value);
  if(v===null)return;
  if(v){n.remind=new Date(v).getTime();if(window.Notification)Notification.requestPermission()}else delete n.remind;
  persist(id);render();
}
setInterval(()=>{
  if(dlg.open)return;
  for(const [id,n] of data){
    if(!n.remind||n.remind>Date.now()||n.deleted)continue;
    delete n.remind;persist(id);
    const title=n.text.split('\n')[0]||'Заметка';
    if(window.Notification?.permission==='granted')new Notification('Мои записи',{body:title});
    ask('Напоминание',[make('p',{textContent:title})],()=>true).then(ok=>ok&&open(id));break;
  }
},15000);

// резервная копия
async function backup(){
  status('Готовлю копию…');
  for(const id of [...timers.keys()])flush(id);
  await Promise.all(queue.values());
  const [keys,vals]=await tx('files','readonly',s=>[s.getAllKeys(),s.getAll()]);
  const notes=await tx('notes','readonly',s=>[s.getAllKeys(),s.getAll()]);
  const parts=['{"notes":',JSON.stringify(notes[0].result.map((k,i)=>[k,notes[1].result[i]])),',"files":['];
  for(const [i,id] of keys.result.entries()){const f=vals.result[i];parts.push((i?',':'')+JSON.stringify([id,f.name,f.blob.type,b64(await f.blob.arrayBuffer())]))}
  parts.push(']}');
  saveBlob('мои-записи-копия-'+new Date().toISOString().slice(0,10)+'.json',new Blob(parts));status('Копия сохранена в «Загрузки»');
}
const restoreInput=make('input',{type:'file',accept:'.json',hidden:true,onchange:async e=>{
  try{
    const o=JSON.parse(await e.target.files[0].text());
    if(!Array.isArray(o.notes)||!Array.isArray(o.files))throw 0;
    await tx('files','readwrite',s=>{for(const [id,name,type,d] of o.files)s.put({name,blob:new Blob([un(d)],{type})},id)});
    await tx('notes','readwrite',s=>{for(const [id,v] of o.notes)s.put(v,id)});
    location.reload();
  }catch(x){status('Не удалось восстановить: это не копия блокнота');$('#panel').close()}
}});
$('#panel').append(make('h3',{textContent:'Резервная копия'}),make('div',{className:'card'},
  make('button',{textContent:'Сохранить всё в файл',className:'acc',onclick:backup}),
  make('button',{textContent:'Восстановить из файла',onclick:()=>restoreInput.click()}),restoreInput));

// кнопки, теги, подсветка
const extra=make('div',{id:'extra'},ib('math','math','Формула',()=>formula()),ib('draw','draw','Рисунок',sketch),ib('mic','mic','Диктофон',record));
extra.onmousedown=e=>e.preventDefault();
$('#dock').append(extra);
const lockBtn=ib('lock','lock','Пароль',protect),bellBtn=ib('bell','bell','Напоминание',remind),offBtn=make('button',{textContent:'Снять пароль',onclick:unprotect});
const openBtn=make('button',{textContent:'🔒 Ввести пароль',className:'acc unlock',onclick:unlock});
$('#tools').append(lockBtn,bellBtn,offBtn);area.before(openBtn);
const tags=make('div',{id:'tags'});$('#list').before(tags);
function highlight(){
  if(!window.Highlight)return;
  const q=$('#search').value.trim().toLowerCase(),found=[];
  if(q){const w=document.createTreeWalker(area,NodeFilter.SHOW_TEXT);for(let t;t=w.nextNode();){const s=t.data.toLowerCase();for(let i=s.indexOf(q);i>=0;i=s.indexOf(q,i+q.length)){const r=new Range();r.setStart(t,i);r.setEnd(t,i+q.length);found.push(r)}}}
  window.CSS.highlights.set('find',new Highlight(...found));
}
function after(){
  for(const id of unlocked.keys())if(id!==cur)relock(id);
  const n=data.get(cur),closed=!!n?.lock&&!unlocked.has(cur);
  if(closed)area.contentEditable='false';
  openBtn.hidden=!closed;
  lockBtn.hidden=bellBtn.hidden=!n||!!n.deleted;offBtn.hidden=!unlocked.has(cur);
  extra.hidden=$('#fmt').hidden=!n||!!n.deleted||closed;$('#type').hidden=extra.hidden;
  bellBtn.classList.toggle('on',!!n?.remind);
  const all=new Set([...data.values()].filter(v=>!v.kind&&!v.deleted).flatMap(v=>v.text.match(/#[\p{L}\p{N}_]+/gu)||[]));
  tags.replaceChildren(...[...all].map(t=>make('button',{textContent:t,className:$('#search').value===t?'on':'',onclick:()=>{const s=$('#search');s.value=s.value===t?'':t;render()}})));
  highlight();
}
const baseRender=render;
render=()=>{baseRender();after()};
$('#search').oninput=render;
