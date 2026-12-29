// синхронизация через приватный репозиторий GitHub
{
const field=(type,ph,key)=>make('input',{type,placeholder:ph,value:ls.get(key)||'',autocomplete:'off',onchange:e=>ls.set(key,e.target.value.trim())});
const info=make('small',{textContent:ls.get('gh-last')||'Не настроено'});
const say=t=>{info.textContent=t;ls.set('gh-last',t)};
$('#panel').append(make('h3',{textContent:'Синхронизация (GitHub)'}),make('div',{className:'card'},
  field('text','логин/репозиторий','gh-repo'),field('password','ключ доступа (token)','gh-token'),
  make('button',{textContent:'Синхронизировать сейчас',className:'acc',onclick:()=>sync()}),info));

const enc=new TextEncoder(),dec=new TextDecoder();
const canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort()):x);
const hash=async s=>b64(await crypto.subtle.digest('SHA-256',enc.encode(s)));
let busy=false;
async function api(path,opt={},okMissing){
  const r=await fetch('https://api.github.com/repos/'+ls.get('gh-repo')+path,{...opt,cache:'no-store',headers:{Authorization:'Bearer '+ls.get('gh-token'),Accept:'application/vnd.github+json'}});
  if(okMissing&&(r.status===404||r.status===409))return null;
  if(!r.ok)throw new Error(r.status===401?'неверный ключ':r.status===404?'репозиторий не найден':r.status===403?'нет прав или превышен лимит запросов':'ошибка GitHub '+r.status);
  return r.json();
}
const put=(path,content,sha)=>api('/contents/'+path,{method:'PUT',body:JSON.stringify({message:'sync',content,sha})});
const del=(path,sha)=>api('/contents/'+path,{method:'DELETE',body:JSON.stringify({message:'sync',sha})});
const local=id=>tx('notes','readonly',s=>s.get(id)).then(r=>r.result);
const pending=id=>timers.has(id);

async function sync(){
  if(busy||!ready||!ls.get('gh-repo')||!ls.get('gh-token'))return;
  if(!navigator.onLine){say('Нет интернета, синхронизирую позже');return}
  busy=true;say('Синхронизация…');
  try{
    if(!(await api('')).private)throw new Error('репозиторий открыт всем. Сделайте его Private');
    for(const id of [...timers.keys()])flush(id);
    await Promise.all(queue.values());
    const tree=await api('/git/trees/HEAD?recursive=1',{},true);
    if(tree?.truncated)throw new Error('слишком много файлов в репозитории');
    const remote=new Map((tree?.tree||[]).filter(x=>x.type==='blob').map(x=>[x.path,x.sha]));

    // вложения
    let skipped=0;
    const [keys,vals]=await tx('files','readonly',s=>[s.getAllKeys(),s.getAll()]);
    for(const [i,id] of keys.result.entries()){
      const f=vals.result[i];
      if(remote.has('files/'+id))continue;
      if(f.blob.size>200*1048576){skipped++;continue}
      const PART=20*1048576,parts=f.blob.size>PART?Math.ceil(f.blob.size/PART):0;
      // большие файлы передаём частями; описание кладём последним, после всех частей
      for(let n=0;n<parts;n++){
        const path='chunks/'+id+'/'+n;if(remote.has(path))continue;
        say('Отправляю '+f.name+': часть '+(n+1)+' из '+parts);
        await put(path,b64(await f.blob.slice(n*PART,(n+1)*PART).arrayBuffer()));
      }
      const meta=enc.encode(JSON.stringify({name:f.name,type:f.blob.type,parts})+'\n');
      await put('files/'+id,b64(await new Blob(parts?[meta]:[meta,f.blob]).arrayBuffer()));
    }
    const have=new Set(keys.result);
    for(const [path,sha] of remote){
      const id=path.slice(6);
      if(!path.startsWith('files/')||have.has(id))continue;
      const bytes=un((await api('/git/blobs/'+sha)).content.replace(/\n/g,'')),cut=bytes.indexOf(10),m=JSON.parse(dec.decode(bytes.subarray(0,cut)));
      const pieces=m.parts?[]:[bytes.subarray(cut+1)];
      for(let n=0;n<(m.parts||0);n++){
        say('Получаю '+m.name+': часть '+(n+1)+' из '+m.parts);
        const part=remote.get('chunks/'+id+'/'+n);if(!part)throw new Error('файл '+m.name+' загружен не полностью');
        pieces.push(un((await api('/git/blobs/'+part)).content.replace(/\n/g,'')));
      }
      await tx('files','readwrite',s=>{s.put({name:m.name,blob:new Blob(pieces,{type:m.type})},id)});
    }

    // заметки: сравниваем с тем, что было при прошлой синхронизации
    const baseKey='gh-base:'+ls.get('gh-repo');
    let base=JSON.parse(ls.get(baseKey)||'{}');
    const remoteIds=[...remote.keys()].filter(p=>p.startsWith('notes/')).map(p=>p.slice(6,-5));
    if(!remoteIds.length)base={};
    const mine=await tx('notes','readonly',s=>[s.getAllKeys(),s.getAll()]);
    const notes=new Map(mine[0].result.map((k,i)=>[k,mine[1].result[i]]));
    const touched=[];
    const apply=async(id,v,was)=>{
      const now=await local(id);
      if(pending(id)||(now?canon(now):null)!==was)return false;
      await tx('notes','readwrite',s=>{v?s.put(v,id):s.delete(id)});
      v?data.set(id,v):data.delete(id);unlocked.delete(id);hist.delete(id);touched.push(id);return true;
    };
    for(const id of new Set([...notes.keys(),...remoteIds,...Object.keys(base)])){
      const path='notes/'+id+'.json',sha=remote.get(path),b=base[id],v=notes.get(id);
      const text=v?canon(v):null,h=v?await hash(text):null;
      const mineChanged=h!==(b?.h??null),theirsChanged=(sha??null)!==(b?.sha??null);
      let theirs=null;
      if(theirsChanged&&sha)theirs=JSON.parse(dec.decode(un((await api('/git/blobs/'+sha)).content.replace(/\n/g,''))));
      const push=async()=>{const r=await put(path,b64(enc.encode(text)),sha);base[id]={h,sha:r.content.sha}};
      const take=async()=>{if(await apply(id,theirs,text))base[id]={h:await hash(canon(theirs)),sha}};
      if(!mineChanged&&!theirsChanged)continue;
      if(!theirsChanged){
        if(v)await push();else{if(sha)await del(path,sha);delete base[id]}
      }else if(!sha){
        if(!v)delete base[id];else if(mineChanged)await push();else if(await apply(id,null,text))delete base[id];
      }else if(!mineChanged||!v)await take();
      else if(canon(theirs)===text)base[id]={h,sha};
      else{
        // меняли на двух устройствах: сохраняем обе версии
        const copyId=newId('n'),copy={...v};
        if(!copy.kind&&!copy.lock){copy.text='(копия) '+copy.text;if(copy.html!=null)copy.html='<div>(копия)</div>'+copy.html}
        await tx('notes','readwrite',s=>{s.put(copy,copyId)});data.set(copyId,copy);
        await take();
      }
      ls.set(baseKey,JSON.stringify(base));
    }
    ls.set(baseKey,JSON.stringify(base));
    if(touched.includes(cur)){delete area.dataset.src;area.blur()}
    render();
    say('Синхронизировано в '+new Date().toLocaleTimeString('ru-RU')+(skipped?'. Файлов больше 200 МБ пропущено: '+skipped:''));
  }catch(e){say('Не удалось: '+e.message);status('Синхронизация не удалась, подробности в настройках')}
  busy=false;
}
window.sync=sync;
setTimeout(sync,2000);setInterval(sync,60000);
addEventListener('online',sync);document.addEventListener('visibilitychange',sync);
}
