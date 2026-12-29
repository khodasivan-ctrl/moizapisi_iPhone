const idb=new Promise((res,rej)=>{const r=indexedDB.open('moi-zapisi',1);r.onupgradeneeded=()=>{r.result.createObjectStore('notes');r.result.createObjectStore('files')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const tx=async(store,mode,fn)=>{const t=(await idb).transaction(store,mode),out=fn(t.objectStore(store));return new Promise((res,rej)=>{t.oncomplete=()=>res(out);t.onerror=t.onabort=()=>rej(t.error)})};
function saveBlob(name,blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}
window.claude={use:async name=>({
  db:{collection:()=>({doc:id=>({set:async v=>{const x=window.seal?await seal(id,v):v;await tx('notes','readwrite',s=>{s.put(x,id)})},delete:()=>tx('notes','readwrite',s=>{s.delete(id)})}),
    onSnapshot:(cb,fail)=>{tx('notes','readonly',s=>[s.getAllKeys(),s.getAll()]).then(([k,v])=>cb({docs:k.result.map((id,i)=>({id,data:()=>v.result[i]})),metadata:{fromCache:false}}),fail)}})},
  user:{id:async()=>'local'},
  assets:{upload:async f=>{
    const id='file-'+Date.now()+Math.random().toString(36).slice(2,6);
    await tx('files','readwrite',s=>{s.put({name:f.name,blob:f},id)});return{url:'#'+id};
  }},
  downloads:{save:async({filename,data})=>saveBlob(filename,new Blob([data],{type:'text/plain;charset=utf-8'}))}
})[name]||null};
document.addEventListener('click',async e=>{
  const a=e.target.closest?.('a[href^="#file-"]');if(!a)return;e.preventDefault();
  const r=await tx('files','readonly',s=>s.get(a.getAttribute('href').slice(1)));
  if(r.result)saveBlob(r.result.name,r.result.blob);
});
navigator.storage?.persist?.();
