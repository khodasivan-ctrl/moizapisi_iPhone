// долгое нажатие вместо правой кнопки
let hold=null,held=false;
$('#list').addEventListener('touchstart',e=>{
  held=false;const item=e.target.closest('.item'),t=e.touches[0];if(!item)return;
  const x=t.clientX,y=t.clientY;
  hold=setTimeout(()=>{held=true;item.dispatchEvent(new MouseEvent('contextmenu',{clientX:x,clientY:y,bubbles:true,cancelable:true}))},500);
},{passive:true});
for(const t of ['touchmove','touchend','touchcancel'])$('#list').addEventListener(t,e=>{clearTimeout(hold);if(t==='touchend'&&held)e.preventDefault()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)for(const id of [...timers.keys()])flush(id)});
if(location.protocol==='https:')navigator.serviceWorker?.register('sw.js');
