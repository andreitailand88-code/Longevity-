export const metrics = {
  weight:['Вес','кг',1,500,'0.1'],
  waist:['Талия','см',1,300,'0.1'],
  sleep:['Длительность сна','ч',0,24,'0.1'],
  sleepQuality:['Оценка сна','из 10',0,10,'1'],
  hrv:['Вариабельность ритма (HRV)','мс',0,1000,'1'],
  pulse:['Пульс покоя','уд/мин',1,300,'1'],
  wellbeing:['Самочувствие','из 10',0,10,'1'],
  right:['Правое колено','из 10',0,10,'1'],
  left:['Левое колено','из 10',0,10,'1'],
};
export const defaults = {first:null, low:null, high:null};
export const activities = ['Ходьба','Силовая тренировка','Велосипед','Плавание','Бег','Мобильность','Другое'];
export const intensities = ['Лёгкая','Умеренная','Высокая'];
export function dateKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth()+1, date.getDate()].map((v,i) => String(v).padStart(i ? 2 : 4,'0')).join('-');
}
export function shift(day, offset) {
  const date = new Date(day + 'T12:00:00');
  date.setDate(date.getDate() + offset);
  return dateKey(date);
}
export function mean(values) {
  const numbers = values.filter(Number.isFinite);
  return numbers.length ? numbers.reduce((a,b) => a+b,0) / numbers.length : null;
}
export function dailySeries(entries, metric, end, days) {
  const byDay = new Map(entries.map(entry => [entry.date,entry]));
  return Array.from({length:days}, (_,index) => {
    const date = shift(end,index-days+1);
    const value = byDay.get(date)?.[metric] ?? null;
    const average = metric === 'weight' ? mean(Array.from({length:7},(_,i) => byDay.get(shift(date,-i))?.weight)) : null;
    return {date,value,average};
  });
}
export function report(entries, workouts, end) {
  const start = shift(end,-6);
  const current = entries.filter(x => x.date >= start && x.date <= end);
  const previous = entries.filter(x => x.date >= shift(end,-13) && x.date < start);
  const training = workouts.filter(x => x.date >= start && x.date <= end);
  const averages = Object.fromEntries(Object.keys(metrics).map(key => [key,mean(current.map(x=>x[key]))]));
  const priorWeight = mean(previous.map(x=>x.weight));
  return {start,end,days:current.length,averages,weightDelta:priorWeight === null || averages.weight === null ? null : averages.weight-priorWeight,
    sessions:training.length,minutes:training.reduce((sum,x)=>sum+x.duration,0)};
}
const validDate = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && shift(value,0) === value;
const inRange = (value,min,max,integer=false) => Number.isFinite(value) && value >= min && value <= max && (!integer || Number.isInteger(value));
export function validateBackup(data) {
  if (data?.format !== 'longevity-63' || data.version !== 1 || !Array.isArray(data.entries) || !Array.isArray(data.workouts)) throw new Error('Этот файл не является резервной копией версии 1.');
  const {first,low,high} = data.goals ?? {};
  const unset = [first,low,high].every(x=>x===null);
  if (!unset && (![first,low,high].every(x=>inRange(x,1,500)) || low > high || high >= first)) throw new Error('Проверьте диапазоны целей.');
  const dates = new Set();
  const entries = data.entries.map(entry => {
    const date = entry?.date;
    if (!validDate(date) || dates.has(date)) throw new Error('Некорректная или повторяющаяся дата измерения.');
    dates.add(date);
    const result = {date};
    for (const [key,[label,,min,max,step]] of Object.entries(metrics)) {
      const value = entry[key];
      if (value == null) continue;
      if (!inRange(value,min,max,step==='1')) throw new Error('Некорректное измерение: ' + label);
      result[key] = value;
    }
    if (Object.keys(result).length < 2) throw new Error('В записи нет измерений.');
    return result;
  });
  const ids = new Set();
  const workouts = data.workouts.map(workout => {
    const {id,date,type,duration,intensity,rpe} = workout ?? {};
    if (typeof id !== 'string' || !/^[\w-]{1,100}$/.test(id) || ids.has(id) || !validDate(date) || !activities.includes(type)
      || !inRange(duration,1,1440,true) || !intensities.includes(intensity) || !inRange(rpe,0,10,true)) throw new Error('Некорректная запись тренировки.');
    ids.add(id);
    return {id,date,type,duration,intensity,rpe};
  });
  return {entries,workouts,goals:{first,low,high}};
}
export function csv(data) {
  const header = ['Тип записи','Дата',...Object.values(metrics).map(([label,unit])=>label+' ('+unit+')'),'Тренировка','Минуты','Интенсивность','Нагрузка (0–10)'];
  const rows = [...data.entries.map(x=>['Измерение',x.date,...Object.keys(metrics).map(key=>x[key]),'','','','']),
    ...data.workouts.map(x=>['Тренировка',x.date,...Object.keys(metrics).map(()=>''),x.type,x.duration,x.intensity,x.rpe])];
  return '\uFEFF'+[header,...rows].map(row=>row.map(x=>'"'+String(x ?? '').replaceAll('"','""')+'"').join(';')).join('\r\n');
}
export function demoData(end = dateKey()) {
  const weights = [103.2,103,103.4,102.8,103,102.2,102.6,102.4,102,102.4,102.1,101.7,101.3,101.5,101.2,101.5,100.9,101.1,100.6,100.9,100.8,100.5,100.8,100.4,100.2,100.5,100,100.3,100,99.8];
  const entries = Array.from({length:365},(_,i) => {
    const age = 364-i;
    return {date:shift(end,-age),weight:age<30 ? weights[29-age] : +(103.2+age*.022+Math.sin(i)*.3).toFixed(1),
      waist:age ? +(103+age*.022).toFixed(1) : 102, sleep:age ? +(6.5+(i%5)*.3).toFixed(1) : 7.4,
      sleepQuality:age ? 6+i%4 : 8, hrv:age ? 37+i%12 : 46, pulse:age ? 58+i%7 : 59,
      wellbeing:age ? 6+i%4 : 8,right:age ? 1+i%4 : 2,left:age ? i%3 : 1};
  });
  const workouts = [0,2,4,6,8,10,12].map((age,i)=>({id:'demo-'+i,date:shift(end,-age),type:activities[i%3],duration:[35,45,50,30][i%4],intensity:intensities[i%2],rpe:4+i%3}));
  return {entries,workouts,goals:{first:101,low:96,high:98}};
}
