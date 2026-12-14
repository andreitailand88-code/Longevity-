import {dateKey,shift} from './model.mjs';

function parseRows(text, separator) {
  const rows = [];
  let row = [], field = '', quoted = false;
  const source = text.replace(/^\uFEFF/,'')+'\n';
  for (let i=0;i<source.length;i++) {
    const char=source[i];
    if (quoted) {
      if (char === '"' && source[i+1] === '"') { field+='"'; i++; }
      else if (char === '"') quoted=false;
      else field+=char;
    } else if (char === '"' && !field.trim()) {
      field='';
      quoted=true;
    } else if (char === separator || char === '\n') {
      row.push(field.trim());
      field='';
      if (char === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row=[];
      }
    } else if (char !== '\r') field+=char;
  }
  if (quoted) throw new Error('В CSV не закрыта кавычка.');
  return rows;
}
export function parseEufy(text,today=dateKey()) {
  const separator=text.split(/\r?\n/,1)[0].includes(';')?';':',';
  const [header=[],...rows]=parseRows(text,separator);
  const normalized=header.map(value=>value.normalize('NFKC').toLowerCase().replace(/\s+/g,''));
  const [time,person,weight]=['время','членысемьи','вес(kg)'].map(label=>normalized.indexOf(label));
  if ([time,person,weight].includes(-1)) throw new Error('Выберите файл EufyLife с колонками «Время», «Члены семьи» и «Вес (kg)».');
  const profiles=new Map();
  let skipped=0;
  for (const row of rows) {
    const name=row[person];
    const stamp=row[time]?.match(/^(\d{4})[-/](\d{2})[-/](\d{2})(?:[ T]+([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?)?$/);
    const date=stamp ? stamp.slice(1,4).join('-') : '';
    const raw=row[weight]?.replace(',','.') ?? '';
    const kilograms=Number(raw);
    if (!name || row.length!==header.length || !date || shift(date,0)!==date || date>today ||
        !/^\d+(?:\.\d+)?$/.test(raw) || kilograms<1 || kilograms>500) {skipped++;continue;}
    const order=stamp.slice(4).map(x=>(x??'0').padStart(2,'0')).join('');
    if (!profiles.has(name)) profiles.set(name,new Map());
    const days=profiles.get(name);
    if (!days.has(date) || days.get(date).order<=order) days.set(date,{date,weight:Math.round(kilograms*10)/10,order});
  }
  if (!profiles.size) throw new Error('В файле нет подходящих взвешиваний.');
  return {skipped,profiles:[...profiles].map(([name,days])=>({name,entries:[...days.values()].map(({date,weight})=>({date,weight}))}))};
}
