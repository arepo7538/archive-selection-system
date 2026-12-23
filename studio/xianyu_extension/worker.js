'use strict';
importScripts('match.js','radar.js');
const origin='https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app';
chrome.action.onClicked.addListener(()=>chrome.tabs.create({url:origin+'/?view=watch'}));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let busy=false;
async function search(q,automatic=false){
  // A fresh tab per search. Never query the user's other tabs, cookies or history.
  const tab=await chrome.tabs.create({url:'https://www.goofish.com/search?q='+encodeURIComponent(q),active:false});
  let state='loading',previous=0;
  for(let n=0;n<24;n++){
    await wait(850);
    let result;
    try{result=await chrome.tabs.sendMessage(tab.id,{action:'read',q},{frameId:0});}
    catch{
      try{await chrome.tabs.get(tab.id);}catch{return {state:'closed'};}
      continue;
    }
    if(!result)continue;
    state=result.state;
    if(state==='changed')return {state};
    if(['login','denied'].includes(state)){
      if(!automatic)await chrome.tabs.update(tab.id,{active:true});
      return {state};
    }
    if(state==='ok'||state==='empty'){
      const count=result.cards?.length||0;
      if(state==='ok'&&count!==previous&&n<22){previous=count;continue;}
      // Leave a search the user has opened themselves alone.
      const current=await chrome.tabs.get(tab.id);
      if(!current.active&&current.id===tab.id)await chrome.tabs.remove(tab.id);
      return {...result,time:Date.now()};
    }
  }
  return {state:state==='layout'?'layout':'timeout'};
}
const alarm='archive-scan',key='archiveRadarV1';
const feedURL='https://raw.githubusercontent.com/arepo7538/archive-selection-system/market-data/watch.json';
const load=async()=> (await chrome.storage.local.get(key))[key]||Radar.initial();
const save=s=>chrome.storage.local.set({[key]:s});
async function downloadIndex(){
  try{
    const r=await fetch(feedURL,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-cache',
      signal:AbortSignal.timeout(8000)});
    if(r.ok){
      const data=await r.json();
      if(data.version===1&&Array.isArray(data.cards)&&data.cards.length)return data;
    }
  }catch{}
  try{
    const response=await fetch('https://api.github.com/repos/arepo7538/archive-selection-system/contents/watch.json?ref=market-data',
      {headers:{Accept:'application/vnd.github.raw+json'},credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6500)});
    if(response.ok){
      const data=await response.json();
      if(data.version===1&&Array.isArray(data.cards)&&data.cards.length)return data;
    }
  }catch{}
  return null;
}
async function publicIndex(){
  // Only the public index is cached, separately from private listing history.
  const data=await downloadIndex();
  if(data){
    try{await chrome.storage.session.set({publicWatch:{at:Date.now(),data}});}catch{}
    return data;
  }
  try{
    const {publicWatch:cache}=await chrome.storage.session.get('publicWatch');
    const age=Date.now()-cache?.at;
    // A short interruption must not drop events. Radar still checks the original
    // observation and FX dates on every comparison, including cached ones.
    if(age>=0&&age<30*60000)return {...cache.data,cachedAt:cache.at};
  }catch{}
  return null;
}
async function schedule(s){
  const current=await chrome.alarms.get(alarm);
  if(!s.enabled||!s.tasks.length){
    if(current)await chrome.alarms.clear(alarm);
  }else if(!current||current.periodInMinutes!==s.minutes){
    await chrome.alarms.create(alarm,{delayInMinutes:s.minutes,periodInMinutes:s.minutes});
  }
}
async function icon(){
  const canvas=new OffscreenCanvas(96,96),g=canvas.getContext('2d');
  g.fillStyle='#12392c';g.fillRect(0,0,96,96);
  g.font='bold 72px Arial';g.fillStyle='#fff';g.fillText('A',13,74);
  g.fillStyle='#c9f692';g.fillRect(66,63,11,11);
  const bytes=await (await canvas.convertToBlob()).arrayBuffer();
  return 'data:image/png;base64,'+btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
async function notify(s,id,title,message){
  try{
    if(await chrome.notifications.getPermissionLevel()!=='granted')throw Error('disabled');
    await chrome.notifications.create('archive-'+id,{type:'basic',title,message,iconUrl:await icon()});
    s.lastDelivery={at:Date.now(),ok:true};
    return true;
  }catch{
    s.lastDelivery={at:Date.now(),ok:false};
    return false;
  }
}
chrome.notifications.onClicked.addListener(id=>{
  if(!id.startsWith('archive-'))return;
  const item=id.slice(8);
  chrome.tabs.create({url:/^\d{5,22}$/.test(item)?'https://www.goofish.com/item?id='+item:origin+'/?view=watch'});
  chrome.notifications.clear(id);
});
async function push(s,alerts,now){
  if(!alerts.length)return;
  const best=alerts[0],r=best.check.ref;
  const headline=alerts.length>1?alerts.length+' 件达到价差门槛':(best.kind==='drop'?'闲鱼降价':'闲鱼新发现')+' · 优先核实';
  const message=best.title.slice(0,40)+'\n¥'+best.price+'　Grailed ≈ ¥'+r.ask+'　同类估价 ≈ ¥'+r.estimate+' · 核验版本和成色';
  const ok=await notify(s,alerts.length>1?'digest':best.id,headline,message);
  if(ok)for(const item of alerts)item.notified={time:now,price:item.price};
  for(const e of s.events)if(alerts.some(i=>i.id===e.id&&i.changed===e.time))e.delivery=ok?'sent':'failed';
  await chrome.action.setBadgeText({text:String(alerts.length)});
}
async function scan(s,query,automatic){
  const t=query?s.tasks.find(i=>i.q===query):Radar.next(s);
  if(!t||automatic&&!s.enabled)return;
  if(s.blocked&&s.enabled===false)throw Error('闲鱼访问已暂停，请确认正常后点击恢复监控');
  const [result,feed]=await Promise.all([search(t.q,true).catch(()=>({state:'closed'})),publicIndex()]);
  const now=Date.now();
  s.tried=now;s.lastQuery=t.q;
  if(!['ok','empty'].includes(result.state)){
    s.enabled=false;s.blocked=true;s.status=result.state;
    await save(s);await schedule(s);
    if(s.notify)await notify(s,'paused','闲鱼监控已暂停',
      ['login','denied'].includes(s.status)?'请在本机 Chrome 检查登录或验证状态，完成后再恢复。':'未能可靠读取结果，已保留旧记录，请在看板检查。');
    return;
  }
  const alerts=Radar.update(s,t,result.cards||[],feed,now);
  // Persist detected changes before attempting a separate OS notification.
  await save(s);
  await push(s,alerts,now);
}
async function command(msg){
  const s=await load();
  switch(msg.action){
    case 'read':return {data:s,busy,next:(await chrome.alarms.get(alarm))?.scheduledTime};
    case 'save':{
      Radar.setup(s,msg);
      for(const i of Object.values(s.items)){
        const check=i.check;
        if(check?.delta==null||!['价差达标，优先验货','超出预算','价差未达提醒线'].includes(check.why))continue;
        check.why=s.budget&&i.price>s.budget?'超出预算':check.delta<s.discount?'价差未达提醒线':'价差达标，优先验货';
        check.worthy=check.why==='价差达标，优先验货';
      }
      break;
    }
    case 'add':Radar.add(s,msg.q);break;
    case 'remove':
      s.tasks=s.tasks.filter(t=>t.q!==msg.q);
      if(!s.tasks.length)s.enabled=false;
      break;
    case 'pause':s.enabled=false;break;
    case 'start':
      if(!s.tasks.length)throw Error('请先添加监控词');
      s.blocked=false;s.enabled=true;
      await save(s);await schedule(s);await scan(s,null,false);break;
    case 'manual':await scan(s,msg.q,false);break;
    case 'automatic':await scan(s,null,true);break;
    case 'test':await notify(s,'test','ARCHIVE · 通知测试','这是一条测试消息。符合条件的闲鱼上新和降价会在这里提醒。');break;
    case 'import':
      s.imported=Radar.ingest(s,msg.rows,await publicIndex(),Date.now());break;
    case 'seen':await chrome.action.setBadgeText({text:''});return {};
    default:throw Error('操作不可用');
  }
  await save(s);await schedule(s);
  return {data:s,next:(await chrome.alarms.get(alarm))?.scheduledTime};
}
async function dispatch(msg){
  if(msg.action==='options'){await chrome.runtime.openOptionsPage();return {};}
  if(msg.action==='read'||msg.action==='seen')return command(msg);
  if(busy)return {state:'busy',error:'正在查询，请稍后再试'};
  busy=true;
  try{
    if(msg.action==='search'){
      if(typeof msg.q!=='string'||!/^[^\x00-\x1f]{1,80}$/.test(msg.q))return {state:'closed'};
      return await search(msg.q).catch(()=>({state:'closed'}));
    }
    return await command(msg);
  }finally{busy=false;}
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(!msg||sender.id!==chrome.runtime.id)return;
  const local=sender.url===chrome.runtime.getURL('monitor.html');
  const online=sender.tab&&sender.origin===origin&&sender.url?.startsWith(origin+'/')&&
    new URL(sender.url).pathname.endsWith('/component/studio.cloud.archive_market/index.html');
  if(!online&&!local||msg.action==='automatic'||msg.action==='import'&&!local)return;
  dispatch(msg).then(reply).catch(error=>reply({error:error.message||'本机监控操作失败'}));
  return true;
});
chrome.alarms.onAlarm.addListener(event=>{
  if(event.name===alarm)dispatch({action:'automatic'}).catch(()=>chrome.action.setBadgeText({text:'!'}));
});
const restore=()=>load().then(schedule);
chrome.runtime.onInstalled.addListener(restore);
chrome.runtime.onStartup.addListener(restore);
