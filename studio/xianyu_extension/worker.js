'use strict';
const origin='https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app';
chrome.action.onClicked.addListener(()=>chrome.tabs.create({url:origin+'/?view=shops'}));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let busy=false;
async function search(q){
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
      await chrome.tabs.update(tab.id,{active:true});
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
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.id!==chrome.runtime.id||!sender.tab||sender.origin!==origin||!sender.url?.startsWith(origin+'/')||
    !new URL(sender.url).pathname.endsWith('/component/studio.cloud.archive_market/index.html')||
    msg.action!=='search'||typeof msg.q!=='string'||!/^[^\x00-\x1f]{1,80}$/.test(msg.q))return;
  if(busy){reply({state:'busy'});return;}
  busy=true;
  search(msg.q).catch(()=>({state:'closed'})).then(reply).finally(()=>{busy=false;});
  return true;
});
