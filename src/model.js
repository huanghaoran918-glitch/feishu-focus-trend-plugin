const DAY=86400000;
export function dateKey(value) {
  if(value===null||value===undefined||value==='')return null;
  if(typeof value==='number'){
    // SDK date values use epoch milliseconds; Excel-style serial dates are also possible.
    if(value>=20000&&value<100000) return new Date(Date.UTC(1899,11,30)+value*DAY).toISOString().slice(0,10);
    const ts=value>1e12?value:value>1e9?value*1000:NaN;
    if(!Number.isFinite(ts))return null;
    return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(ts));
  }
  const m=String(value).trim().match(/^(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})(?:日|\b|$)/);
  if(!m)return null;
  const key=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
  const dt=new Date(key+'T00:00:00Z');
  return Number.isFinite(+dt)&&dt.toISOString().slice(0,10)===key?key:null;
}
const valueOf=(item)=>item&&typeof item==='object'?(item.value??item.text):item;
const cellDate=(item)=>dateKey(item?.text)??dateKey(valueOf(item));
function cellNumber(item){
  const x=valueOf(item);
  if(x===null||x===undefined||x==='')return null;
  const n=typeof x==='number'?x:Number(String(x).replaceAll(',','').trim());
  return Number.isFinite(n)&&n>=0?n:null;
}
export function normalize(data, divisor=1){
  if(!Array.isArray(data))return [];
  const rows=data.filter(Array.isArray);
  const transpose=rows.length===2?Array.from({length:Math.min(rows[0].length,rows[1].length)},(_,i)=>[rows[0][i],rows[1][i]]):[];
  function parse(list) {
    return list.flatMap(r=>{const d=cellDate(r[0]),v=cellNumber(r[1]);return d!==null&&v!==null?[[d,v/divisor]]:[]});
  }
  const a=parse(rows),b=parse(transpose), pairs=b.length>a.length?b:a;
  const map=new Map();
  for(const [d,v] of pairs)map.set(d,(map.get(d)||0)+v);
  return [...map].sort((a,b)=>a[0].localeCompare(b[0])).map(([d,v])=>[d,Math.round(v*10000)/10000]);
}
export function shiftDate(key,days){return new Date(Date.parse(key+'T00:00:00Z')+days*DAY).toISOString().slice(0,10)}
export function buildSeries(rows){
  if(!rows.length)return [];
  // Keep actual elapsed dates on the axis; unrecorded dates are unknown, not fabricated zeroes.
  return rows.map(([d,v])=>[Date.parse(d+'T00:00:00Z'),v]);
}

