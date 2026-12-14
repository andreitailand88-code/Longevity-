import {shift,dateKey} from './model.mjs';

// Upper bounds flag values for review. They are not reference ranges or diagnoses.
export const fields = {
  weight: {
    weightKg:['Вес (kg)','кг',500], bmi:['ИМТ','',100],
    bodyFatPercent:['% ЖИРОВОЙ МАССЫ','%',100], heartRateBpm:['ЧАСТОТА ПУЛЬСА (bpm)','уд/мин',300],
    muscleMassKg:['МАССА МЫШЦ (kg)','кг',300], musclePercent:['% МЫШЕЧНОЙ МАССЫ','%',100],
    basalMetabolicRate:['ПБМ','',null], bodyWater:['ВОДА','',null], fatMassKg:['МАССА ЖИРА (kg)','кг',300],
    leanMassKg:['СУХАЯ МЫШЕЧНАЯ МАССА (kg)','кг',300], boneMassKg:['КОСТНАЯ МАССА (kg)','кг',40],
    boneMassPercent:['% КОСТНОЙ МАССЫ','%',100], visceralFatIndex:['ВИСЦЕРАЛЬНЫЙ ЖИР','',null],
    proteinPercent:['% БЕЛОК','%',100], skeletalMuscleKg:['СКЕЛЕТНАЯ МЫШЕЧНАЯ МАССА (kg)','кг',300],
    subcutaneousFatPercent:['% ПОДКОЖНЫЙ ЖИР','%',100], bodyAge:['ВОЗРАСТ ТЕЛА','',130],
    bodyType:['ТИП ТЕЛОСЛОЖЕНИЯ','',null], headCircumferenceCm:['РАЗМЕР ГОЛОВЫ (cm)','см',100],
  },
  circumference: {
    bicepsCm:['Бицепс (cm)','см',200], chestCm:['Грудная клетка (cm)','см',300],
    waistCm:['Талия (cm)','см',300], pelvisCm:['Тазовая часть (cm)','см',300],
    hipsCm:['Бедра (cm)','см',300], waistPelvisRatio:['Соотношение талии и тазовой части','',3],
  },
};

export const historyMetrics = {
  bodyFatPercent:['Доля жира','%'],fatMassKg:['Масса жира','кг'],muscleMassKg:['Масса мышц','кг'],
  skeletalMuscleKg:['Скелетная мышечная масса','кг'],visceralFatIndex:['Висцеральный жир · индекс EufyLife',''],
};
export const emptyHistory = () => ({revision:null,records:[],last:null});
const normalize = text => text.normalize('NFKC').toLowerCase().replace(/\s+/gu,'').replaceAll('ё','е');
const decimal = /^[+-]?\d+(?:[.,]\d+)?$/u;
const dateTime = /^(\d{4}-\d{2}-\d{2}) (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/u;
const validTime = value => typeof value==='string' && dateTime.test(value) && shift(value.slice(0,10),0)===value.slice(0,10);
const idFor = (type,time) => 'eufylife:local:'+type+':'+time;
const toHex = buffer => Array.from(new Uint8Array(buffer),byte=>byte.toString(16).padStart(2,'0')).join('');
async function recordFor(type,measuredAt,values) {
  // Rebuild values in schema order so files with reordered headers match.
  const ordered=Object.fromEntries(Object.keys(fields[type]).map(key=>[key,values[key]??null]));
  const id=idFor(type,measuredAt);
  const canonical=JSON.stringify([id,ordered]);
  const fingerprint=toHex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical)));
  return {id,source:'eufylife',type,measuredAt,values:ordered,fingerprint};
}

export function csvRows(text) {
  const rows=[];
  let cells=[], value='', state='start', invalid=false;
  const source=text.replace(/^\uFEFF/u,'').replace(/\r\n?/gu,'\n')+'\n';
  for (let index=0;index<source.length;index++) {
    const char=source[index];
    if (state==='quoted') {
      if (char==='"' && source[index+1]==='"') { value+='"'; index++; }
      else if (char==='"') state='closed';
      else value+=char;
      continue;
    }
    if (char===',' || char==='\n') {
      cells.push(value.trim());
      state='start';
      value='';
      if (char==='\n') {
        if (invalid || cells.length>1 || cells[0]) rows.push({cells,invalid});
        cells=[];
        invalid=false;
      }
    } else if (state==='start' && char==='"') state='quoted';
    else if (state==='closed') { if (char!==' ' && char!=='\t') invalid=true; }
    else {
      if(char==='"') invalid=true;
      value+=char;
      if (char!==' ' && char!=='\t') state='plain';
    }
  }
  if (state==='quoted') rows.push({cells,invalid:true});
  return rows;
}

export function parseEufy(text,today=dateKey()) {
  const [header,...rows]=csvRows(text);
  const labels=header?.cells.map(normalize)??[];
  const time=labels.findIndex(x=>x==='время'||x==='time');
  const profile=labels.indexOf('членысемьи');
  const matched=Object.entries(fields).filter(([,schema])=>Object.values(schema).some(([label])=>labels.includes(normalize(label))));
  if (header?.invalid || time<0 || profile<0 || matched.length!==1) throw new Error('Не распознан CSV EufyLife. Проверьте заголовки файла.');
  const [type,schema]=matched[0];
  if(type==='weight' && !labels.includes(normalize(schema.weightKg[0]))) throw new Error('В файле веса требуется заголовок «ВЕС (kg)».');
  if(new Set(labels.filter(Boolean)).size!==labels.filter(Boolean).length) throw new Error('В CSV повторяются заголовки.');
  const indices=Object.entries(schema).map(([key,[label,,limit]])=>[key,labels.indexOf(normalize(label)),limit]);
  const profiles=new Set();
  const items=[];
  let errors=0;
  for (const row of rows) {
    const {cells}=row;
    const name=cells[profile];
    if (name && !row.invalid && cells.length===labels.length) profiles.add(name);
    const measuredAt=cells[time];
    if (row.invalid || cells.length!==labels.length || !name || !validTime(measuredAt)) { errors++;continue; }
    const values={};
    const anomalies=[];
    if(measuredAt.slice(0,10)>today || measuredAt.slice(0,4)<'1900') anomalies.push('Дата измерения');
    let invalid=false;
    for (const [key,index,limit] of indices) {
      const raw=cells[index]??'';
      const numeric=Number(raw.replace(',','.'));
      let value=null;
      if (raw && key==='bodyType') value=raw;
      else if (raw && (!decimal.test(raw) || !Number.isFinite(numeric))) invalid=true;
      else if (raw && numeric!==0) {
        value=numeric;
        if (numeric<0 || (limit!==null && numeric>limit)) anomalies.push(schema[key][0]);
      }
      values[key]=value;
    }
    if (invalid || (type==='weight' && values.weightKg===null) || Object.values(values).every(value=>value===null)) {
      errors++;
      continue;
    }
    items.push({type,name,measuredAt,values,anomalies});
  }
  return {type,total:rows.length,errors,profiles,items};
}

export async function prepareImport(files,profile,existing) {
  const items=files.flatMap(file=>file.items).filter(item=>item.name===profile);
  const records=await Promise.all(items.map(async item=>({
    record:await recordFor(item.type,item.measuredAt,item.values),anomalies:item.anomalies,
  })));
  const stored=new Map(existing.map(record=>[record.id,record]));
  const groups=new Map();
  let duplicates=0;
  for (const choice of records) {
    const {record}=choice;
    if (!groups.has(record.id)) groups.set(record.id,{current:stored.get(record.id),choices:[]});
    const group=groups.get(record.id);
    if (group.current?.fingerprint===record.fingerprint || group.choices.some(x=>x.record.fingerprint===record.fingerprint)) duplicates++;
    else group.choices.push(choice);
  }
  const pending=[...groups.values()].filter(group=>group.choices.length);
  const dates=items.map(item=>item.measuredAt.slice(0,10)).sort();
  return {
    pending, duplicates, selected:items.length,
    conflicts:pending.filter(group=>group.current || group.choices.length>1).length,
    fresh:pending.filter(group=>!group.current && group.choices.length===1).length,
    first:dates[0],last:dates.at(-1),
    missing:items.reduce((sum,item)=>sum+Object.values(item.values).filter(value=>value===null).length,0),
  };
}

async function checkRecord(record) {
  const {type,measuredAt,values}=record??{};
  if (!Object.hasOwn(fields,type) || !validTime(measuredAt) || !values || typeof values!=='object') throw new Error('Недействительная история EufyLife.');
  for (const key of Object.keys(fields[type])) {
    const value=values[key];
    if (value!==null && (key==='bodyType' ? typeof value!=='string' : !Number.isFinite(value)||value===0)) throw new Error('Недействительный показатель EufyLife.');
  }
  if ((type==='weight' && values.weightKg===null) || Object.keys(fields[type]).every(key=>values[key]===null)) throw new Error('В записи EufyLife нет измерения.');
  const result=await recordFor(type,measuredAt,values);
  if (result.id!==record.id || result.fingerprint!==record.fingerprint || record.source!=='eufylife') throw new Error('Нарушена целостность истории EufyLife.');
  return result;
}
export async function validateHistory(history) {
  if (history===undefined) return emptyHistory();
  if (!Array.isArray(history?.records) || (history.last!==null && !Array.isArray(history.last?.before)) ||
      (history.revision!==null && typeof history.revision!=='string')) throw new Error('Неверный формат истории EufyLife.');
  const records=await Promise.all(history.records.map(checkRecord));
  if (new Set(records.map(x=>x.id)).size!==records.length) throw new Error('В истории EufyLife есть повторяющиеся записи.');
  let last=null;
  if (history.last) {
    if (typeof history.last.id!=='string' || !history.last.before.length) throw new Error('Неверный формат партии EufyLife.');
    const byId=new Set(records.map(x=>x.id));
    const ids=new Set();
    const before=await Promise.all(history.last.before.map(async change=>{
      if (!change || !byId.has(change.id) || ids.has(change.id)) throw new Error('Неверный формат изменений EufyLife.');
      ids.add(change.id);
      const previous=change.previous===null?null:await checkRecord(change.previous);
      if (previous && previous.id!==change.id) throw new Error('Неверный формат отката EufyLife.');
      return {id:change.id,previous};
    }));
    last={id:history.last.id,before};
  }
  return {revision:history.revision,records,last};
}

export function dailyHistory(entries,records) {
  const byDay=new Map();
  const mappings={weightKg:'weight',waistCm:'waist',...Object.fromEntries(Object.keys(historyMetrics).map(key=>[key,key]))};
  for (const record of [...records].sort((a,b)=>a.measuredAt.localeCompare(b.measuredAt))) {
    const date=record.measuredAt.slice(0,10);
    const day=byDay.get(date)??{date};
    for (const [source,target] of Object.entries(mappings)) {
      if (record.values[source]!=null) day[target]=record.values[source];
    }
    byDay.set(date,day);
  }
  for (const entry of entries) byDay.set(entry.date,{...byDay.get(entry.date),...entry});
  return [...byDay.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
