import {parseEufy} from './eufy.mjs';
import * as database from './db.mjs';
import {metrics,activities,intensities,dateKey,shift,demoData,report,validateBackup,csv,dailySeries} from './model.mjs';
import {chart,hero,number,reading,dateLabel} from './view.mjs';
import {icon} from './icons.mjs';

const $ = selector => document.querySelector(selector);
const routes = {home:['Главная','home'],diary:['Дневник','diary'],workouts:['Тренировки','workout'],analytics:['Аналитика','chart'],goals:['Цели','target'],data:['Данные','data']};
const cards = [
  ['weight','Вес','scale',''],['waist','Талия','waist','mint'],['sleep','Сон','moon','blue'],['pulse','Пульс покоя','heart','rose'],
  ['hrv','HRV','pulse',''],['wellbeing','Самочувствие','smile','mint'],['right','Правое колено','knee','blue'],['left','Левое колено','knee','rose'],
];
let db, real, demo = demoData(), isDemo = true, period = 30, metric = 'weight', timer, installPrompt;
try { isDemo = localStorage.getItem('longevity-mode') !== 'real'; } catch {}
const active = () => isDemo ? demo : real;
const route = () => Object.hasOwn(routes,location.hash.slice(1)) ? location.hash.slice(1) : 'home';
const btn = (text,action,style='secondary',glyph='') => '<button class="'+style+'" data-action="'+action+'">'+(glyph ? icon(glyph):'')+text+'</button>';
const heading = (title,description) => '<div class="page-heading"><h1>'+title+'</h1><p class="subtle">'+description+'</p></div>';
const latest = key => active().entries.filter(x=>x.date<=dateKey()).findLast(x=>x[key]!=null);
function notify(message) {
  $('#toast').textContent=message;
  clearTimeout(timer);
  timer=setTimeout(()=>{$('#toast').textContent='';},4200);
}
function metricCard([key,label,glyph,color]) {
  const record = latest(key);
  let note = record ? dateLabel(record.date) : 'Нет измерений';
  if (record && key === 'weight') {
    const avg = dailySeries(active().entries,'weight',record.date,1)[0].average;
    note = 'Среднее за 7 дней · '+reading(avg,'кг');
  }
  if (record && key === 'sleep' && record.sleepQuality != null) note = 'Оценка сна · '+reading(record.sleepQuality,'из 10');
  return '<article class="card metric"><div class="metric-head"><span class="metric-icon '+color+'">'+icon(glyph)+'</span>'+label+'</div><div class="metric-value">'+number(record?.[key])+' <small>'+metrics[key][1]+'</small></div><p class="metric-note">'+note+'</p></article>';
}
function weekly(expanded=false) {
  const {entries,workouts} = active();
  const stat = report(entries,workouts,dateKey());
  const rows = [
    ['Средний вес',reading(stat.averages.weight,'кг')],
    ['Изменение веса',stat.weightDelta==null?'—':(stat.weightDelta>0?'+':'')+reading(stat.weightDelta,'кг')],
    ['Средний сон',reading(stat.averages.sleep,'ч')],
    ['Тренировки',stat.sessions ? stat.sessions+' · '+stat.minutes+' мин' : '—'],
  ];
  if (expanded) {
    rows.push(['Дней с измерениями',stat.days+' из 7']);
    for (const [key,[label,unit]] of Object.entries(metrics)) {
      if (!['weight','sleep'].includes(key)) rows.push([label,reading(stat.averages[key],unit)]);
    }
  }
  return '<article class="panel weekly"><div class="panel-top"><div><h2>Отчёт за неделю</h2><p class="subtle">'+dateLabel(stat.start)+' – '+dateLabel(stat.end)+'</p></div><span class="metric-icon">'+icon('calendar')+'</span></div><dl class="'+(expanded?'report-grid':'')+'">'+rows.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>'+
    (expanded?'<p class="form-note">Средние рассчитаны по заполненным значениям. Изменение веса — разница средних за два последовательных семидневных периода. По этим данным нельзя установить причину изменения.</p>':'<a class="link" href="#analytics">Полный отчёт '+icon('arrow')+'</a>')+'</article>';
}
function home() {
  return hero+'<div class="section-head"><h2>Ключевые показатели</h2><small>Последние измерения</small></div><div class="metric-grid">'+cards.slice(0,4).map(metricCard).join('')+'</div>'+
    '<div class="lower"><section class="panel">'+chart(active().entries,'weight',period,active().goals.first)+'</section>'+weekly()+'</div>'+
    '<div class="section-head"><h2>Восстановление и самочувствие</h2></div><div class="metric-grid extra">'+cards.slice(4).map(metricCard).join('')+'</div>';
}
function journal(training) {
  const records = [...active()[training?'workouts':'entries']].sort((a,b)=>b.date.localeCompare(a.date));
  const action=training?'workout':'entry';
  return heading(training?'Тренировки':'Дневник измерений',training?'Вид активности, длительность и субъективная нагрузка.':'Одна запись на день. Заполняйте показатели, которые измерили.')+
    '<div class="stack"><div>'+btn(training?'Добавить тренировку':'Новая запись',action,'primary','plus')+'</div>'+
    (records.length ? records.map(record=>{
      const id=training?record.id:record.date;
      const details=training ? record.duration+' мин · '+record.intensity.toLowerCase()+' интенсивность · нагрузка '+record.rpe+' из 10' :
        Object.entries(metrics).filter(([key])=>record[key]!=null).map(([key,[label,unit]])=>label+' · '+reading(record[key],unit)).join('  •  ');
      return '<article class="card record"><div><h3>'+(training?record.type+' · ':'')+dateLabel(record.date,{day:'numeric',month:'long',year:'numeric'})+'</h3><p>'+details+'</p></div><div class="actions">'+
        btn('Изменить',action+':'+id)+btn('Удалить','delete:'+action+':'+id)+'</div></article>';
    }).join('') : '<div class="panel empty">Здесь появятся ваши записи.</div>')+'</div>';
}
function analytics() {
  return heading('Аналитика','Просматривайте измерения и сравнивайте недели.')+
    '<div class="stack"><section class="panel"><div class="chart-controls"><label class="field">Показатель<select id="chart-metric">'+Object.entries(metrics).map(([key,[label]])=>'<option value="'+key+'" '+(key===metric?'selected':'')+'>'+label+'</option>').join('')+'</select></label></div>'+
    chart(active().entries,metric,period,active().goals.first)+'</section>'+weekly(true)+'</div>';
}
function goalsPage() {
  const {first,low,high}=active().goals;
  return heading('Мои цели','Здоровое активное долголетие с сохранением мышечной массы.')+
    '<div class="goal-grid"><article class="panel"><h2>Первая цель</h2><div class="metric-value">'+(first===null?'—':'&lt; '+number(first)+' <small>кг</small>')+'</div><p class="subtle">Устойчиво держать вес ниже порога.</p></article>'+
    '<article class="panel"><h2>Долгосрочная цель</h2><div class="metric-value">'+(low===null?'—':number(low)+'–'+number(high)+' <small>кг</small>')+'</div><p class="subtle">Поддерживать вес в целевом диапазоне.</p></article>'+
    '<article class="panel"><h2>Текущий вес</h2><div class="metric-value">'+reading(latest('weight')?.weight,'кг')+'</div><p class="subtle">Последнее измерение.</p></article></div><div class="section-head">'+btn('Изменить цели','goals','primary')+'</div>';
}
function dataPage() {
  return heading('Данные и настройки','Личные записи хранятся в этом браузере на этом устройстве.')+
    '<div class="tools-grid"><article class="panel"><h2>Экспорт CSV</h2><p class="subtle">Выгрузите личные измерения и тренировки в таблицу.</p>'+btn('Скачать CSV','csv','secondary','download')+'</article>'+
    '<article class="panel"><h2>Резервная копия</h2><p class="subtle">Сохраните личные записи и цели в файл JSON.</p>'+btn('Скачать JSON','backup','secondary','download')+'</article>'+
    '<article class="panel"><h2>Импорт веса из EufyLife</h2><p class="subtle">Добавьте взвешивания из CSV в личный дневник. Вес, уже внесённый за день, сохранится.</p>'+btn('Выбрать CSV EufyLife','eufy')+'<input id="eufy-file" type="file" accept=".csv,text/csv" hidden></article>'+
    '<article class="panel"><h2>Восстановление</h2><p class="subtle">Замените текущие личные записи и цели данными из файла JSON.</p>'+btn('Выбрать файл','restore')+'<input id="restore-file" type="file" accept=".json,application/json" hidden></article>'+
    '<article class="panel"><h2>Режим просмотра</h2><p class="subtle">'+(isDemo?'Сейчас открыт демонстрационный дневник. Экспорт и восстановление используют личные записи.':'Сейчас открыт личный дневник. Демонстрационный пример хранится отдельно.')+'</p>'+btn(isDemo?'Открыть личный дневник':'Открыть демонстрацию','mode')+'</article>'+
    '<article class="panel"><h2>Установка приложения</h2><p class="subtle">На Android откройте меню Chrome и выберите «Установить приложение» или «Добавить на главный экран». В Windows 11 используйте пункт установки приложения в меню Chrome или Edge.</p><p id="offline-status" class="subtle"></p>'+
    (installPrompt?btn('Установить','install','primary'):'')+'</article></div>';
}
function render() {
  const page=route();
  $('#today').innerHTML=icon('calendar')+' '+dateLabel(dateKey(),{weekday:'long',day:'numeric',month:'long'}).replace(/^./u,s=>s.toUpperCase());
  $('#navigation').innerHTML='<p class="nav-label">НАВИГАЦИЯ</p>'+Object.entries(routes).map(([key,[label,glyph]])=>'<a href="#'+key+'" '+(page===key?'aria-current="page"':'')+'>'+icon(glyph)+label+'</a>').join('');
  $('#mode').className='mode'+(isDemo?'':' real');
  $('#mode').innerHTML=icon(isDemo?'sparkle':'shield')+(isDemo?'Демо-режим':'Личный режим');
  $('#mode').title=isDemo?'Перейти в личный дневник':'Показать демонстрацию';
  $('#mode').dataset.action='mode';
  $('#add').innerHTML=icon('plus')+' Новая запись';
  const pages={home,diary:()=>journal(false),workouts:()=>journal(true),analytics,goals:goalsPage,data:dataPage};
  $('#content').innerHTML=pages[page]();
  if ($('#offline-status')) updateOffline();
}
function setMode(value) {
  isDemo=value;
  try { localStorage.setItem('longevity-mode',value?'demo':'real'); } catch {}
  render();
  $('#mode').focus();
  notify(value?'Открыт демонстрационный дневник.':'Открыт личный дневник.');
}
function field(label,key,value,{type='number',min,max,step='1',required=false}={}) {
  return '<label class="field">'+label+'<input name="'+key+'" type="'+type+'" value="'+(value??'')+'" '+
    (min!=null?'min="'+min+'" ':'')+(max!=null?'max="'+max+'" ':'')+(type==='number'?'step="'+step+'" inputmode="'+(step==='any'||step.includes('.')?'decimal':'numeric')+'" ':'')+(required?'required':'')+'></label>';
}
function selectField(label,key,value,choices) {
  return '<label class="field">'+label+'<select name="'+key+'">'+choices.map(choice=>'<option '+(value===choice?'selected':'')+'>'+choice+'</option>').join('')+'</select></label>';
}
function modal(title,body,apply,label='Сохранить',danger=false) {
  const dialog=$('#dialog');
  dialog.innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+title+'</h2><button class="icon-button" data-action="close" aria-label="Закрыть">'+icon('close')+'</button></div>'+
    '<form>'+body+'<p class="form-error" role="alert"></p><div class="dialog-actions">'+btn('Отмена','close')+
    '<button type="submit" class="'+(danger?'danger':'primary')+'">'+label+'</button></div></form>';
  dialog.querySelectorAll('[data-action="close"]').forEach(button=>{button.type='button';});
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('form').onsubmit=async event=>{
    event.preventDefault();
    const form=event.currentTarget, submit=form.querySelector('[type=submit]');
    submit.disabled=true;
    try {
      const message=await apply(new FormData(form));
      dialog.close();
      render();
      notify(message);
    } catch(error) {
      form.querySelector('.form-error').textContent=error.name==='ConstraintError'?'На выбранную дату уже есть запись.':error.message;
    } finally { submit.disabled=false; }
  };
}
function demoNotice() {
  return isDemo?'<p class="form-note wide">Демонстрационная запись. Изменения действуют до перезагрузки страницы.</p>':'';
}
async function updateReal() { real=await database.load(db); }
function numeric(data,key) { return data.get(key)==='' ? undefined : Number(data.get(key)); }
function entryDialog(oldDate) {
  const date=oldDate??dateKey();
  const record=active().entries.find(x=>x.date===date)??{};
  modal(Object.keys(record).length?'Измерения за день':'Новая запись', '<div class="form-grid">'+
    field('Дата','date',date,{type:'date',max:dateKey(),required:true})+demoNotice()+
    '<p class="form-note wide">Оставьте неизвестные значения пустыми. Для коленей 0 — нет боли, 10 — максимальная боль.</p>'+
    Object.entries(metrics).map(([key,[label,unit,min,max,step]])=>field(label+' · '+unit,key,record[key],{min,max,step})).join('')+'</div>',async data=>{
      const entry={date:data.get('date')};
      for(const key of Object.keys(metrics)) {
        const value=numeric(data,key);
        if(value!==undefined) entry[key]=value;
      }
      if (Object.keys(entry).length===1) throw new Error('Введите хотя бы одно измерение.');
      const original=record.date;
      if (entry.date!==original && active().entries.some(x=>x.date===entry.date)) throw new Error('На эту дату уже есть запись. Откройте её в дневнике.');
      if(isDemo) demo.entries=demo.entries.filter(x=>x.date!==original).concat(entry).sort((a,b)=>a.date.localeCompare(b.date));
      else {await database.saveEntry(db,entry,original);await updateReal();}
      return 'Измерения сохранены.';
    });
}
function workoutDialog(id) {
  const record=active().workouts.find(x=>x.id===id)??{};
  modal(id?'Изменить тренировку':'Новая тренировка','<div class="form-grid">'+
    field('Дата','date',record.date??dateKey(),{type:'date',max:dateKey(),required:true})+
    selectField('Вид тренировки','type',record.type,activities)+demoNotice()+
    field('Продолжительность · мин','duration',record.duration,{min:1,max:1440,required:true})+
    selectField('Интенсивность','intensity',record.intensity,intensities)+
    field('Субъективная нагрузка · 0–10','rpe',record.rpe,{min:0,max:10,required:true})+
    '<p class="form-note wide">0 — без усилия, 10 — максимальное усилие.</p></div>',async data=>{
      const item={id:id??crypto.randomUUID(),date:data.get('date'),type:data.get('type'),duration:numeric(data,'duration'),intensity:data.get('intensity'),rpe:numeric(data,'rpe')};
      if(isDemo) demo.workouts=demo.workouts.filter(x=>x.id!==item.id).concat(item);
      else {await database.saveWorkout(db,item);await updateReal();}
      return 'Тренировка сохранена.';
    });
}
function goalsDialog() {
  const goals=active().goals;
  modal('Изменить цели','<div class="form-grid">'+demoNotice()+
    [['first','Первый порог · кг'],['low','Долгосрочная цель от · кг'],['high','Долгосрочная цель до · кг']].map(([key,label])=>field(label,key,goals[key],{min:1,max:500,step:'any',required:true})).join('')+'</div>',async data=>{
      const goals=Object.fromEntries(['first','low','high'].map(key=>[key,numeric(data,key)]));
      if(goals.low>goals.high||goals.high>=goals.first) throw new Error('Долгосрочный диапазон должен быть ниже первого порога.');
      if(isDemo) demo.goals=goals;
      else {await database.saveGoals(db,goals);await updateReal();}
      return 'Цели сохранены.';
    });
}
function deleteDialog(action,id) {
  const store=action==='entry'?'entries':'workouts';
  const key=action==='entry'?'date':'id';
  modal('Удалить запись?','<p>Запись будет удалена из текущего дневника.</p>',async ()=>{
    if(isDemo) demo[store]=demo[store].filter(x=>x[key]!==id);
    else { await database.remove(db,store,id); await updateReal(); }
    return 'Запись удалена.';
  },'Удалить',true);
}
function download(name,content,type) {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const anchor=document.createElement('a');
  anchor.href=url;
  anchor.download=name;
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function backupPayload() {
  return {format:'longevity-63',version:1,exportedOn:dateKey(),...real};
}
async function importFile(file) {
  try {
    if(file.size>10_000_000) throw new Error('Файл больше 10 МБ.');
    const raw=JSON.parse(await file.text());
    const data=validateBackup(raw);
    modal('Восстановить личный дневник?','<p>В файле '+data.entries.length+' записей измерений и '+data.workouts.length+' тренировок. Текущие личные записи и цели будут заменены.</p>',async ()=>{
      await database.restore(db,raw);
      await updateReal();
      setMode(false);
      return 'Личный дневник восстановлен.';
    },'Заменить данные',true);
  } catch(error) {
    notify(error instanceof SyntaxError?'Не удалось прочитать JSON.':error.message);
  }
}
async function importEufy(file) {
  try {
    if(file.size>10_000_000) throw new Error('Файл больше 10 МБ.');
    const {profiles,skipped}=parseEufy(await file.text());
    modal('Импорт веса из EufyLife',
      '<label class="field">Член семьи<select id="eufy-profile" name="profile" required></select></label><p id="eufy-count" class="form-note" aria-live="polite"></p>',
      async data=>{
        const selected=profiles[Number(data.get('profile'))];
        const count=await database.importWeights(db,selected.entries);
        await updateReal();
        if(isDemo) setMode(false);
        return 'Добавлено: '+count+'. Дней с уже записанным весом: '+(selected.entries.length-count)+'.';
      },'Импортировать');
    const select=$('#eufy-profile');
    if(profiles.length>1) select.add(new Option('Выберите свой профиль',''));
    profiles.forEach(({name},index)=>select.add(new Option(name,String(index))));
    const updateCount=()=>{
      const selected=select.value===''?null:profiles[Number(select.value)];
      $('#eufy-count').textContent=(selected?'Дней в файле для этого профиля: '+selected.entries.length+'. ':'')+
        'За день берётся последнее взвешивание. Вес в дневнике сохраняется.'+
        (skipped?' Не удалось прочитать строк: '+skipped+'.':'');
    };
    select.addEventListener('change',updateCount);
    updateCount();
  } catch(error) {notify(error.message);}
}
function updateOffline() {
  const element=$('#offline-status');
  if(element) element.textContent=navigator.serviceWorker?.controller?'Офлайн-режим готов.':'Офлайн-режим требует первого запуска по HTTPS.';
}
document.body.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button || !real) return;
  if(button.dataset.period) {
    period=Number(button.dataset.period);
    render();
    document.querySelector('[data-period="'+period+'"]')?.focus();
    return;
  }
  const [action,id,key]=(button.dataset.action??'').split(':');
  const actions={
    mode:()=>setMode(!isDemo),entry:()=>entryDialog(id),workout:()=>workoutDialog(id),goals:goalsDialog,
    delete:()=>deleteDialog(id,key),close:()=>$('#dialog').close(),
    csv:()=>download('дневник-'+dateKey()+'.csv',csv(real),'text/csv;charset=utf-8'),
    backup:()=>download('копия-'+dateKey()+'.json',JSON.stringify(backupPayload(),null,2),'application/json'),
    restore:()=>$('#restore-file').click(),
    eufy:()=>$('#eufy-file').click(),
    install:async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;render();}},
  };
  if (Object.hasOwn(actions,action)) actions[action]();
});
document.body.addEventListener('change',event=>{
  if(event.target.id==='chart-metric') {metric=event.target.value;render();$('#chart-metric').focus();}
  if(event.target.id==='eufy-file'&&event.target.files[0]) {void importEufy(event.target.files[0]);event.target.value='';}
  if(event.target.id==='restore-file'&&event.target.files[0]) {void importFile(event.target.files[0]);event.target.value='';}
});
window.addEventListener('hashchange',()=>{if(real&&location.hash!=='#main'){render();window.scrollTo(0,0);}});
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;if(real) render();});
window.addEventListener('appinstalled',()=>{installPrompt=null;if(real) render();notify('Приложение установлено.');});
document.querySelectorAll('[data-icon]').forEach(element=>{element.innerHTML=icon(element.dataset.icon);});
try {
  db=await database.openDatabase();
  await updateReal();
  render();
} catch(error) {
  const message=document.createElement('p');
  message.textContent='Не удалось открыть локальное хранилище. Проверьте настройки браузера и перезагрузите страницу.';
  $('#content').append(message);
  console.error(error);
}
if('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange',updateOffline);
  navigator.serviceWorker.register('./sw.js').catch(()=>updateOffline());
}
