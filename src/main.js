import * as echarts from 'echarts';
import {bitable, dashboard, DashboardState, SourceType, Rollup, DATA_SOURCE_SORT_TYPE, ORDER} from '@lark-base-open/js-sdk';
import {normalize, buildSeries, shiftDate} from './model.js';
import './style.css';

const $=id=>document.getElementById(id);
const chart=echarts.init($('chart'));
let rows=[], selection=null, activeConfig=null, refreshing=false;
let lastData=null;
const DAY=86400000;
const demo=new URLSearchParams(location.search).has('demo');
const ts=d=>Date.parse(d+'T00:00:00Z');
const key=n=>new Date(n).toISOString().slice(0,10);
const dateFormatter=v=>key(v).slice(5);
function status(text){$('status').textContent=text}
function error(message){$('error').hidden=!message;$('error').textContent=message||''}
function bounds(){return rows.length?[rows[0][0],rows.at(-1)[0]]:null}
function setControls(){
  const b=bounds();if(!b)return;
  const [a,z]=b;
  for(const id of ['from','to']){$(id).min=a;$(id).max=z}
  $('from').value=selection?.[0]||a;$('to').value=selection?.[1]||z;
}
function applyRange(start,end){
  const b=bounds();if(!b)return;
  start=start<b[0]?b[0]:start>b[1]?b[1]:start;end=end>b[1]?b[1]:end<b[0]?b[0]:end;
  if(start>end)[start,end]=[end,start];
  selection=[start,end];setControls();
  chart.dispatchAction({type:'dataZoom',dataZoomIndex:0,startValue:ts(start),endValue:ts(end)});
}
function render(data, divisor=1){
  lastData=data;
  rows=normalize(data,divisor);
  if(!rows.length){
    chart.clear();status('暂无可用数据');error('没有获取到有效日期与时长，请检查数据源及字段。');return;
  }
  error(''); const [min,max]=bounds(); const prev=selection;
  const domainMax=min===max?ts(max)+DAY:ts(max);
  selection=prev?[prev[0]<min?min:prev[0],prev[1]>max?max:prev[1]]:[min,max];
  if(selection[0]>selection[1]||selection[0]>max||selection[1]<min)selection=[min,max];
  const dataPoints=buildSeries(rows);
  chart.setOption({
    animation:false, backgroundColor:'transparent', useUTC:true,
    grid:{left:35,right:15,top:20,bottom:60,containLabel:true},
    tooltip:{trigger:'axis',backgroundColor:'#2b2949',borderColor:'#625a91',textStyle:{color:'#f4f2ff'},axisPointer:{type:'line',lineStyle:{color:'#8c83c2',type:'dashed'}},formatter:p=>{const a=p[0];return a?key(a.value[0])+'<br/>专注时长：'+Number(a.value[1]).toFixed(2)+' 小时':''}},
    xAxis:{type:'time',min:ts(min),max:domainMax,splitNumber:5,axisLine:{show:false},axisTick:{show:false},axisLabel:{color:'#a5a2ba',fontSize:10,hideOverlap:true,formatter:dateFormatter},splitLine:{show:false}},
    yAxis:{type:'value',min:0,axisLine:{show:false},axisTick:{show:false},axisLabel:{color:'#9896b1',fontSize:10},splitLine:{lineStyle:{color:'rgba(255,255,255,.10)',type:'dashed'}}},
    dataZoom:[{id:'range',type:'slider',xAxisIndex:0,filterMode:'none',bottom:8,height:26,startValue:ts(selection[0]),endValue:ts(selection[1]),showDetail:false,showDataShadow:true,borderColor:'#494667',backgroundColor:'#17172f',fillerColor:'rgba(164,155,245,.15)',dataBackground:{lineStyle:{color:'#79749f'},areaStyle:{color:'#79749f',opacity:.1}},selectedDataBackground:{lineStyle:{color:'#a49bf5'},areaStyle:{color:'#a49bf5',opacity:.15}},handleStyle:{color:'#b6abff',borderColor:'#b6abff'},moveHandleStyle:{color:'#a49bf5'},brushSelect:false},{type:'inside',xAxisIndex:0,filterMode:'none',zoomOnMouseWheel:'ctrl',moveOnMouseMove:true}],
    series:[{name:'专注时长',type:'line',data:dataPoints,smooth:true,smoothMonotone:'x',symbol:'circle',symbolSize:5,showSymbol:false,lineStyle:{color:'#AEA5FF',width:2.5},itemStyle:{color:'#AEA5FF'},areaStyle:{color:new echarts.graphic.LinearGradient(0,0,0,1,[{offset:0,color:'rgba(164,155,245,.30)'},{offset:1,color:'rgba(164,155,245,0)'}])},emphasis:{focus:'series'}}]
  },true);
  setControls();
  status(demo?'示例数据 · 小时':'单位：小时');
}
chart.on('datazoom',()=>{
  const dz=chart.getOption().dataZoom?.[0];const b=bounds();if(!dz||!b)return;
  const a=ts(b[0]),z=ts(b[1]);
  const s=Number.isFinite(dz.startValue)?dz.startValue:a+(z-a)*(dz.start??0)/100;
  const e=Number.isFinite(dz.endValue)?dz.endValue:a+(z-a)*(dz.end??100)/100;
  selection=[key(Math.max(a,Math.min(z,Math.round(s/DAY)*DAY))),key(Math.max(a,Math.min(z,Math.round(e/DAY)*DAY)))];setControls();
});
document.querySelectorAll('[data-days]').forEach(btn=>btn.addEventListener('click',()=>{
  const b=bounds();if(!b)return;
  const days=btn.dataset.days;applyRange(days==='all'?b[0]:shiftDate(b[1],1-Number(days)),b[1]);
  document.querySelectorAll('[data-days]').forEach(x=>x.classList.toggle('active',x===btn));
}));
for(const id of ['from','to'])$(id).addEventListener('change',()=>{if($('from').value&&$('to').value)applyRange($('from').value,$('to').value)});
new ResizeObserver(()=>chart.resize()).observe($('chart'));
function options(el,items,selected){
  el.replaceChildren(...items.map(({value,label})=>{const o=document.createElement('option');o.value=value;o.textContent=label;return o}));
  if(selected&&items.some(i=>i.value===selected))el.value=selected;
}
let categories=[];
async function selectFields(){
  categories=await dashboard.getCategories($('table').value);
  const fields=categories.map(c=>({value:c.fieldId,label:c.fieldName}));
  const old=activeConfig?.dataConditions?.[0];
  const date=old?.groups?.[0]?.fieldId??categories.find(c=>c.fieldName==='任务日期')?.fieldId??categories.find(c=>c.fieldName==='提交时间')?.fieldId;
  const duration=old?.series?.[0]?.fieldId??categories.find(c=>c.fieldName==='花费时间（小时）')?.fieldId??categories.find(c=>c.fieldName.includes('花费了多少时间'))?.fieldId;
  options($('date'),fields,date);options($('duration'),fields,duration);
}
function makeConfig(){
  const c=categories.find(c=>c.fieldId===$('duration').value);
  const divisor=c?.fieldName.includes('小时')?1:60;
  return {dataConditions:[{tableId:$('table').value,dataRange:{type:SourceType.ALL},groups:[{fieldId:$('date').value,sort:{sortType:DATA_SOURCE_SORT_TYPE.GROUP,order:ORDER.ASCENDING}}],series:[{fieldId:$('duration').value,rollup:Rollup.SUM}]}],customConfig:{divisor}};
}
async function loadConfigUI(){
  $('settings').hidden=false;
  const tables=await bitable.base.getTableMetaList();
  const initial=activeConfig?.dataConditions?.[0]?.tableId??tables.find(t=>t.name==='收集表')?.id;
  options($('table'),tables.map(t=>({value:t.id,label:t.name})),initial);
  await selectFields();
  $('table').onchange=async()=>{try{await selectFields();await preview()}catch(e){error(String(e))}};
  for(const id of ['date','duration'])$(id).onchange=()=>preview().catch(e=>error(String(e)));
  $('bind').onclick=async()=>{try{const cfg=makeConfig();await preview();if(!rows.length)throw new Error('没有可用数据，未保存。');await dashboard.saveConfig(cfg);activeConfig=cfg;status('已保存 · 小时')}catch(e){error(String(e))}};
  await preview();
}
async function preview(){const cfg=makeConfig();const data=await dashboard.getPreviewData(cfg.dataConditions);render(data,cfg.customConfig.divisor);await dashboard.setRendered()}
async function load(){
  if(demo){
    const sample=[[2.8,3.4,2.1,4.8,3.7,5.3,4.2,2.6,3.8,5.1,3.2,4.7,6.1,4.2,2.8,1.8,3.2,2.4,3.67,0.45,0.5,0.58,1.75,2.5,0.47]].flat().map((v,i)=>[{text:shiftDate('2026-11-01',i),value:null},{value:v}]);
    render(sample);return;
  }
  if(window.parent===window){status('等待飞书仪表盘连接');error('请在飞书添加自定义插件，或用 ?demo=1 查看明确标注的示例。');return;}
  try{
    activeConfig=dashboard.state===DashboardState.Create?null:await dashboard.getConfig();
    if(dashboard.state===DashboardState.Create||dashboard.state===DashboardState.Config){
      await loadConfigUI();
    }else{
      render(await dashboard.getData(),activeConfig?.customConfig?.divisor??1);
      await dashboard.setRendered();
    }
    dashboard.onDataChange(ev=>{render(ev.data,activeConfig?.customConfig?.divisor??1)});
    dashboard.onConfigChange(async ev=>{activeConfig=ev.data;try{if(dashboard.state===DashboardState.View||dashboard.state===DashboardState.FullScreen)render(await dashboard.getData(),activeConfig?.customConfig?.divisor??1)}catch(e){error(String(e))}});
  }catch(e){status('连接失败');error(String(e?.message??e));try{await dashboard.setRendered()}catch{}}
}
load();

