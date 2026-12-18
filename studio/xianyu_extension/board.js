'use strict';
(()=>{
  if(!location.pathname.endsWith('/component/studio.cloud.archive_market/index.html'))return;
  document.documentElement.dataset.archiveXy='ready';
  const saved=new Map();
  const messages={
    login:'请在刚打开的闲鱼页完成登录或验证，回到这里重新点找同款。',
    denied:'闲鱼当前限制访问，已停止查价。请在正常浏览器中查看。',
    closed:'查询页已关闭。可重新查价。',
    changed:'搜索页已切换，已停止读取。',
    layout:'无法确认页面上的商品挂价。请打开闲鱼页核对。',
    timeout:'暂时读不到商品卡片。请在闲鱼页检查登录与网络。',
    busy:'另一件正在查价，请稍后重试。'
  };
  const amount=n=>'¥'+n.toLocaleString('zh-CN',{maximumFractionDigits:2});
  const node=(tag,t)=>{
    const el=document.createElement(tag);
    if(t)el.textContent=t;
    return el;
  };
  function render(box,result){
    const {title,source,yuan}=box.dataset;
    const area=box.querySelector('.xy-results');
    const btn=box.querySelector('[data-xy-fetch]');
    const q=XYMatch.query(title);
    area.replaceChildren();
    btn.textContent='重新查闲鱼';
    const link=node('a','查看闲鱼搜索 ↗');
    link.href='https://www.goofish.com/search?q='+encodeURIComponent(q);
    link.target='_blank';
    link.rel='noopener noreferrer';
    if(messages[result.state]){
      area.append(node('p',messages[result.state]),link);
      return;
    }
    const candidates=XYMatch.rank(title,result.cards||[]);
    const time=new Date(result.time).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
    area.append(node('small',time+' · '+source+' 约 '+amount(+yuan)+' · '+q));
    if(!candidates.length){
      area.append(node('p',result.state==='empty'?'闲鱼暂无搜索结果。':'已查看 '+result.cards.length+' 条挂价，未找到足够接近的候选。'));
    }
    for(const r of candidates){
      const a=node('a');
      a.href='https://www.goofish.com/item?id='+r.id;
      a.target='_blank';
      a.rel='noopener noreferrer';
      a.className='xy-candidate';
      if(r.image&&/^https:\/\/(?:[a-z0-9-]+\.)+alicdn\.com\//i.test(r.image)){
        const img=node('img'); img.alt=''; img.referrerPolicy='no-referrer';img.src=r.image;a.append(img);
      }
      const copy=node('div');
      const diff=Math.round(r.price)-Number(yuan);
      const gap=Math.round(100*Math.abs(diff)/Number(yuan));
      const label=diff===0?'约持平':(diff>0?'高 ':'低 ')+amount(Math.abs(diff))+' · '+(gap||'<1')+'%';
      copy.append(node('small',r.level+' · '+r.reasons.join(' / ')),
        node('b',r.title.slice(0,82)+' ↗'),node('strong',amount(r.price)+' · 较 '+source+' '+label));
      a.append(copy);area.append(a);
    }
    if(candidates.length)area.append(node('small','仅对比挂价，未含运税。请核实真伪、版本、尺码和成色。'));
    area.append(link);
  }
  const duration=10*60*1000;
  function cached(title){
    const result=saved.get(XYMatch.query(title));
    return result&&Date.now()-result.time<duration?result:null;
  }
  // Streamlit may replace a whole grid. Restore only quotes for the same search,
  // rechecking every match against the new listing and its current CNY price.
  let pending=false;
  function restore(){
    pending=false;
    for(const box of document.querySelectorAll('.xy-auto:not([data-yuan=""])')){
      const el=box.querySelector('.xy-results');
      const result=cached(box.dataset.title);
      if(el&&!el.childNodes.length&&result)render(box,result);
    }
  }
  new MutationObserver(()=>{
    if(!pending&&saved.size){pending=true;queueMicrotask(restore);}
  }).observe(document.body,{subtree:true,childList:true});
  const success=r=>['ok','empty'].includes(r.state);
  async function run(box,reuse){
    const {title}=box.dataset;
    const q=XYMatch.query(title);
    const btn=box.querySelector('[data-xy-fetch]');
    btn.disabled=true;
    btn.textContent='正在查看闲鱼…';
    box.querySelector('.xy-results').replaceChildren(node('small',q));
    let result=reuse&&cached(title);
    if(!result){
      try{result=await chrome.runtime.sendMessage({action:'search',q});}catch{}
      if(!result)result={state:'closed'};
      if(success(result)){
        saved.set(q,result);
        if(saved.size>30)saved.delete(saved.keys().next().value);
      }
    }
    btn.disabled=false;
    if(box.isConnected&&box.dataset.title===title)render(box,result);
    else btn.textContent='闲鱼找同款';
    restore();
    return success(result);
  }
  let working=false,cancel=false;
  document.addEventListener('click',async e=>{
    const btn=e.target.closest('button[data-xy-fetch],button[data-xy-batch]');
    if(!btn||!e.isTrusted)return;
    e.stopImmediatePropagation();
    const batch=btn.matches('[data-xy-batch]');
    if(working){
      if(batch&&btn.dataset.running){cancel=true;btn.textContent='本件查完后停止';}
      return;
    }
    working=true;
    cancel=false;
    try{
      if(!batch){await run(btn.closest('.xy-auto'),false);return;}
      const status=btn.nextElementSibling;
      const items=[...document.querySelectorAll('.grid article[data-id] .xy-auto:not([data-yuan=""])')];
      const batchItems=items.filter(box=>!cached(box.dataset.title)).slice(0,5);
      if(!batchItems.length){
        status.textContent=items.length?'当前显示的商品已查过，10 分钟内复用结果。可单独刷新。':'没有可换算的商品。';
        return;
      }
      btn.dataset.running='yes';
      btn.textContent='停止批量查询';
      let n=0;
      for(const box of batchItems){
        if(cancel||!btn.isConnected||!box.isConnected)break;
        status.textContent='正在查 '+(n+1)+' / '+batchItems.length+' · '+XYMatch.query(box.dataset.title);
        if(!await run(box,true)){
          status.textContent='已暂停，完成 '+n+' 件。请查看商品卡上的提示。';
          return;
        }
        n++;
        if(n<batchItems.length&&!cancel)await new Promise(resolve=>setTimeout(resolve,1800));
      }
      status.textContent='已查 '+n+' 件，结果见各件下方。'+(items.some(b=>!cached(b.dataset.title))?'再次点击可查下一组。':'');
    }finally{
      working=false;
      if(batch){delete btn.dataset.running;btn.textContent='批量查闲鱼 · 最多 5 件';}
    }
  },true);
})();
