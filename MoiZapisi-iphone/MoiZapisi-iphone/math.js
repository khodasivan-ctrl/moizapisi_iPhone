// режим формул: пишем прямо в заметке
MathfieldElement.fontsDirectory='./fonts';
MathfieldElement.soundsDirectory=null;
let mathMode=false;
const fieldOf=h=>h?.shadowRoot?.querySelector('math-field');
const mathSpan=tex=>{const s=document.createElement('span');s.className='att';s.contentEditable='false';Object.assign(s.dataset,{kind:'math',tex,name:'Формула'});s.textContent='📎 Формула';return s};

const bar=document.createElement('div');bar.id='mathbar';bar.hidden=true;
for(const [label,tex,title] of [['a/b','\\frac{#@}{#?}','Дробь (/)'],['√','\\sqrt{#0}','Корень'],['xⁿ','#@^{#?}','Степень (^)'],['xₙ','#@_{#?}','Индекс (_)'],['∫','\\int_{#?}^{#?}','Интеграл'],['Σ','\\sum_{#?}^{#?}','Сумма'],['lim','\\lim_{#?\\to #?}','Предел'],['( )','\\left(#0\\right)','Скобки'],['[▦]','\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}','Матрица'],['′',"'",'Штрих'],['∞','\\infty',''],['π','\\pi',''],['α','\\alpha',''],['β','\\beta',''],['Δ','\\Delta',''],['→','\\to',''],['≤','\\le',''],['≥','\\ge',''],['≠','\\ne',''],['±','\\pm',''],['·','\\cdot',''],['∈','\\in','']]){
  const b=document.createElement('button');b.textContent=label;b.title=title||label;
  b.onmousedown=e=>e.preventDefault();
  b.onclick=()=>{const f=fieldOf(document.activeElement);if(f){f.insert(tex,{selectionMode:'placeholder'});f.focus()}};
  bar.append(b);
}
$('#dock').before(bar);
const mathBtn=$('#math');mathBtn.title='Режим формул (Alt+=)';
function setMode(on){mathMode=on;mathBtn.classList.toggle('on',on);bar.hidden=!on;status(on?'Режим формул: Enter — новая строка, Esc — вернуться к тексту':'Сохранено')}

function newFormula(after){
  const s=mathSpan('');
  if(after){const br=document.createElement('br');after.after(br,s)}
  else{restore();const r=getSelection().getRangeAt(0);r.deleteContents();r.insertNode(s)}
  if(!s.nextSibling)s.after(document.createTextNode('\u00a0'));
  hydrate();changed();
  setTimeout(()=>fieldOf(s)?.focus(),30);
}
function leave_(host){
  setMode(false);area.focus();
  const r=document.createRange();r.setStartAfter(host);r.collapse(true);
  getSelection().removeAllRanges();getSelection().addRange(r);range=r.cloneRange();
  if(!fieldOf(host)?.value){host.remove();changed()}
}
formula=()=>{
  if(!cur||!area.isContentEditable)return;
  if(mathMode){const h=document.activeElement;if(fieldOf(h))leave_(h);else setMode(false);return}
  setMode(true);newFormula();
};
const nextDraw=draw;
draw=host=>{
  if(host.dataset.kind!=='math')return nextDraw(host);
  const root=host.attachShadow({mode:'open'});
  root.innerHTML='<style>:host{display:inline-block;vertical-align:middle;margin:2px 3px;white-space:normal}math-field{font-size:1.25em;min-width:42px;background:transparent;color:var(--text);border:1px solid transparent;border-radius:10px;padding:2px 6px;--caret-color:var(--acc);--selection-background-color:var(--sel);--contains-highlight-background-color:transparent}math-field:focus-within{border-color:var(--acc);background:var(--glass)}math-field::part(virtual-keyboard-toggle),math-field::part(menu-toggle){display:none}</style>';
  const f=new MathfieldElement();f.mathVirtualKeyboardPolicy='manual';root.append(f);
  f.value=host.dataset.tex||'';f.readOnly=!area.isContentEditable;
  f.addEventListener('input',e=>{e.stopPropagation();host.dataset.tex=f.value;changed({inputType:'insertText'})});
  // пустая формула удаляется, как только из неё вышли
  f.addEventListener('focusout',()=>setTimeout(()=>{if(host.isConnected&&!f.value&&document.activeElement!==host){host.remove();changed()}},0));
  f.addEventListener('focusin',()=>{if(!f.readOnly&&!mathMode)setMode(true)});
  f.addEventListener('keydown',e=>{
    if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();newFormula(host)}
    else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();leave_(host)}
  },true);
  for(const t of ['keydown','paste','beforeinput','copy','cut'])host.addEventListener(t,e=>e.stopPropagation());
};
area.addEventListener('pointerdown',e=>{if(mathMode&&!e.target.closest('.att'))setMode(false)});
const mathRender=render;let shown=null;
render=()=>{mathRender();if(shown!==cur){
  shown=cur;if(mathMode)setMode(false);
  const empty=area.isContentEditable?[...area.querySelectorAll('.att[data-kind=math]')].filter(s=>!s.dataset.tex):[];
  if(cur&&(empty.length||(area.isContentEditable&&data.get(cur)?.text.includes('📎 Формула')))){
    empty.forEach(s=>s.remove());hist.set(cur,{s:[{html:area.innerHTML,pos:null}],i:0,t:0});changed();
  }
}};
$('#search').oninput=render;
document.addEventListener('keydown',e=>{if(e.altKey&&e.code==='Equal'){e.preventDefault();formula()}});
