import {historyMetrics} from './eufy.mjs';
import {dateKey,shift,dailySeries,metrics,mean} from './model.mjs';
import {icon} from './icons.mjs';

export const number = (value,digits=1) => value == null ? '—' : new Intl.NumberFormat('ru',{maximumFractionDigits:digits}).format(value);
export const dateLabel = (date,options={day:'numeric',month:'long'}) => new Intl.DateTimeFormat('ru',options).format(new Date(date+'T12:00:00'));
export const reading = (value,unit) => value == null ? '—' : number(value) + (unit?' '+unit:'');
const ordinal = date => Date.parse(date+'T00:00:00Z')/86_400_000;
function historySeries(entries,metric,start,end) {
  const values=new Map(entries.filter(entry=>entry[metric]!=null).map(entry=>[entry.date,entry[metric]]));
  const days=new Set(values.keys());
  for (const date of values.keys()) {
    // Keep gaps explicit without allocating an array for every quiet day.
    if (metric!=='weight') days.add(shift(date,1));
    else for(let offset=1;offset<=7;offset++) days.add(shift(date,offset));
  }
  return [...days].filter(date=>date>=start&&date<=end).sort().map(date=>({
    date,value:values.get(date)??null,
    average:metric==='weight'?mean(Array.from({length:7},(_,i)=>values.get(shift(date,-i)))):null,
  }));
}
export function chart(entries,metric,period,goal) {
  const dates=period==='all'?entries.filter(entry=>entry[metric]!=null).map(entry=>entry.date).sort():[];
  const end=period==='all'&&dates.at(-1)>dateKey()?dates.at(-1):dateKey();
  const start=period==='all'?(dates[0]??end):shift(end,1-period);
  const days=Math.max(2,ordinal(end)-ordinal(start)+1);
  const series=period==='all'?historySeries(entries,metric,start,end):dailySeries(entries,metric,end,days);
  const values = series.flatMap(x=>[x.value,x.average]).filter(Number.isFinite);
  const [label,unit] = (metrics[metric]??historyMetrics[metric]);
  const weight = metric === 'weight';
  const periods = [7,30,90,365,'all'].map(day=>'<button data-period="'+day+'" aria-pressed="'+(day===period)+'">'+(day==='all'?'Вся история':day+' дн.')+'</button>').join('');
  const header = '<div class="panel-top"><div><h2>'+ (weight?'Динамика веса':label) +'</h2><p class="subtle">'+(period==='all'?'Вся история':'Последние '+period+' дней')+'</p></div><div class="segment" aria-label="Период">'+periods+'</div></div>'+
    (weight?'<p class="form-note">За день используется ручное значение веса или последнее взвешивание EufyLife. Среднее берётся по заполненным дням за 7 календарных дней.</p>':'');
  if (!values.length) return header+'<div class="empty chart-empty">За этот период нет измерений.</div>';
  const hasGoal = weight && Number.isFinite(goal);
  if (hasGoal) values.push(goal);
  const [min,max] = values.reduce(([min,max],value)=>[Math.min(min,value),Math.max(max,value)],[Infinity,-Infinity]);
  const padding = Math.max((max-min)*.15,.3);
  const low = min-padding, high = max+padding;
  const x = i=>50+558*i/(days-1);
  const position=date=>x(ordinal(date)-ordinal(start));
  const y = v=>13+155*(high-v)/(high-low);
  const path = key => {
    let previous = false;
    return series.map(point=>{
      const value = point[key];
      if (value == null) { previous=false; return ''; }
      const cmd = (previous?'L':'M')+position(point.date).toFixed(2)+','+y(value).toFixed(2);
      previous=true;
      return cmd;
    }).join(' ');
  };
  const axes = Array.from({length:5},(_,i)=>{
    const v=high-(high-low)*i/4;
    return '<path d="M50 '+y(v)+'H608" stroke="#eeebf4"/><text x="42" y="'+(y(v)+4)+'" text-anchor="end">'+number(v)+'</text>';
  }).join('');
  const ticks = Array.from({length:5},(_,i)=>{
    const index=Math.round(i*(days-1)/4);
    return '<text x="'+x(index)+'" y="191" text-anchor="'+(['start','middle','middle','middle','end'][i])+'">'+dateLabel(shift(start,index),{day:'numeric',month:'short'})+'</text>';
  }).join('');
  const points = series.map(p=>p.value == null ? '' : '<circle cx="'+position(p.date)+'" cy="'+y(p.value)+'" r="'+(days>90?1.3:2.8)+'" fill="#774ce3"><title>'+dateLabel(p.date)+' · '+reading(p.value,unit)+(p.average==null?'':' · Среднее: '+reading(p.average,unit))+'</title></circle>').join('');
  const area = period!=='all' && series.every(p=>p.value!=null) ? '<defs><linearGradient id="area" x2="0%" y2="100%"><stop stop-color="#b499f4" stop-opacity=".35"/><stop offset="100%" stop-color="#b499f4" stop-opacity=".02"/></linearGradient></defs><path d="'+path('value')+' L608,168 H50 Z" fill="url(#area)"/>' : '';
  return header+'<svg class="plot" viewBox="0 0 620 203" role="img" aria-label="'+label+', '+unit+'">'+axes+area+
    (hasGoal?'<path d="M50 '+y(goal)+'H608" stroke="#369674" stroke-dasharray="5 4"/>':'')+
    (weight?'<path d="'+path('average')+'" fill="none" stroke="#9569d6" stroke-width="1.6" stroke-dasharray="5 4"/>':'')+
    '<path d="'+path('value')+'" fill="none" stroke="#774ce3" stroke-width="2.2" stroke-linejoin="round"/>'+points+ticks+'</svg>'+
    '<div class="legend"><span><i></i>'+ (weight?'Фактический вес':label)+'</span>'+(weight?'<span><i class="dashed"></i>Среднее за 7 дней</span>':'')+(hasGoal?'<span><i class="goal-line"></i>Цель &lt; '+number(goal)+' кг</span>':'')+'</div>';
}
export const hero = `<section class="hero">
<div class="hero-copy"><div class="eyebrow">${icon('sparkle')} Мой дневник здоровья</div><h1>Здоровье и активное<br>долголетие <span>63+</span></h1><p>Дисциплина сегодня. Свобода завтра.</p></div>
<div class="hero-art" aria-hidden="true"><svg viewBox="0 0 400 220" fill="none">
<defs><linearGradient id="disc" x1="128" y1="34" x2="301" y2="197" gradientUnits="userSpaceOnUse"><stop stop-color="#fbf8ff"/><stop offset="1" stop-color="#cbb4ff"/></linearGradient><linearGradient id="heartFill" x1="179" y1="63" x2="264" y2="162" gradientUnits="userSpaceOnUse"><stop stop-color="#af90f8"/><stop offset="1" stop-color="#7846de"/></linearGradient></defs>
<g stroke="#c0a5ff"><ellipse cx="221" cy="109" rx="169" ry="82" transform="rotate(-19 221 109)" opacity=".65"/><ellipse cx="221" cy="109" rx="147" ry="72" transform="rotate(20 221 109)" opacity=".5"/><circle cx="221" cy="109" r="100" opacity=".42"/></g>
<circle cx="221" cy="109" r="76" fill="#8f64ea" opacity=".13" transform="translate(0 7)"/><circle cx="221" cy="109" r="76" fill="url(#disc)" stroke="#fff" stroke-opacity=".8"/><circle cx="221" cy="109" r="64" stroke="#fff" stroke-opacity=".6"/>
<path d="M221 153s-48-28-48-55c0-25 33-34 48-12 15-22 48-13 48 12 0 27-48 55-48 55Z" fill="url(#heartFill)"/>
<path d="M180 110h21l8-14 12 26 10-16 7 4h24" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
<g fill="#a07bef"><circle cx="77" cy="125" r="4"/><circle cx="357" cy="63" r="4"/><circle cx="319" cy="178" r="3"/><path d="M116 48q0 10 10 10-10 0-10 10 0-10-10-10 10 0 10-10Zm225 73q0 8 8 8-8 0-8 8 0-8-8-8 8 0 8-8Z"/></g>
</svg></div></section>`;
