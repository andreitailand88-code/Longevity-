import {fields,prepareImport} from './eufy.mjs';

export function measurementText(record) {
  return Object.entries(fields[record.type]).map(([key,[label,unit]])=>{
    const value=record.values[key];
    if(value===null) return null;
    const name=key==='bodyAge'?'Возраст тела · расчёт EufyLife':label;
    return name+' · '+value+((unit && !label.includes('(') && !label.includes('%'))?' '+unit:'');
  }).filter(Boolean).join(' · ');
}

export function addHistory(container,records) {
  const ordered=[...records].sort((a,b)=>b.measuredAt.localeCompare(a.measuredAt));
  let offset=0;
  const list=container.querySelector('[data-history-list]');
  const more=container.querySelector('[data-history-more]');
  const append=()=>{
    for(const record of ordered.slice(offset,offset+25)) {
      const details=document.createElement('details');
      const summary=document.createElement('summary');
      summary.textContent=record.measuredAt+' · '+(record.type==='weight'?'Вес '+record.values.weightKg+' кг':'Обхваты');
      const description=document.createElement('p');
      description.textContent=measurementText(record);
      details.append(summary,description);
      list.append(details);
    }
    offset+=25;
    more.hidden=offset>=ordered.length;
  };
  more.addEventListener('click',append);
  append();
}

export const importForm = `
  <p class="form-note">Выбранный профиль будет сопоставлен с личным дневником. Время из CSV сохраняется без пересчёта часового пояса.</p>
  <p id="eufy-files" class="form-note"></p>
  <label class="field">Член семьи <select id="eufy-profile" required><option value="">Выберите профиль</option></select></label>
  <div id="eufy-preview" aria-live="polite"></div>
  <p class="form-note">Перед записью приложение сохранит локальный снимок базы. JSON можно скачать отдельно. Очистка данных браузера может удалить историю. Файл JSON содержит конфиденциальные сведения.</p>
  <button type="button" class="secondary" data-action="backup">Скачать текущую копию JSON</button>
`;

export function wireImport(dialog,files,existing) {
  const selector=dialog.querySelector('#eufy-profile');
  const preview=dialog.querySelector('#eufy-preview');
  const submit=dialog.querySelector('[type=submit]');
  const profiles=[...new Set(files.flatMap(file=>[...file.profiles]))];
  profiles.forEach((profile,index)=>selector.add(new Option(profile,String(index))));
  const rows=files.reduce((sum,file)=>sum+file.total,0);
  const errors=files.reduce((sum,file)=>sum+file.errors,0);
  const empty=files.filter(file=>!file.total);
  dialog.querySelector('#eufy-files').textContent='Строк: '+rows+' · Профилей: '+profiles.length+' · Ошибочных строк: '+errors+
    (empty.length?' · '+empty.map(file=>(file.type==='weight'?'Вес':'Обхваты')+' — Файл не содержит измерений').join(' · '):'');
  submit.disabled=true;
  let plan;
  let generation=0;
  const refresh=async()=>{
    const token=++generation;
    submit.disabled=true;
    plan=null;
    preview.replaceChildren();
    if(selector.value==='') return;
    const result=await prepareImport(files,profiles[Number(selector.value)],existing);
    if (token!==generation || !preview.isConnected) return;
    plan=result;
    const stats=document.createElement('p');
    stats.className='form-note';
    stats.textContent='Записей профиля: '+plan.selected+' · Новых: '+plan.fresh+' · Дубликатов: '+plan.duplicates+
      ' · Конфликтов: '+plan.conflicts+' · Отсутствующих показателей: '+plan.missing+
      (plan.first?' · Даты: '+plan.first+' — '+plan.last:'');
    preview.append(stats);
    const samples=document.createElement('details');
    const title=document.createElement('summary');
    title.textContent='Первые 10 записей из файла';
    samples.append(title);
    for (const item of files.flatMap(file=>file.items).filter(item=>item.name===profiles[Number(selector.value)]).slice(0,10)) {
      const line=document.createElement('p');
      line.textContent=item.measuredAt+' · '+measurementText(item);
      samples.append(line);
    }
    if(plan.selected) preview.append(samples);
    for(const [index,group] of plan.pending.entries()) {
      if(!group.current && group.choices.length===1 && !group.choices[0].anomalies.length) continue;
      const field=document.createElement('label');
      field.className='field import-choice';
      const [first]=group.choices;
      field.textContent=first.record.measuredAt+' · '+(group.current||group.choices.length>1?'Конфликт':'Проверьте значение');
      if (group.current) {
        const current=document.createElement('span');
        current.className='form-note';
        current.textContent='В дневнике: '+measurementText(group.current);
        field.append(current);
      }
      const select=document.createElement('select');
      select.name='choice-'+index;
      select.required=true;
      select.add(new Option('Выберите решение',''));
      select.add(new Option(group.current?'Сохранить запись в дневнике':'Пропустить измерение','skip'));
      group.choices.forEach(({record,anomalies},choice)=>{
        const detail=document.createElement('span');
        detail.className='form-note';
        detail.textContent='Вариант '+(choice+1)+': '+measurementText(record)+(anomalies.length?' · Проверить: '+anomalies.join(', '):'');
        field.append(detail);
        select.add(new Option('Импортировать вариант '+(choice+1),String(choice)));
      });
      field.append(select);
      preview.append(field);
    }
    submit.disabled=!plan.pending.length;
  };
  selector.addEventListener('change',()=>{refresh().catch(()=>{
    const error=document.createElement('p');
    error.textContent='Не удалось подготовить предварительный просмотр.';
    preview.replaceChildren(error);
  });});
  return data=>{
    if (!plan) return [];
    return plan.pending.flatMap((group,index)=>{
      const value=data.get('choice-'+index);
      return value==='skip'?[]:[group.choices[Number(value??0)].record];
    });
  };
}
