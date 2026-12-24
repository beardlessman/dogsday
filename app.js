'use strict';
const $=s=>document.querySelector(s), id=s=>document.getElementById(s);
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
const put=(p,...nodes)=>{p.append(...nodes.filter(x=>x!=null));return p};
const button=(txt,fn,cls='btn')=>{const b=el('button',cls,txt);b.type='button';b.onclick=fn;return b};
const paths={
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
  book:'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 3v18m3-12h5m-5 4h3"/>',
  chart:'<rect x="3.5" y="12.5" width="4.5" height="8" rx="1.5"/><rect x="9.75" y="7.5" width="4.5" height="13" rx="1.5"/><rect x="16" y="3.5" width="4.5" height="17" rx="1.5"/>',
  right:'<path d="M4 12h15m-6-6 6 6-6 6"/>',left:'<path d="M20 12H5m6-6-6 6 6 6"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',prev:'<path d="m15 6-6 6 6 6"/>',
  x:'<path d="m6 6 12 12M18 6 6 18"/>',check:'<path d="m5 12 4 4L19 6"/>',
  up:'<path d="M12 20V4m-6 6 6-6 6 6"/>',
  clip:'<path d="m21 11.5-9.2 9a5.2 5.2 0 0 1-7.4-7.4l9.8-9.7a3.6 3.6 0 0 1 5.1 5.1l-9.8 9.6a2 2 0 0 1-2.8-2.8l8.4-8.3"/>',
  mic:'<rect x="9" y="2.5" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3m-3 0h6"/>',
  stop:'<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none"/>',
  shuffle:'<path d="M3 6h2c5 0 8 12 13 12h3m-4-4 4 4-4 4M3 18h2c1.7 0 3-1.2 4.3-3M14 9c1.4-2 2.8-3 4-3h3m-4-4 4 4-4 4"/>',
  heart:'<path d="M20.8 8.6c0 4.6-8.8 9.8-8.8 9.8S3.2 13.2 3.2 8.6C3.2 3.4 9.4 2.8 12 7c2.6-4.2 8.8-3.6 8.8 1.6Z"/>',
  zap:'<path d="m13 2-9 12h7l-1 8 10-12h-8l1-8Z"/>',
  edit:'<path d="m13.5 6.5 4 4M4 20l5-.8L20 8.1a2.1 2.1 0 0 0 0-3l-1.1-1.1a2.1 2.1 0 0 0-3 0L4.8 15 4 20Z"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  smile:'<circle cx="12" cy="12" r="9"/><path d="M8 14c2 2.6 6 2.6 8 0M8.5 9.5h.01m7 0h.01" stroke-width="2.3"/>',
  cloud:'<path d="M7 18a5 5 0 1 1 .8-9.9 6 6 0 0 1 11.4 3.2A3.5 3.5 0 0 1 18 18H7Z"/>',
  sparkle:'<path d="M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Z"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m4 18 5-5 3 3 4-5 4 5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  path:'<path d="M12 21s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12Z"/><circle cx="12" cy="9" r="2.5"/><path d="M4 20H2m20 0h-2"/>',
  gear:'<path d="M10 3h4l.7 2.5 2 .9 2.4-1.1 2 3.5-1.8 1.8v2.8l1.8 1.8-2 3.5-2.4-1.1-2 .9L14 21h-4l-.7-2.5-2-.9-2.4 1.1-2-3.5 1.8-1.8v-2.8L2.9 8.8l2-3.5 2.4 1.1 2-.9L10 3Z"/><circle cx="12" cy="12" r="3"/>',
  trophy:'<path d="M7 3h10v7a5 5 0 0 1-10 0V3Z" fill="currentColor"/><path d="M7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 15v5m-5 1h10"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4.5 2.6c-1.5.8-1.5 1.4-1.5 2.4m0 3h.01"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  flame:'<path d="M12 2c2 5 7 7 7 13a7 7 0 0 1-14 0c0-4 3-7 4-9 0 3 1 4 2 5 1-3 2-6 1-9Z"/>',
  camera:'<rect x="3" y="6" width="18" height="15" rx="3"/><path d="m8 6 2-3h4l2 3"/><circle cx="12" cy="13" r="3"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6"/>',
  lock:'<rect x="6" y="10" width="12" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  award:'<circle cx="12" cy="9" r="6"/><path d="m9 15-2 6 5-2 5 2-2-6m-3-9 1 2 2 .3-1.5 1.5.3 2.2-1.8-1-2 1 .4-2.2-1.5-1.5 2-.3 1-2Z"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  minus:'<path d="M6 12h12"/>',
  play:'<path d="M8 5l12 7-12 7Z" fill="currentColor" stroke="none"/>',pause:'<path d="M9 5v14m6-14v14" stroke-width="3"/>',
  download:'<path d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14"/>'
};
function icon(name){const wrap=el('span','icon');wrap.setAttribute('aria-hidden','true');wrap.innerHTML='<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">'+(paths[name]||'')+'</svg>';return wrap}
function iconButton(name,label,fn,cls='icon-btn'){const b=button('',fn,cls);b.setAttribute('aria-label',label);b.title=label;b.append(icon(name));return b}
function dog(cls='',pose='neutral'){const i=el('img','mascot '+cls);i.src=dogSrc(pose);i.alt='';i.draggable=false;i.decoding='async';return i}
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const dateOf=k=>new Date(k+'T12:00:00');
const today=()=>dateKey(new Date());
const fmt=(d,o)=>new Intl.DateTimeFormat('ru-RU',o).format(d);
const full=k=>fmt(dateOf(k),{day:'numeric',month:'long',year:'numeric'});
const short=k=>fmt(dateOf(k),{day:'numeric',month:'long'});
const firstUpper=s=>s[0].toUpperCase()+s.slice(1);
const seeded=(k,n)=>Math.abs([...k].reduce((x,c)=>(x*31+c.charCodeAt(0))|0,0))%n;
const urls=new Set(); function src(blob){const url=URL.createObjectURL(blob);urls.add(url);return url}
const getEntry=k=>entries.find(e=>e.date===k);
let entries=[],tab='day',draft=null,originalDraft=null,editQuestion=null,period='month',cursor=new Date(),historyKey=null,toastTimer,db,recording,pendingMic=false,busy=false,swipeBusy=false,previousTab='day',previousKey=null,demonstrated=false,justSaved=null,quoteOffset=0,renderTimer=null;
const quotes=[
  'Не каждый день должен войти в историю.',
  'Сегодня можно просто быть.',
  'Маленькие дни — тоже жизнь.',
  'День прожит. Хвост на месте.',
  'Не всё хорошее должно быть полезным.',
  'Сегодня без великих подвигов? И ладно.',
  'Жизнь не обязана быть по плану.',
  'Даже у хороших псов бывают сложные дни.',
  'Один маленький день из большой жизни.',
  'Иногда лучший план — просто погулять.',
  'Не спеши. Даже хвосту нужен отдых.',
  'Вдруг этот день ещё захочется вспомнить?'
];
const defaultQuestions=()=>Object.entries(questions).map(([id,q])=>({id,...q}));
let prefs=readLocal('dog-days:settings-v5',null);
let textOpen=false,quoteTimer=null,fortuneTimer=null;
const dogLines=['Ну привет!','Главное, что ты здесь.','А где вкусняшка?','День как день. Гав.','Я за прогулку.','Всё будет. Или не будет.','Почеши за ушком.'];
const questions={
  good:{title:'Как прошёл твой день?',yes:'Хорошо',no:'Плохо',shortYes:'Хороший день',shortNo:'Плохой день',waiting:'Настроение',color:'#3d271b'},
  useful:{title:'Было что-то полезное?',yes:'Да, было',no:'Не было',shortYes:'Было полезное',shortNo:'Без полезного',waiting:'Польза',color:'#2a342c'}
};
const config=()=>Array.isArray(prefs?.cards)&&prefs.cards.length?prefs.cards:defaultQuestions();
const appName=()=>prefs?.name?.trim()||'Собачьи дни';
const entryCards=e=>Array.isArray(e?.cards)&&e.cards.length?e.cards:defaultQuestions();
const answerOf=(e,k)=>e?.answers&&Object.prototype.hasOwnProperty.call(e.answers,k)?e.answers[k]:e?.[k];
const answered=e=>entryCards(e).every(q=>typeof answerOf(e,q.id)==='boolean');
const moodOf=e=>typeof answerOf(e,'good')==='boolean'?answerOf(e,'good'):null;
const usefulOf=e=>typeof answerOf(e,'useful')==='boolean'?answerOf(e,'useful'):null;
const moodLabel=e=>moodOf(e)===null?'День отмечен':moodOf(e)?'Хороший день':'Плохой день';
const notify=t=>{id('notice').textContent=t;clearTimeout(toastTimer);toastTimer=setTimeout(()=>id('notice').textContent='',3500)};
function open(){return new Promise((ok,fail)=>{const req=indexedDB.open('days-journal',1);req.onupgradeneeded=()=>req.result.createObjectStore('days',{keyPath:'date'});req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)})}
function tx(mode,act){return new Promise((ok,fail)=>{const t=db.transaction('days',mode),req=act(t.objectStore('days'));t.oncomplete=()=>ok(req.result);t.onerror=t.onabort=()=>fail(t.error??req.error)})}
function load(){return tx('readonly',s=>s.getAll()).then(a=>entries=a.sort((a,b)=>b.date.localeCompare(a.date)))}
function closeOverlay(){clearTimeout(fortuneTimer);id('overlays').replaceChildren()}
function confirmDialog(title,message,yes,fn,other='Отмена'){const over=el('div','overlay'),box=el('div','dialog');over.setAttribute('role','dialog');over.setAttribute('aria-modal','true');over.setAttribute('aria-label',title);put(box,el('h2','',title),el('p','',message),button(yes,()=>{closeOverlay();fn()},'btn primary wide'),button(other,closeOverlay,'btn wide'));put(over,box);over.onclick=e=>{if(e.target===over)closeOverlay()};id('overlays').replaceChildren(over);box.querySelector('button').focus()}
function changed(){if(!draft)return false;if(!originalDraft)return Object.values(draft.answers).some(v=>typeof v==='boolean')||!!draft.text.trim()||!!draft.photo||!!draft.audio;return JSON.stringify(draft.answers)!==JSON.stringify(Object.fromEntries(entryCards(originalDraft).map(q=>[q.id,answerOf(originalDraft,q.id)??null])))||['text','photo','audio'].some(k=>draft[k]!==originalDraft[k])}
function locked(){return !!recording||pendingMic||busy||swipeBusy}
function leaveEditor(next=previousTab,key=previousKey){if(locked()){notify('Сначала завершите текущее действие.');return}const go=()=>{if(next==='path'&&draft)setRouteAnchor(draft.date);draft=null;originalDraft=null;editQuestion=null;tab=next;historyKey=key;render();window.scrollTo(0,0)};if(changed())confirmDialog('Выйти из записи?','Несохранённые изменения пропадут.','Выйти без сохранения',go,'Продолжить запись');else go()}
function switchTab(t,{key=null}={}){if(draft){leaveEditor(t,key);return}if(locked())return;if(t==='history')historyKey=key;if(t==='path'&&tab!==t)setRouteAnchor(key||today());justSaved=null;tab=t;render();window.scrollTo(0,0)}
function begin(k){if(locked())return;if(k>today())return;previousTab=tab;previousKey=historyKey;const old=getEntry(k);originalDraft=old||null;const cards=(old?entryCards(old):config()).map(q=>({...q}));draft={...(old||{date:k,text:'',photo:null,audio:null}),cards,answers:Object.fromEntries(cards.map(q=>[q.id,old?answerOf(old,q.id)??null:null]))};textOpen=!!draft.text;editQuestion=null;demonstrated=false;tab='day';justSaved=null;render();window.scrollTo(0,0)}
function render({animate=true}={}){
  document.querySelectorAll('audio').forEach(a=>a.pause?.());urls.forEach(u=>URL.revokeObjectURL(u));urls.clear();clearTimeout(renderTimer);clearInterval(quoteTimer);
  const editing=!!draft&&tab==='day';$('.shell').classList.toggle('editing',editing);$('.shell').classList.toggle('path-mode',tab==='path'&&!editing);$('.shell').classList.toggle('home-mode',tab==='day'&&!editing);$('.shell').classList.toggle('inner-mode',tab!=='day'&&!editing);
  const headerEnd=id('header-end');headerEnd.replaceChildren();
  if(editing)headerEnd.append(iconButton('x','Закрыть запись',()=>leaveEditor()));
  else{headerEnd.append(iconButton('gear','Настройки',openSettings,'icon-btn header-settings'),iconButton('trophy','Достижения',openAchievements,'icon-btn header-award'))}const brandName=$('.brand-name');if(brandName)brandName.textContent=appName();document.title=appName();$('.brand').setAttribute('aria-label',appName()+', сегодня');
  const nav=$('.nav');nav.style.setProperty('--tab-index',['day','path','history','stats'].indexOf(tab));nav.inert=editing;nav.setAttribute('aria-hidden',String(editing));
  document.querySelectorAll('nav button').forEach(b=>b.dataset.tab===tab?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  ['day','path','history','stats'].forEach(t=>{const n=id(t);n.hidden=t!==tab;n.replaceChildren()});const n=id(tab);
  if(animate){n.style.animation='none';void n.offsetWidth;n.style.animation=''}else n.style.animation='none';
  if(tab==='day')editing?renderEditor(n):renderHome(n);else if(tab==='path')renderRoute(n);else if(tab==='history')renderHistory(n);else renderStats(n)
}
function renderHome(n){
  const k=today(),existing=getEntry(k),quoteIndex=(seeded(k,quotes.length)+quoteOffset)%quotes.length;
  const hero=el('div','hero v4-hero'),film=el('div','hero-film'),still=el('img','hero-still'),blink=el('img','hero-blink');
  still.src=HERO_ART;still.alt='Пёс с кружкой кофе';still.draggable=false;blink.src=BLINK_ART;blink.alt='';blink.draggable=false;
  const steam=el('div','coffee-steam');steam.setAttribute('aria-hidden','true');for(let i=0;i<4;i++)steam.append(el('i'));
  put(film,still,blink,steam);hero.append(film);
  const title=el('div','home-heading');const quote=el('h1','home-title',quotes[quoteIndex]);put(title,el('div','home-date',firstUpper(fmt(dateOf(k),{weekday:'long'}))+', '+short(k)),quote);hero.append(title);
  const tap=button('',openFortune,'hero-tap fortune-button');const orb=el('img');orb.src='assets/visuals/fortune.webp';orb.alt='';put(tap,orb,el('span','','Предсказание'));tap.setAttribute('aria-label','Получить предсказание');hero.append(tap);
  quote.textContent=quotes[quoteIndex].replace(/[.]$/,'');quoteTimer=setInterval(()=>{quoteOffset++;quote.textContent=quotes[(seeded(k,quotes.length)+quoteOffset)%quotes.length].replace(/[.]$/,'');quote.animate?.([{opacity:0,transform:'translateY(7px)'},{opacity:1,transform:'translateY(0)'}],{duration:420})},8500);
  const cta=button('',()=>begin(k),'home-action');put(cta,el('strong','',existing?'Сегодня уже отмечено':'Как прошёл твой день?'),put(el('span','round-arrow'),icon(existing?'edit':'right')));hero.append(cta);n.append(hero);
  const panel=el('div','week-panel'),head=el('div','row'),mon=dateOf(k);mon.setDate(mon.getDate()-(mon.getDay()+6)%7);
  const week=el('div','week-grid');let marked=0;
  for(let i=0;i<7;i++){const d=new Date(mon);d.setDate(mon.getDate()+i);const key=dateKey(d),e=getEntry(key),b=button('',()=>e?switchTab('history',{key}):begin(key),'week-day');const dot=el('span','week-dot'+(e?(moodOf(e)===null?' neutral':moodOf(e)?' good':' bad')+(usefulOf(e)?' useful':''):'')+(key===k?' current':''),String(d.getDate()));if(e)marked++;put(b,el('span','',fmt(d,{weekday:'short'})),dot);b.disabled=key>k;b.setAttribute('aria-label',full(key)+(e?', '+moodLabel(e).toLowerCase():', без записи'));week.append(b)}
  put(head,el('h2','section-title','Твоя неделя'),el('span','muted small',marked+' из 7 дней'));put(panel,head,week);n.append(panel);
  const old=entries.filter(x=>x.date!==k);if(old.length){const random=button('',()=>{const selected=old[Math.floor(Math.random()*old.length)];switchTab('history',{key:selected.date})},'memory-short');put(random,icon('shuffle'),put(el('div'),el('strong','','Случайный день')),icon('chevron'));n.append(random)}
}
function questionKey(){if(editQuestion)return editQuestion;return entryCards(draft).find(q=>typeof answerOf(draft,q.id)!=='boolean')?.id||null}
function renderEditor(n){
  put(n,put(el('div','editor-header'),put(el('div'),el('div','editor-date',firstUpper(fmt(dateOf(draft.date),{weekday:'long'}))+', '+short(draft.date)),el('h1','','Мой день')),iconButton('x','Закрыть запись',()=>leaveEditor())));
  const answers=el('div','answer-row');for(const q of entryCards(draft)){const key=q.id,v=answerOf(draft,key);const b=button('',()=>{if(locked())return;editQuestion=key;render({animate:false})},'answer-chip '+key+' '+(typeof v==='boolean'?(v?'yes':'no'):'wait'));b.dataset.question=key;put(b,icon(typeof v==='boolean'?(v?'check':'x'):(key==='good'?'heart':key==='useful'?'zap':'sparkle')),el('span','',typeof v==='boolean'?(v?q.shortYes:q.shortNo):q.waiting));b.setAttribute('aria-label',q.title+(typeof v==='boolean'?' '+(v?q.yes:q.no)+'. Изменить ответ':' Ответить'));answers.append(b)}n.append(answers);
  const key=questionKey();if(key){
    const stack=el('div','stack-zone'+(!editQuestion&&entryCards(draft).filter(q=>typeof answerOf(draft,q.id)!=='boolean').length>1?' two':''));if(stack.classList.contains('two'))stack.append(el('div','card-back'));
    stack.append(makeCard(key));n.append(stack);
  }else{const strip=el('div','complete-strip festive-strip'),line=seeded(draft.date,3);put(strip,put(el('div'),el('strong','',['День почти в кармане','Хвостом махнули!','Можно выдохнуть'][line]),el('small','','Сохрани этот день')));n.append(strip)}
  n.append(el('h2','composer-title','Что запомнилось?'));
  const box=el('div','composer v5-composer'),controls=el('div','memory-actions');
  const mic=iconButton(recording?'stop':'mic',recording?'Остановить запись':pendingMic?'Запрашиваем доступ к микрофону':'Записать голосовое',toggleRecord,'icon-btn target-circle voice-target'+(recording?' recording-stop':''));
  mic.disabled=pendingMic||busy;const clip=picker();clip.classList.add('target-circle','photo-target');
  put(controls,put(el('div','memory-action'),mic,el('span','',recording?'Остановить':'Голосовое')),put(el('div','memory-action'),clip,el('span','','Фотография')));box.append(controls);
  if(draft.photo||draft.audio)box.append(media(draft,true));
  if(recording){const w=el('div','waveform');for(let i=0;i<13;i++)w.append(el('i'));const bar=put(el('div','recording-bar'),el('span','','Запись'),w,el('span','','00:00'));const timer=bar.lastChild;const tick=()=>{if(!recording)return;const s=Math.floor((Date.now()-recording.started)/1000);timer.textContent=Math.floor(s/60).toString().padStart(2,'0')+':'+(s%60).toString().padStart(2,'0');renderTimer=setTimeout(tick,250)};tick();box.append(bar)}
  const textBtn=put(button('',()=>{textOpen=!textOpen;render({animate:false});if(textOpen)id('memory')?.focus()},'text-memory'),icon('edit'),el('span','',textOpen?'Свернуть текст':draft.text?'Изменить текст':'Написать текст'),icon(textOpen?'down':'chevron'));box.append(textBtn);
  if(textOpen){const area=el('textarea');area.id='memory';area.maxLength=5000;area.placeholder='Пара слов о сегодняшнем...';area.value=draft.text;area.setAttribute('aria-label','Воспоминание о дне');area.oninput=()=>{draft.text=area.value;area.style.height='auto';area.style.height=Math.min(230,Math.max(77,area.scrollHeight))+'px'};box.append(area)}
  const ready=answered(draft);const send=put(button('Сохранить день',saveDay,'btn primary wide save-day'),icon('up'));send.disabled=!ready||busy||!!recording||pendingMic||!db;box.append(send);n.append(box);
  if(pendingMic)n.append(el('p','composer-footer','Запрашиваем доступ к микрофону…'));
}
function flyAnswer(key,value,source){const target=Array.from(id('day').querySelectorAll('.answer-chip')).find(b=>b.dataset.question===key);if(!target)return;target.classList.add('answer-arrive');if(window.matchMedia('(prefers-reduced-motion: reduce)').matches||!source)return;const a=source,b=target.getBoundingClientRect(),f=put(el('div','answer-fly '+(value?'yes':'no')),icon(value?'check':'x'),el('span','',target.textContent));f.style.left=a.left+a.width/2+'px';f.style.top=a.top+a.height/2+'px';document.body.append(f);f.animate([{transform:'translate(-50%,-50%) scale(1)',opacity:1},{transform:'translate('+ (b.left+b.width/2-a.left-a.width/2)+'px,'+(b.top+b.height/2-a.top-a.height/2)+'px) translate(-50%,-50%) scale(.55)',opacity:.2}],{duration:430,easing:'cubic-bezier(.2,.8,.2,1)'});setTimeout(()=>f.remove(),440)}
function makeCard(key){
  const q=entryCards(draft).find(q=>q.id===key),card=el('div','swipe-card'+(key==='useful'?' utility':'')+(!demonstrated?' demo':' new-card'));card.style.setProperty('--card-color',q.color);card.setAttribute('aria-label',q.title);demonstrated=true;
  const art=el('div','card-art'),cardDog=el('img','mascot');cardDog.src=HERO_ART;cardDog.alt='';cardDog.draggable=false;art.append(cardDog);
  const feedback=el('div','swipe-feedback');const left=button('',()=>commit(false),'choice'),right=button('',()=>commit(true),'choice positive');put(left,icon('left'),el('span','',q.no));put(right,el('span','',q.yes),icon('right'));
  put(card,art,el('span','card-step',(entryCards(draft).findIndex(q=>q.id===key)+1)+' из '+entryCards(draft).length),feedback,put(el('div','card-bottom'),el('h2','card-question',q.title),put(el('div','card-choices'),left,right)));
  let start=null,dx=0,dy=0,moved=false,done=false;
  function paint(x,y){card.style.setProperty('--drag',x+'px');card.style.setProperty('--dy',Math.max(-24,Math.min(24,y*.27))+'px');card.style.setProperty('--rot',Math.max(-22,Math.min(22,x*.11))+'deg');const positive=x>0;if(Math.abs(x)>23){cardDog.src=positive?HERO_ART:BLINK_ART;card.classList.toggle('swipe-positive',positive);card.classList.toggle('swipe-negative',!positive);feedback.textContent=positive?q.yes:q.no;feedback.classList.add('on');feedback.style.transform='translate(-50%,-50%) rotate('+(positive?-8:8)+'deg)'}else{cardDog.src=HERO_ART;card.classList.remove('swipe-positive','swipe-negative');feedback.classList.remove('on')}}
  function reset(){start=null;card.classList.remove('dragging');paint(0,0)}
  function commit(value){if(done||locked())return;done=true;swipeBusy=true;const source=(value?right:left).getBoundingClientRect?.();if(value)burst();cardDog.src=value?HERO_ART:BLINK_ART;card.classList.toggle('swipe-positive',value);card.classList.toggle('swipe-negative',!value);card.classList.remove('dragging','demo','new-card');card.classList.add('leaving');feedback.textContent=value?q.yes:q.no;feedback.classList.add('on');const dir=value?1:-1;card.style.setProperty('--drag',dir*Math.max(420,window.innerWidth*.95)+'px');card.style.setProperty('--dy','-35px');card.style.setProperty('--rot',dir*25+'deg');setTimeout(()=>{if(!draft)return;draft.answers[key]=value;if(key==='good'||key==='useful')draft[key]=value;editQuestion=null;swipeBusy=false;render({animate:false});flyAnswer(key,value,source)},window.matchMedia('(prefers-reduced-motion: reduce)').matches?15:300)}
  card.addEventListener('pointerdown',e=>{if(e.target.closest('button')||locked()||e.button!==0)return;start={x:e.clientX,y:e.clientY,id:e.pointerId};dx=dy=0;moved=false;card.classList.remove('demo','new-card');card.classList.add('dragging');card.setPointerCapture?.(e.pointerId)});
  card.addEventListener('pointermove',e=>{if(!start||e.pointerId!==start.id)return;dx=e.clientX-start.x;dy=e.clientY-start.y;if(Math.abs(dx)>7&&Math.abs(dx)>Math.abs(dy)*.8)moved=true;if(moved)paint(dx,dy)});
  card.addEventListener('pointerup',e=>{if(!start)return;if(moved&&Math.abs(dx)>52&&Math.abs(dx)>Math.abs(dy)*.85){start=null;commit(dx>0)}else reset()});card.addEventListener('pointercancel',reset);card.addEventListener('lostpointercapture',()=>{if(start)reset()});return card
}
function picker(){const l=el('label','icon-btn picker');l.title='Прикрепить фотографию';l.append(icon('clip'));const input=el('input');input.type='file';input.accept='image/*';input.setAttribute('aria-label','Прикрепить фотографию');input.disabled=busy||pendingMic||!!recording;input.onchange=()=>{const f=input.files[0];if(!f||!draft)return;if(f.size>20*1024*1024){notify('Фото должно быть меньше 20 МБ.');return}if(!f.type.startsWith('image/')){notify('Выбери изображение.');return}draft.photo=f;render({animate:false})};l.append(input);return l}
function media(entry,edit=false){const m=el('div','media');if(entry.photo){const i=el('img');i.alt='Фото дня';i.loading='lazy';i.src=src(entry.photo);const p=put(el('div','photo-wrap'),i);if(edit)p.append(iconButton('x','Убрать фото',()=>{if(!locked()){draft.photo=null;render({animate:false})}},'remove-media'));m.append(p)}
  if(entry.audio){const p=put(el('div','audio-wrap'),audioPlayer(entry.audio));if(edit)p.append(iconButton('x','Убрать голосовую запись',()=>{if(!locked()){draft.audio=null;render({animate:false})}},'remove-media'));m.append(p)}return m}
function audioPlayer(blob,cls=''){
  const wrap=el('div','audio-player '+cls),a=el('audio');a.preload='metadata';a.src=src(blob);a.controls=false;
  const play=iconButton('play','Воспроизвести голосовое',null,'audio-play icon-btn'),slider=el('input','audio-seek'),label=el('span','audio-time','0:00');
  slider.type='range';slider.min='0';slider.max='100';slider.step='0.1';slider.value='0';slider.disabled=true;slider.setAttribute('aria-label','Позиция голосовой записи');
  const duration=()=>Number.isFinite(a.duration)&&a.duration>0?a.duration:0;
  const time=v=>Math.floor((v||0)/60)+':'+String(Math.floor((v||0)%60)).padStart(2,'0');
  const update=()=>{const d=duration(),t=Number.isFinite(a.currentTime)?a.currentTime:0;slider.disabled=!d;slider.value=d?String(Math.min(100,t/d*100)):'0';slider.style.setProperty('--audio-pct',slider.value+'%');label.textContent=t>0?time(t)+(d?' / '+time(d):''):d?time(d):'0:00'};
  const state=()=>{const active=!a.paused&&!a.ended;play.replaceChildren(icon(active?'pause':'play'));play.setAttribute('aria-label',active?'Пауза':'Воспроизвести голосовое')};
  play.onclick=()=>{if(a.paused||a.ended){try{const p=a.play();p?.catch(()=>{wrap.classList.add('native');a.controls=true;notify('Не удалось запустить голосовое. Попробуй ещё раз.')})}catch(e){wrap.classList.add('native');a.controls=true}}else a.pause()};
  slider.oninput=()=>{const d=duration();if(d)a.currentTime=Number(slider.value)*d/100;update()};
  for(const name of ['loadedmetadata','durationchange','timeupdate','ended','play','pause'])a.addEventListener(name,()=>{update();state()});
  put(wrap,play,slider,label,a);return wrap
}
async function toggleRecord(){
  if(recording){if(recording.rec.state!=='inactive')recording.rec.stop();return}if(busy||swipeBusy||pendingMic)return;
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){notify('Микрофон недоступен. Открой сайт по HTTPS.');return}
  let stream;pendingMic=true;render({animate:false});
  try{stream=await navigator.mediaDevices.getUserMedia({audio:true});const rec=new MediaRecorder(stream),chunks=[],session={rec,stream,timer:null,started:Date.now(),failed:false};const stopTracks=()=>stream.getTracks().forEach(x=>x.stop());
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    rec.onerror=()=>{session.failed=true;clearTimeout(session.timer);stopTracks();recording=null;notify('Не удалось записать голос.');render({animate:false})};
    rec.onstop=()=>{clearTimeout(session.timer);stopTracks();const b=new Blob(chunks,{type:rec.mimeType||chunks[0]?.type||'audio/webm'});if(b.size&&!session.failed&&draft)draft.audio=b;else if(!session.failed)notify('Запись пустая. Попробуй ещё раз.');recording=null;render({animate:false})};
    rec.start();recording=session;session.timer=setTimeout(()=>{if(rec.state!=='inactive')rec.stop()},120000);
  }catch(e){stream?.getTracks().forEach(x=>x.stop());notify('Нет доступа к микрофону. Проверь разрешения браузера.')}finally{pendingMic=false;render({animate:false})}
}
function burst(){const b=el('div','saved-spark');for(let i=0;i<24;i++){const s=el('i'),a=i*Math.PI*2/24,r=75+Math.random()*165;s.style.setProperty('--x',Math.cos(a)*r+'px');s.style.setProperty('--y',Math.sin(a)*r+'px');s.style.setProperty('--r',Math.random()*350+'deg');b.append(s)}document.body.append(b);setTimeout(()=>b.remove(),900)}
async function saveDay(){if(locked()||!draft||!db)return;if(!answered(draft)){notify('Сначала ответь на все вопросы.');return}
  busy=true;let earnedNow=[];render({animate:false});try{const k=draft.date,fromPath=previousTab==='path';await tx('readwrite',s=>s.put({...draft,text:draft.text.trim()}));await load();earnedNow=updateAchievements();draft=null;originalDraft=null;editQuestion=null;tab=fromPath?'path':'history';if(fromPath)setRouteAnchor(k);historyKey=k;justSaved=k;window.scrollTo(0,0);burst()}catch(e){notify('Не удалось сохранить день. Проверь свободное место.')}finally{busy=false;render();if(earnedNow.length)showNewAchievements(earnedNow)}}
function remove(k){confirmDialog('Удалить этот день?','Запись за '+short(k)+' будет удалена.','Удалить',async()=>{try{await tx('readwrite',s=>s.delete(k));await load();historyKey=null;justSaved=null;render();notify('Запись удалена.')}catch(e){notify('Не удалось удалить запись.')}})}
function badges(e){const b=el('div','badges');for(const q of entryCards(e)){const v=answerOf(e,q.id);if(typeof v==='boolean')b.append(el('span','pill'+(v?'':' off'),v?q.shortYes:q.shortNo))}return b}
function renderHistory(n){
  const selected=historyKey&&getEntry(historyKey);
  if(selected){const back=put(button('',()=>{historyKey=null;justSaved=null;render();window.scrollTo(0,0)},'text-button'),icon('left'),el('span','','Все дни'));n.append(back);
    if(justSaved===selected.date){const banner=el('div','complete-strip festive-strip');put(banner,put(el('div'),el('strong','','День в коллекции!'),el('small','','Ещё один день сохранён')));n.append(banner)}
    n.append(el('h1','page-title',full(selected.date)));const p=el('article','paper');p.append(badges(selected));if(selected.text)p.append(el('p','entryText',selected.text));if(selected.photo||selected.audio)p.append(media(selected));put(p,put(el('div','entry-actions'),put(button('Изменить',()=>begin(selected.date),'btn primary'),icon('edit')),button('Удалить',()=>remove(selected.date),'btn danger')));n.append(p);return}
  put(n,el('h1','page-title','Дневник'));
  const d=el('input');d.type='date';d.max=today();d.value=today();d.setAttribute('aria-label','Дата записи');
  const dateBtn=button('Открыть',()=>{if(!d.value||d.value>today()){notify('Выбери сегодняшнюю или прошедшую дату.');return}const e=getEntry(d.value);e?switchTab('history',{key:e.date}):begin(d.value)},'btn');put(n,put(el('div','archive-top'),d,dateBtn));
  if(!entries.length){const empty=el('div','empty-art');put(empty,dog(),el('h2','','Пока пусто'),el('p','','Первый день ждёт тебя.'),button('Отметить сегодня',()=>begin(today()),'btn primary wide'));n.append(empty);return}
  const list=el('div','entry-list');entries.forEach(e=>{const item=button('',()=>switchTab('history',{key:e.date}),'entry-card'),dt=dateOf(e.date),tile=el('span','entry-date-tile '+(moodOf(e)===null?'neutral':moodOf(e)?'good':'bad')),info=el('div','entry-info');put(tile,el('strong','',String(dt.getDate())),el('span','',fmt(dt,{month:'short'})));put(info,el('h3','',firstUpper(fmt(dt,{weekday:'long'}))+' · '+dt.getFullYear()),badges(e));if(e.text)info.append(el('p','entryText',e.text));if(e.photo||e.audio){const attachments=el('div','entry-attachments');if(e.photo)attachments.append(put(el('span'),icon('image'),el('span','','Фото')));if(e.audio)attachments.append(put(el('span'),icon('mic'),el('span','','Голосовое')));info.append(attachments)}put(item,tile,info,icon('chevron'));list.append(item)});n.append(list)
}
function renderStats(n){
  n.append(put(el('div','page-head'),el('h1','page-title','Итоги'),iconButton('award','Достижения',openAchievements)));
  const toggle=el('div','period '+period);for(const [v,label] of [['month','Месяц'],['year','Год']]){const b=button(label,()=>{period=v;render({animate:false})},'');b.setAttribute('aria-pressed',String(period===v));toggle.append(b)}n.append(toggle);
  const y=cursor.getFullYear(),m=cursor.getMonth(),name=period==='month'?fmt(cursor,{month:'long',year:'numeric'}):String(y);
  const delta=v=>()=>{cursor=period==='month'?new Date(y,m+v,1):new Date(y+v,m,1);render({animate:false})};const prev=iconButton('prev','Предыдущий период',delta(-1)),next=iconButton('chevron','Следующий период',delta(1));next.disabled=period==='year'?y>=new Date().getFullYear():dateKey(new Date(y,m,1)).slice(0,7)>=today().slice(0,7);
  n.append(put(el('div','row pager'),prev,el('strong','',name),next));
  const prefix=period==='year'?String(y):dateKey(new Date(y,m,1)).slice(0,7),a=entries.filter(e=>e.date.startsWith(prefix)),map=new Map(a.map(e=>[e.date,e])),good=a.filter(e=>moodOf(e)===true).length,bad=a.filter(e=>moodOf(e)===false).length,useful=a.filter(e=>usefulOf(e)===true).length;
  const metrics=el('div','stats-cards');for(const [v,label,cls,ico] of [[a.length,'Отмечено дней','','calendar'],[good,'Хорошие дни','good','smile'],[bad,'Плохие дни','bad','cloud'],[useful,'Было полезное','useful','zap']]){const metric=el('div','metric '+(cls||'total'));if(!cls){const days=period==='year'?yearLength(y):new Date(y,m+1,0).getDate(),percent=Math.round(v/days*100);const count=put(el('div','metric-value'),el('strong','',String(v)),el('small','','/ '+days));const ring=put(el('div','metric-ring'),el('b','',percent+'%'));ring.style.setProperty('--pct',percent+'%');put(metric,put(el('div','metric-total-copy'),el('span','','Дней в коллекции'),count),ring)}else{put(metric,icon(ico),el('strong','',String(v)),el('span','',label))}metrics.append(metric)}n.append(metrics);const custom=new Map();for(const e of a)for(const q of entryCards(e)){if(q.id==='good'||q.id==='useful')continue;const v=answerOf(e,q.id);if(typeof v!=='boolean')continue;const item=custom.get(q.id)||{q,yes:0,no:0};item[v?'yes':'no']++;custom.set(q.id,item)}if(custom.size){const section=el('div','custom-stats');for(const {q,yes,no} of custom.values())section.append(put(el('div','custom-stat'),el('strong','',q.title),put(el('div'),el('span','pill',q.yes+' · '+yes),el('span','pill off',q.no+' · '+no))));n.append(section)}
  const cal=el('div','calendar-paper');cal.append(el('h2','section-title',period==='year'?'Мозаика года':'Мозаика месяца'));
  function monthGrid(month,mini){const grid=el('div',mini?'mini-grid':'cal-grid');if(!mini)for(const d of ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'])grid.append(el('span','day-name',d));for(let i=0;i<(new Date(y,month,1).getDay()+6)%7;i++)grid.append(el('span'));for(let day=1;day<=new Date(y,month+1,0).getDate();day++){const k=dateKey(new Date(y,month,day)),e=map.get(k),future=k>today();const b=button(String(day),()=>e?switchTab('history',{key:k}):begin(k),'calendar-cell'+(e?' '+(moodOf(e)===null?'neutral':moodOf(e)?'good':'bad')+(usefulOf(e)?' useful':''):'')+(future?' future':''));b.disabled=future;b.setAttribute('aria-label',full(k)+(e?', '+moodLabel(e).toLowerCase():', без записи'));grid.append(b)}return grid}
  if(period==='year'){const year=el('div','year-grid');year.style.marginTop='14px';for(let i=0;i<12;i++)year.append(put(el('div','mini-month'),el('h3','',fmt(new Date(y,i,1),{month:'short'})),monthGrid(i,true)));cal.append(year)}else cal.append(monthGrid(m,false));
  const legend=el('div','cal-label');for(const [label,cls] of [['Хорошо','good'],['Плохо','bad'],['Полезное','useful']])legend.append(put(el('span'),el('i','legend-dot '+cls),el('span','',label)));cal.append(legend);n.append(cal);
  const recap=button('',()=>openRecap(name,a,good,bad,useful),'recap-btn');put(recap,icon('sparkle'),el('span','','История '+(period==='month'?'месяца':'года')),icon('right'));recap.disabled=!a.length;n.append(recap);n.append(makeAchievementLink())
}
function openRecap(name,a,good,bad,useful){let idx=0;const slides=[{n:a.length,title:'Дней в коллекции',cls:''},{n:good,title:'Хороших дней',cls:'good'},{n:bad,title:'Сложных дней',cls:'bad'},{n:useful,title:'Дней с пользой',cls:''}];const over=el('div','overlay');over.setAttribute('role','dialog');over.setAttribute('aria-modal','true');over.setAttribute('aria-label','История периода');function draw(){const s=slides[idx],story=el('div','recap '+s.cls),bars=el('div','story-bars');slides.forEach((x,i)=>bars.append(el('i',i<=idx?'active':'')));const head=put(el('div','story-head'),el('span','',firstUpper(name)),iconButton('x','Закрыть историю',closeOverlay));const body=put(el('div','story-content'),el('strong','',String(s.n)),el('h2','',s.title),dog());const back=button('Назад',()=>{idx--;draw()},'btn');back.disabled=idx===0;const next=button(idx===slides.length-1?'Готово':'Далее',()=>{if(idx===slides.length-1)closeOverlay();else{idx++;draw()}},'btn primary');put(story,bars,head,body,put(el('div','story-controls'),back,next));let start=null;story.addEventListener('pointerdown',e=>{if(!e.target.closest('button'))start=e.clientX});story.addEventListener('pointerup',e=>{if(start===null)return;const dx=e.clientX-start;start=null;if(dx<-45&&idx<slides.length-1){idx++;draw()}else if(dx>45&&idx>0){idx--;draw()}});over.replaceChildren(story)}draw();over.onclick=e=>{if(e.target===over)closeOverlay()};id('overlays').replaceChildren(over)}
const fortunes=[
'Сегодня судьба подкинет знак. Вероятно, это будет чек из «Пятёрочки»',
'Звёзды сошлись. А твои планы разошлись',
'Скоро на твоём пути появится мудрый человек. Не факт, что трезвый',
'Сегодня ты сделаешь что-то великое. Например, помоешь кружку',
'Вселенная на твоей стороне. Но у неё сегодня выходной',
'Тебя ждёт финансовый рост. На два рубля кешбэка',
'Сегодня лучше не принимать важных решений на голодный желудок',
'Ты найдёшь смысл жизни. Он лежит где-то под пледом',
'Грядёт встреча с прекрасным. Открой холодильник',
'Сегодня ты почти станешь легендой. Почти',
'Кармические долги списаны. Коммуналка — нет',
'Внутренний голос скажет: «Да ну нахер, завтра»',
'Скоро ты откроешь новую главу. Или ещё одну вкладку',
'Сегодня у тебя всё получится. Особенно случайно',
'Судьба приготовила сюрприз. Надеюсь, с нормальной доставкой',
'Период ретроградного похуизма официально открыт',
'Следуй за мечтой. Но сначала в туалет',
'Впереди большие перемены. Поменяй хотя бы наволочку',
'Кофе сегодня будет твоим духовным наставником',
'Ты встретишь человека, который бесит. Возможно, в зеркале',
'Твой потенциал безграничен, но зарядка на телефоне — нет',
'Удача улыбнётся тебе. Не забудь улыбнуться в ответ',
'Сегодня кто-то скажет умную мысль. Удиви всех и будь этим кем-то',
'Гороскоп рекомендует не вступать в спор с долбоёбами. Экономь батарейку',
'Наконец-то найдёшь потерянное. Скорее всего, носок',
'Не откладывай на завтра то, что можно вообще не делать',
'Меркурий достал всех. Официально виноват он',
'В ближайшее время ожидается внезапный прилив мотивации на три минуты',
'Сегодня твоя аура пахнет кофе и сомнительными решениями',
'Хвост трубой. Даже если день пошёл по пизде, ты ещё в игре'
];
let fortuneLast=-1;
function openFortune(){
 const {sheet}=makeSheet('Предсказание','fortune-sheet');const visual=el('div','fortune-visual'),img=el('img');img.src='assets/visuals/fortune.webp';img.alt='Шар предсказаний';put(visual,img,el('i','fortune-glint'),el('i','fortune-glint second'));const message=el('p','fortune-message','Шар думает…');const again=button('Ещё предсказание',()=>{clearTimeout(fortuneTimer);draw()},'btn wide');sheet.append(el('h2','sheet-title','Что скажет судьба?'),visual,message,again);
 function draw(){again.disabled=true;message.textContent='Шар думает…';visual.classList.add('thinking');fortuneTimer=setTimeout(()=>{let i=Math.floor(Math.random()*fortunes.length);if(i===fortuneLast)i=(i+1)%fortunes.length;fortuneLast=i;message.textContent=fortunes[i];visual.classList.remove('thinking');message.animate?.([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:420});again.disabled=false},2200)}draw()
}
function openSettings(){
 const {sheet}=makeSheet('Настройки','settings-sheet');const originalCards=config().map(q=>({...q})),working=originalCards.map(q=>({...q}));let name=appName(),nameField=el('input','settings-input');nameField.maxLength=34;nameField.value=name;nameField.setAttribute('aria-label','Название приложения');nameField.oninput=()=>name=nameField.value;
 const list=el('div','settings-list'),counter=el('span','settings-count'),add=put(button('',()=>{if(working.length>=10)return;const id='q-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);working.push({id,title:'',yes:'Да',no:'Нет',shortYes:'Да',shortNo:'Нет',waiting:'Вопрос',color:'#3d271b'});draw()},'btn wide add-question'),icon('plus'),el('span','','Добавить вопрос'));
 function field(value,placeholder,onChange,max=100){const inp=el('input','settings-input');inp.value=value;inp.placeholder=placeholder;inp.maxLength=max;inp.setAttribute('aria-label',placeholder);inp.oninput=()=>onChange(inp.value);return inp}
 function draw(){list.replaceChildren();counter.textContent=working.length+' / 10';add.disabled=working.length>=10;
  working.forEach((q,i)=>{const head=put(el('div','setting-card-head'),el('strong','','Карточка '+(i+1)));const up=iconButton('up','Переместить выше',()=>{[working[i-1],working[i]]=[working[i],working[i-1]];draw()},'icon-btn small-setting');up.disabled=i===0;const down=iconButton('down','Переместить ниже',()=>{[working[i+1],working[i]]=[working[i],working[i+1]];draw()},'icon-btn small-setting');down.disabled=i===working.length-1;const del=iconButton('trash','Удалить вопрос',()=>{working.splice(i,1);draw()},'icon-btn small-setting');put(head,up,down,del);
   const title=field(q.title,'Вопрос',v=>{q.title=v;if(q.id!=='good'&&q.id!=='useful')q.waiting=v},95),yes=field(q.yes,'Положительный ответ',v=>{q.yes=v;q.shortYes=v},35),no=field(q.no,'Отрицательный ответ',v=>{q.no=v;q.shortNo=v},35);put(list,put(el('div','setting-card'),head,title,put(el('div','setting-answers'),put(el('label'),el('span','','Положительный'),yes),put(el('label'),el('span','','Отрицательный'),no))))})
 }draw();
 const save=button('Сохранить настройки',()=>{if(!name.trim()){notify('Введи название приложения');return}if(!working.length){notify('Добавь хотя бы один вопрос');return}if(working.some(q=>!q.title.trim()||!q.yes.trim()||!q.no.trim())){notify('Заполни все поля карточек');return}prefs={name:name.trim(),cards:working.map(q=>{const before=originalCards.find(x=>x.id===q.id)||(questions[q.id]&&{id:q.id,...questions[q.id]});const modified=before&&['title','yes','no'].some(k=>q[k].trim()!==before[k].trim());return {...q,id:modified?'q-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7):q.id,title:q.title.trim(),yes:q.yes.trim(),no:q.no.trim(),shortYes:modified?q.yes.trim():q.shortYes.trim(),shortNo:modified?q.no.trim():q.shortNo.trim(),waiting:modified?q.title.trim():q.waiting.trim()}})};writeLocal('dog-days:settings-v5',prefs);closeOverlay();render({animate:false});notify('Настройки сохранены')},'btn primary wide sheet-action');
 const exportBtn=put(button('',exportDiary,'btn wide settings-export'),icon('download'),el('span','','Экспорт дневника'));
 put(sheet,el('h2','sheet-title','Настройки'),put(el('label','settings-label'),el('span','','Название приложения'),nameField),put(el('div','settings-heading'),el('h3','','Вопросы дня'),counter),list,add,button('Вернуть стандартные вопросы',()=>{working.splice(0,working.length,...defaultQuestions());draw()},'btn wide settings-reset'),save,put(el('div','settings-heading'),el('h3','','Данные')),el('p','sheet-muted settings-export-note','Записи хранятся только на этом устройстве. Markdown-файл сохраняет даты, ответы и текстовые заметки. Фото и голосовые остаются в приложении.'),exportBtn)
}
function mdEscape(s){return String(s??'').replace(/\\/g,'\\\\').replace(/([`*_{}\[\]#])/g,'\\$1')}
const dmy=k=>{const [y,m,d]=k.split('-');return d+'.'+m+'.'+y};
function diaryMarkdown(){
 const ordered=[...entries].sort((a,b)=>a.date.localeCompare(b.date)),lines=['# '+mdEscape(appName()),'','Экспорт: '+full(today()),'Записей: '+ordered.length,''];
 if(!ordered.length){lines.push('Пока нет записей.','');return lines.join('\n')}
 const years=new Map();
 for(const e of ordered){const y=e.date.slice(0,4),m=Number(e.date.slice(5,7))-1;if(!years.has(y))years.set(y,new Map());const months=years.get(y);if(!months.has(m))months.set(m,[]);months.get(m).push(e)}
 lines.push('## Оглавление','');
 for(const [y,months] of years){
  lines.push('- '+y);
  for(const m of months.keys())lines.push('  - ['+monthNames[m]+'](#'+y+'-'+String(m+1).padStart(2,'0')+')');
 }
 lines.push('');
 for(const [y,months] of years){
  for(const [m,days] of months){
   lines.push('<a id="'+y+'-'+String(m+1).padStart(2,'0')+'"></a>','');
   for(const e of days){
    lines.push('## '+dmy(e.date),'');
    for(const q of entryCards(e)){const v=answerOf(e,q.id);if(typeof v==='boolean')lines.push('- **'+mdEscape(q.title)+'**: '+mdEscape(v?q.yes:q.no))}
    const text=(e.text||'').trim();if(text)lines.push('',text);
    const extras=[];if(e.photo)extras.push('фото');if(e.audio)extras.push('голосовое');
    if(extras.length)lines.push('','Вложения: '+extras.join(', ')+' (файлы остаются в приложении).');
    lines.push('');
   }
  }
 }
 return lines.join('\n')
}
function exportDiary(){
 try{
  const blob=new Blob([diaryMarkdown()],{type:'text/markdown;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a');
  a.href=url;a.download='dnevnik-'+today()+'.md';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  notify(entries.length?'Дневник экспортирован в Markdown.':'Пустой дневник сохранён в Markdown.')
 }catch(e){notify('Не удалось экспортировать дневник.')}
}

document.querySelectorAll('nav button').forEach((b,i)=>{b.querySelector('.nav-icon').append(icon(['sun','path','book','chart'][i]));b.onclick=()=>switchTab(b.dataset.tab)});
$('.brand').onclick=e=>{e.preventDefault();switchTab('day')};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(id('overlays').childElementCount)closeOverlay();else if(draft)leaveEditor()}});
(async()=>{try{db=await open();await load();updateAchievements()}catch(e){notify('Хранилище недоступно. Открой сайт в обычной вкладке браузера.')}render()})();
