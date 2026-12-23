'use strict';
// Route data, seasonal graphics and achievements. Loaded before app.js.
const ROOT_ART='assets/illustrations/';
const HERO_ART='assets/visuals/hero.webp',BLINK_ART='assets/visuals/hero-blink.webp',PATH_DOG='assets/visuals/path-dog.webp';
const dogSrc=(pose='neutral')=>'assets/visuals/coffee-dog.webp';
const seasonArt={
  winter:['pine','snowdrifts','bare-tree','frozen-pond','snowflakes'],
  spring:['blossom-branch','puddle','sprouts','crocuses','rain-cloud'],
  summer:['leafy-tree','daisies','sun','pond','flowering-bush'],
  autumn:['autumn-tree','fallen-leaves','mushrooms','rain-cloud','acorns']
};
const seasonNames={winter:'Зима',spring:'Весна',summer:'Лето',autumn:'Осень'};
const monthNames=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const shortMonths=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
const seasonOf=d=>d.getMonth()<2||d.getMonth()===11?'winter':d.getMonth()<5?'spring':d.getMonth()<8?'summer':'autumn';
function seasonImage(season,name,cls=''){const i=el('img',cls);i.src=ROOT_ART+'seasons/'+season+'/'+name+'.webp';i.alt='';i.draggable=false;i.decoding='async';i.loading='lazy';return i}
const yearLength=y=>(Date.UTC(y+1,0,1)-Date.UTC(y,0,1))/86400000;
function ordinal(d){return Math.round((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-Date.UTC(d.getFullYear(),0,1))/86400000)}
const routeX=i=>50+24*Math.sin(i*1.02+.8)+3*Math.sin(i*.27);
const DAY_SPACING=100, MONTH_HEAD=52, MONTH_TAIL=20;
let routeYear=new Date().getFullYear(),routeAnchor=null,routeCurrentView=null;
function setRouteAnchor(k){const d=dateOf(k);routeYear=d.getFullYear();routeAnchor=k}
function readLocal(key,fallback){try{const v=localStorage.getItem(key);return v===null?fallback:JSON.parse(v)}catch{return fallback}}
function writeLocal(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
const awardData=[
 {id:'first-week',title:'Первая неделя',description:'Семь отмеченных дней — семь кусочков твоей истории.'},
 {id:'first-photo',title:'Фото на память',description:'Добавить первую фотографию к записи.'},
 {id:'first-voice',title:'Голос из прошлого',description:'Сохранить первую голосовую заметку.'},
 {id:'first-month',title:'Первый месяц',description:'Отметить тридцать дней в любом ритме.'},
 {id:'season-change',title:'Смена сезона',description:'Записать дни в двух разных временах года.'},
 {id:'year-completed',title:'Кругосветка',description:'Добраться до конца года, в котором есть хотя бы одна запись.'},
 {id:'first-day',title:'Первый шаг',description:'Отметить свой первый день.',ico:'path',tone:'gold'},
 {id:'streak-3',title:'Вошёл во вкус',description:'Отметить три дня подряд.',ico:'flame',tone:'coral'},
 {id:'streak-7',title:'Хвост трубой',description:'Отметить семь дней подряд.',ico:'flame',tone:'gold'},
 {id:'streak-14',title:'Железная лапа',description:'Отметить четырнадцать дней подряд.',ico:'trophy',tone:'sky'},
 {id:'streak-30',title:'Привычка на лапах',description:'Отметить тридцать дней подряд.',ico:'flame',tone:'violet'},
 {id:'days-50',title:'Полтинник',description:'Собрать 50 записей.',ico:'calendar',tone:'gold'},
 {id:'days-100',title:'Соточка',description:'Собрать 100 записей.',ico:'trophy',tone:'coral'},
 {id:'days-200',title:'Марафонец в тапках',description:'Собрать 200 записей.',ico:'path',tone:'sky'},
 {id:'photo-10',title:'Папарацци',description:'Добавить фото в десять записей.',ico:'camera',tone:'violet'},
 {id:'voice-10',title:'Свой подкаст',description:'Записать голосовое в десять дней.',ico:'mic',tone:'sky'},
 {id:'text-10',title:'Пёс-писатель',description:'Написать десять текстовых заметок.',ico:'edit',tone:'gold'},
 {id:'multimedia',title:'Полный фарш',description:'Добавить текст, фото и голосовое в один день.',ico:'sparkle',tone:'coral'},
 {id:'good-10',title:'Солнце светит',description:'Отметить десять хороших дней.',ico:'sun',tone:'gold'},
 {id:'useful-10',title:'Деловая колбаса',description:'Отметить десять дней с пользой.',ico:'zap',tone:'violet'}
];
let earnedAwards=readLocal('dog-days:awards-v1',{});
if(!earnedAwards||Array.isArray(earnedAwards)||typeof earnedAwards!=='object')earnedAwards={};
function calculateAwards(source,now){
  const ordered=[...source].sort((a,b)=>a.date.localeCompare(b.date)),result={};
  if(ordered.length>=7)result['first-week']=ordered[6].date;
  if(ordered.length>=30)result['first-month']=ordered[29].date;
  const photo=ordered.find(e=>e.photo),voice=ordered.find(e=>e.audio);
  if(photo)result['first-photo']=photo.date;if(voice)result['first-voice']=voice.date;
  if(ordered.length){const firstSeason=seasonOf(dateOf(ordered[0].date)),second=ordered.find(e=>seasonOf(dateOf(e.date))!==firstSeason);if(second)result['season-change']=second.date;
    const complete=ordered.find(e=>e.date.endsWith('-12-31')||e.date.slice(0,4)<now.slice(0,4));
    if(complete){const end=complete.date.slice(0,4)+'-12-31';if(end<=now)result['year-completed']=end}
  }
  const nth=(id,arr,count)=>{if(arr.length>=count)result[id]=arr[count-1].date};
  nth('first-day',ordered,1);nth('days-50',ordered,50);nth('days-100',ordered,100);nth('days-200',ordered,200);
  nth('photo-10',ordered.filter(e=>e.photo),10);nth('voice-10',ordered.filter(e=>e.audio),10);nth('text-10',ordered.filter(e=>e.text?.trim()),10);nth('multimedia',ordered.filter(e=>e.text?.trim()&&e.photo&&e.audio),1);
  nth('good-10',ordered.filter(e=>moodOf(e)===true),10);nth('useful-10',ordered.filter(e=>usefulOf(e)===true),10);
  let run=0,prev=null;for(const e of ordered){run=prev&&Math.round((dateOf(e.date)-dateOf(prev))/86400000)===1?run+1:1;prev=e.date;for(const n of [3,7,14,30])if(run>=n&&!result['streak-'+n])result['streak-'+n]=e.date}
  return result
}
function updateAchievements(){const calculated=calculateAwards(entries,today()),fresh=[];for(const a of awardData){if(calculated[a.id]&&!earnedAwards[a.id]){earnedAwards[a.id]=calculated[a.id];fresh.push(a.id)}}writeLocal('dog-days:awards-v1',earnedAwards);return fresh}
function awardImage(id,cls=''){const a=awardData.find(a=>a.id===id);if(a?.ico)return put(el('span','award-art award-medallion '+a.tone+' '+cls),icon(a.ico));const i=el('img','award-art '+cls);i.src=ROOT_ART+'achievements/'+id+'.webp';i.alt='';i.draggable=false;i.decoding='async';return i}
function earnedCount(){return awardData.filter(a=>!!earnedAwards[a.id]).length}
function makeSheet(title,extra=''){
 const over=el('div','overlay route-overlay'),sheet=el('div','route-sheet '+extra);
 over.setAttribute('role','dialog');over.setAttribute('aria-modal','true');over.setAttribute('aria-label',title);
 const head=el('div','sheet-head');put(head,el('div','sheet-grip'),iconButton('x','Закрыть',closeOverlay,'sheet-close icon-btn'));
 sheet.append(head);over.append(sheet);over.onclick=e=>{if(e.target===over)closeOverlay()};
 id('overlays').replaceChildren(over);return {over,sheet}
}
function openRouteDate(k){
 if(k>today())return;routeAnchor=k;
 const e=getEntry(k),{sheet}=makeSheet(full(k),'date-sheet');
 put(sheet,el('div','sheet-date-label',firstUpper(fmt(dateOf(k),{weekday:'long'}))),el('h2','sheet-title',short(k)));
 if(e){
   sheet.append(badges(e));if(e.text)sheet.append(el('p','sheet-memory',e.text.length>280?e.text.slice(0,280)+'…':e.text));
   if(e.photo){const img=el('img','sheet-photo');img.src=src(e.photo);img.alt='Фото дня';sheet.append(img)}
   if(e.audio){sheet.append(audioPlayer(e.audio,'sheet-audio'))}
   if(!e.text&&!e.photo&&!e.audio)sheet.append(el('p','sheet-muted','День отмечен.'));
   put(sheet,put(button('Открыть день',()=>{closeOverlay();switchTab('history',{key:k})},'btn primary wide sheet-action'),icon('right')));
 }else{
   const empty=el('div','sheet-empty');put(empty,dog('',k===today()?'neutral':'sleeping'),put(el('div'),el('strong','',k===today()?'Как прошёл твой день?':'День без записи'),el('p','',k===today()?'Отметь его, пока он здесь.':'Можно вернуться к нему в любой момент.')));sheet.append(empty);
   put(sheet,put(button(k===today()?'Отметить сегодня':'Отметить день',()=>{closeOverlay();begin(k)},'btn primary wide sheet-action'),icon('right')));
 }
}
function makeAchievementLink(){
 const b=button('',openAchievements,'achievement-link');put(b,put(el('div','achievement-link-art'),awardImage('first-week')),put(el('div','achievement-link-copy'),el('strong','','Достижения'),el('small','',earnedCount()+' из '+awardData.length+' открыто')),icon('chevron'));return b
}
function openAchievements(){
 const {sheet}=makeSheet('Достижения','achievement-sheet');
 put(sheet,el('h2','sheet-title','Достижения'),el('p','sheet-muted',earnedCount()+' из '+awardData.length+' открыто'));
 const grid=el('div','achievement-grid');for(const a of awardData){const unlocked=!!earnedAwards[a.id],b=button('',()=>showAwardDetail(a.id),'achievement-card '+(unlocked?'unlocked':'not-yet'));
 put(b,awardImage(a.id),el('strong','',a.title),unlocked?put(el('span','award-status'),icon('check'),el('span','','Открыто')):put(el('span','award-status'),icon('lock'),el('span','','Впереди')));grid.append(b)}sheet.append(grid);
}
function showAwardDetail(aid){const a=awardData.find(x=>x.id===aid);if(!a)return;const {sheet}=makeSheet(a.title,'award-detail');const yes=!!earnedAwards[aid];put(sheet,awardImage(aid,yes?'dd-achievement--appear':'locked-award'),el('h2','sheet-title',a.title),el('p','sheet-muted',a.description));if(yes)sheet.append(el('p','award-date','Открыто '+short(earnedAwards[aid])));put(sheet,button('Все достижения',openAchievements,'btn primary wide sheet-action'))}
function showNewAchievements(ids){let pos=0;function draw(){const a=awardData.find(x=>x.id===ids[pos]);if(!a)return;const {sheet}=makeSheet(a.title,'award-celebration');const visual=el('div','celebration-visual');put(visual,el('span','confetti-glyph one','✷'),awardImage(a.id,'dd-achievement--appear'),dog('celebration-dog dd-mascot--jump','jumping'),el('span','confetti-glyph two','✦'));put(sheet,visual,el('div','new-award-label','Новое достижение'),el('h2','sheet-title',a.title+'!'),el('p','sheet-muted',a.description),button(pos<ids.length-1?'Следующее':'Продолжить путь',()=>{if(++pos<ids.length)draw();else closeOverlay()},'btn primary wide sheet-action'));burst()}draw()}
function showMapLegend(){const {sheet}=makeSheet('Цвета маршрута','legend-sheet');sheet.append(el('h2','sheet-title','Дни на карте'));const data=[['good','Хороший день','check'],['bad','Плохой день','minus'],['neutral','Отмечен (свои вопросы)','check'],['missed','Без записи',null],['future','Будущая дата','lock']];for(const [cls,label,ico] of data){const circle=el('span','route-dot '+cls);if(ico)circle.append(icon(ico));sheet.append(put(el('div','legend-sheet-row'),circle,el('strong','',label)))}sheet.append(put(el('div','legend-sheet-row'),el('span','route-useful-sample','•'),el('strong','','Маленькая точка — было что-то полезное')));sheet.append(put(el('div','legend-sheet-row'),icon('mic'),el('strong','','Голосовое сообщение')),put(el('div','legend-sheet-row'),icon('image'),el('strong','','Фотография')))}
function monthLayout(y){let top=0;const out=[];for(let m=11;m>=0;m--){const days=new Date(y,m+1,0).getDate(),height=MONTH_HEAD+days*DAY_SPACING+MONTH_TAIL;out.push({m,days,top,height});top+=height}return out}
function dayY(mInfo,day){return MONTH_HEAD+(mInfo.days-day+.5)*DAY_SPACING}
function renderRoute(n){
 const now=today(),nowDate=dateOf(now),y=routeYear,yearDays=yearLength(y),recorded=entries.filter(e=>e.date.startsWith(String(y)+'-')).length,map=new Map(entries.filter(e=>e.date.startsWith(String(y)+'-')).map(e=>[e.date,e]));
 const scene=el('div','route-scene');for(const season of Object.keys(seasonArt)){const layer=el('div','route-landscape '+season);layer.setAttribute('aria-hidden','true');scene.append(layer)}scene.dataset.season=seasonOf(dateOf(routeAnchor||now));n.append(scene);
 const snow=el('div','route-snow');snow.setAttribute('aria-hidden','true');for(let i=0;i<42;i++){const f=el('i');f.style.setProperty('--left',((i*37.13)%100)+'%');f.style.setProperty('--size',(1.4+(i%5)*.85)+'px');f.style.setProperty('--duration',(8+(i%7)*1.6)+'s');f.style.setProperty('--delay',(-i*1.17)+'s');f.style.setProperty('--drift',((i%3-1)*38)+'px');snow.append(f)}scene.append(put(el('div','cabin-light'),el('i')),snow);
 const controls=el('div','route-controls'),currentY=nowDate.getFullYear(),earliest=entries.length?Number(entries[entries.length-1].date.slice(0,4)):currentY,minYear=Math.min(currentY-2,earliest,y);
 const monthButton=put(button('',()=>openPeriodPicker(),'route-period'),icon('calendar'),el('span','',monthNames[dateOf(routeAnchor||now).getMonth()]+' '+y),icon('down'));
 const title=put(el('div','route-heading'),el('h1','','Твой путь'),put(el('div','route-heading-actions'),monthButton,iconButton('trophy','Достижения',openAchievements,'route-award-btn icon-btn')));controls.append(title);
 let streak=0;const daySet=new Set(entries.map(e=>e.date)),d=dateOf(now);if(!daySet.has(now))d.setDate(d.getDate()-1);while(daySet.has(dateKey(d))){streak++;d.setDate(d.getDate()-1)}
 const currentMonth=()=>entries.filter(e=>e.date.startsWith((routeAnchor||now).slice(0,7))).length;
 const monthNum=el('strong','',String(currentMonth()));
 const p=el('div','route-progress route-summary');for(const [v,label,ico] of [[el('strong','',String(recorded)),'В этом году','calendar'],[monthNum,'За месяц','sparkle'],[el('strong','',String(streak)),'Серия сейчас','flame']])p.append(put(el('div','route-metric'),icon(ico),put(el('div'),v,el('small','',label))));controls.append(p);n.append(controls);
 function openPeriodPicker(){let yy=y,mm=Number((routeAnchor||now).slice(5,7))-1;const {sheet}=makeSheet('Месяц и год','period-sheet');sheet.append(el('h2','sheet-title','Куда отправимся?'));const selector=el('div','period-year'),grid=el('div','period-months');const label=el('strong','',String(yy));const prev=iconButton('prev','Предыдущий год',()=>{yy--;redraw()}),next=iconButton('chevron','Следующий год',()=>{yy++;redraw()});put(selector,prev,label,next);
  function redraw(){label.textContent=String(yy);prev.disabled=yy<=minYear;next.disabled=yy>=currentY+1;grid.replaceChildren();monthNames.forEach((v,i)=>{const b=button(v,()=>{mm=i;redraw()},'period-month'+(i===mm?' selected':''));grid.append(b)})}redraw();
  put(sheet,selector,grid,button('Перейти',()=>{closeOverlay();const day=Math.min(nowDate.getDate(),new Date(yy,mm+1,0).getDate());const k=dateKey(new Date(yy,mm,day,12));if(yy!==y){setRouteAnchor(k);render({animate:false})}else goTo(k,true)},'btn primary wide sheet-action'))
 }
 const frame=el('div','route-frame'),scroll=el('div','route-scroll');scroll.setAttribute('aria-label','Карта дней года, от января снизу до декабря вверху');scroll.tabIndex=0;
 const stage=el('div','route-stage'),layout=monthLayout(y),datePositions=new Map();let dogNode=null;
 function pointX(d){return routeX(ordinal(d))}
 for(const info of layout){
   const {m,days,height,top}=info,season=seasonOf(new Date(y,m,1)),art=seasonArt[season],month=el('section','route-month '+season);
   month.style.height=height+'px';month.dataset.month=String(m);
   const name=el('div','route-month-name');put(name,el('strong','',monthNames[m]),el('small','',seasonNames[season]));const firstDate=new Date(y,m,days,12);name.style.setProperty('--month-side',pointX(firstDate)<50?'right':'left');if(pointX(firstDate)<50)name.classList.add('right-side');month.append(name);
   const points=[];for(let day=days;day>=1;day--){const d=new Date(y,m,day,12),k=dateKey(d),x=pointX(d),yy=dayY(info,day);points.push({d,k,x,y:yy});datePositions.set(k,{y:top+yy,x});}
   const svg=el('div','route-line'),topD=new Date(y,m,days+1,12),bottomD=new Date(y,m,0,12),last=points[points.length-1],first=points[0];
   const edgeTop={x:(first.x+pointX(topD))*.5,y:0,k:dateKey(topD)},edgeBottom={x:(last.x+pointX(bottomD))*.5,y:height,k:dateKey(bottomD)};
   const chain=[edgeTop,...points,edgeBottom];let markup='<svg viewBox="0 0 100 '+height+'" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">';
   for(let i=0;i<chain.length-1;i++){const a=chain[i],b=chain[i+1],half=(b.y-a.y)*.55;if(i===0&&m===11||i===chain.length-2&&m===0)continue;const future=a.k>now||b.k>now;markup+='<path d="M '+a.x+' '+a.y+' C '+a.x+' '+(a.y+half)+' '+b.x+' '+(b.y-half)+' '+b.x+' '+b.y+'" class="'+(future?'future':'past')+'" vector-effect="non-scaling-stroke" />'}markup+='</svg>';svg.innerHTML=markup;month.append(svg);
   for(const p of points){
     const e=map.get(p.k),current=p.k===now,future=p.k>now,cls=future?'future':e?moodOf(e)===null?'neutral':moodOf(e)?'good':'bad':'missed';
     const date=button('',()=>openRouteDate(p.k),'route-date '+(p.x<50?'label-right':'label-left')+(current?' today':'')+(future?' locked':'')+(e?' recorded':''));
     date.style.top=p.y+'px';date.style.left=p.x+'%';date.dataset.date=p.k;date.disabled=future;if(current)date.setAttribute('aria-current','date');
     date.setAttribute('aria-label',full(p.k)+(future?', будущая дата':current?', сегодня':'')+(e?(', '+moodLabel(e).toLowerCase())+(usefulOf(e)?', было полезное':'')+(e.audio?', голосовое':'')+(e.photo?', фотография':''):', без записи'));
     const circle=el('span','route-dot '+cls+(current?' current-dot':''));if(future)circle.append(icon('lock'));else if(e)circle.append(icon(moodOf(e)===false?'minus':'check'));else if(current)circle.append(el('span','route-current-center'));
     if(usefulOf(e))circle.append(el('i','useful-mark'));
     const label=el('span','route-date-label');put(label,el('strong','',p.d.getDate()+' '+shortMonths[m]));if(current)label.append(el('small','today-tag','Сегодня'));else if(e)label.append(el('small','',moodLabel(e)));
     if(e?.audio||e?.photo){const media=el('span','route-media');if(e.audio)media.append(put(el('span','route-media-icon'),icon('mic')));if(e.photo)media.append(put(el('span','route-media-icon'),icon('image')));label.append(media)}
     put(date,circle,label);
     if(current){dogNode=dog('route-dog'+(justSaved===now?' route-happy':' dd-mascot--idle'),justSaved===now?'happy':'neutral');dogNode.src=PATH_DOG;date.append(dogNode)}
     const awardsHere=awardData.filter(a=>earnedAwards[a.id]===p.k);
     if(awardsHere.length){const a=awardsHere[0];const pin=button('',()=>showAwardDetail(a.id),'route-milestone '+(p.x<50?'milestone-left':'milestone-right'));pin.setAttribute('aria-label',a.title+(awardsHere.length>1?', ещё '+(awardsHere.length-1):''));pin.style.top=p.y+'px';pin.style.left=p.x+'%';pin.append(awardImage(a.id));if(awardsHere.length>1)pin.append(el('span','milestone-more','+'+(awardsHere.length-1)));month.append(pin)}
     month.append(date);
   }
   stage.append(month);
 }
 scroll.append(stage);frame.append(scroll);const jump=put(button('',()=>{if(routeYear!==currentY){setRouteAnchor(now);render({animate:false})}else goTo(now,true)},'route-today-btn'),icon('path'),el('span','','Сегодня'));const help=iconButton('help','Что означают отметки',showMapLegend,'route-help icon-btn');const floating=put(el('div','route-floating'),jump,help);frame.append(floating);n.append(frame);
 const goTo=(k,smooth=false)=>{const p=datePositions.get(k);if(!p)return;routeAnchor=k;scene.dataset.season=seasonOf(dateOf(k));const target=Math.max(0,p.y-Math.max(110,scroll.clientHeight*.43));if(scroll.scrollTo)scroll.scrollTo({top:target,behavior:smooth&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'auto'});else scroll.scrollTop=target};
 const updateMonth=m=>{monthButton.children[1].textContent=monthNames[m]+' '+y;monthNum.textContent=String(entries.filter(e=>e.date.startsWith(dateKey(new Date(y,m,1)).slice(0,7))).length)};
 let scrollTick=false;scroll.addEventListener('scroll',()=>{if(scrollTick)return;scrollTick=true;requestAnimationFrame(()=>{scrollTick=false;const middle=scroll.scrollTop+scroll.clientHeight*.43;const section=layout.find(i=>middle>=i.top&&middle<i.top+i.height)||layout[layout.length-1];updateMonth(section.m);const day=Math.max(1,Math.min(section.days,section.days-Math.floor((middle-section.top-MONTH_HEAD)/DAY_SPACING)));routeAnchor=dateKey(new Date(y,section.m,day,12));scene.dataset.season=seasonOf(new Date(y,section.m,1));const todayY=datePositions.get(now)?.y;jump.classList.toggle('highlight',todayY===undefined||Math.abs(todayY-middle)>scroll.clientHeight*.4)})},{passive:true});
 const chosen=routeAnchor&&datePositions.has(routeAnchor)?routeAnchor:y===currentY?now:dateKey(new Date(y,11,31,12));updateMonth(dateOf(chosen).getMonth());routeCurrentView={datePositions,scroll,goTo,monthButton};
 requestAnimationFrame(()=>{if(!scroll.isConnected)return;goTo(chosen,false);
   if(y!==currentY||!dogNode)return;
   const previous=readLocal('dog-days:last-route-day',null);writeLocal('dog-days:last-route-day',now);
   if(previous&&previous<now&&datePositions.has(previous)&&chosen===now&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){const a=datePositions.get(previous),b=datePositions.get(now),delta=a.y-b.y;if(delta>0&&delta<DAY_SPACING*3.2){dogNode.src=PATH_DOG;dogNode.classList.remove('dd-mascot--idle');const dx=(a.x-b.x)*scroll.clientWidth/100;dogNode.animate?.([{transform:'translate('+dx+'px,'+delta+'px) rotate(-7deg)'},{transform:'translate(0,0) rotate(0)'}],{duration:900,easing:'cubic-bezier(.25,.65,.3,1)'});setTimeout(()=>{dogNode.src=PATH_DOG;dogNode.classList.add('dd-mascot--idle')},900)}}
   if(justSaved===now){dogNode.classList.add('dd-mascot--jump');setTimeout(()=>{dogNode.classList.remove('dd-mascot--jump');dogNode.src=PATH_DOG;dogNode.classList.add('dd-mascot--idle')},1000)}
 });
}
