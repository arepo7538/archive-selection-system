'use strict';
(()=>{
  const local=location.protocol==='chrome-extension:';
  if(!local&&!location.pathname.endsWith('/component/studio.cloud.archive_market/index.html'))return;
  document.documentElement.dataset.watchReady='1';
  const send=(action,args={})=>chrome.runtime.sendMessage({action,...args});
  const esc=t=>String(t??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;',"'":'&#39;','"':'&quot;'}[k]));
  const yuan=v=>Number.isFinite(v)?'¥'+v.toLocaleString('zh-CN',{maximumFractionDigits:2}):'—';
  const usd=v=>Number.isFinite(v)?'US$'+v.toLocaleString('en-US'):'—';
  const time=t=>t?new Date(t).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}):'未检查';
  const opts=(values,v,suffix)=>values.map(n=>`<option value="${n}" ${n===v?'selected':''}>${n}${suffix}</option>`).join('');
  const out='target="_blank" rel="noopener noreferrer"';
  const tips={idle:'首次检查只建立基准，新出现的挂牌和降价会在后续检查中标出。',ok:'最近检查完成',offline:'闲鱼已记录，海外行情暂不可用，恢复后将重新检查。',stale:'海外行情或汇率过期，暂停价格提醒。',
    login:'请在 Chrome 的闲鱼页面登录或完成验证，再点击恢复。',denied:'闲鱼限制访问，已暂停。请等待网站恢复。',
    layout:'无法识别页面价格，请检查闲鱼页面。',timeout:'页面加载超时，检查登录与网络后再恢复。',
    changed:'查询页已切换，未读取其他页面。',closed:'查询页已关闭或不可用。'};
  const css=`
   :host{display:block;font:14px/1.6 "Helvetica Neue","PingFang SC","Microsoft YaHei",sans-serif;color:#152c23;--green:#143a2d;--line:#dbe0d5;--sub:#637266;font-variant-numeric:tabular-nums}
   *{box-sizing:border-box}h2,h3,p{margin:0}button,input,select{color:inherit;font:inherit;padding:8px 12px;border:1px solid var(--line);border-radius:4px;background:transparent}button,a,summary,select{cursor:pointer}button:hover{background:#e6ecdf}
   button:disabled{cursor:wait;opacity:.6}a{color:var(--green);text-decoration:none}a:hover{text-decoration:underline}
   .row,.buttons,.tasks,.tabs,.options{display:flex;align-items:center;flex-wrap:wrap;gap:10px}.row{justify-content:space-between}
   .mast{margin:20px 0 16px}.kicker{font:600 11px/1.6 monospace;letter-spacing:.13em;color:#657464}h2{font-size:clamp(27px,3vw,40px);line-height:1.15;letter-spacing:-.045em;margin-top:6px}
   .primary,.on{background:var(--green);color:white;border-color:var(--green)}.primary:hover,.on:hover{background:#28503e}
   .banner{display:grid;grid-template-columns:1.6fr repeat(3,1fr);background:var(--green);padding:21px 0;color:#fff}
   .banner>div{border-right:1px solid #ffffff23;padding:0 clamp(14px,2.2vw,35px)}
   .banner b{display:block;font:500 clamp(34px,3.6vw,56px)/1.23 Arial;letter-spacing:-.045em}
   .banner>div:first-child b{font:600 clamp(21px,2.1vw,30px)/1.5 "PingFang SC",sans-serif}
   .banner small{color:#bbd5c5}.banner>div:last-child b,.banner>div:first-child b{color:#d0f59c}
   small,.hint,.clock,summary{color:var(--sub);font-size:12px}.clock{background:#e6ecdf;padding:11px 16px;margin-bottom:15px}.warning{background:#fff1d8;color:#8a5315}
   .tasks{gap:6px;margin:11px 0 15px}.tasks button,.tabs button{font-size:13px;padding:6px 11px}
   details{border:1px solid var(--line);background:#fff;padding:12px 15px;margin:8px 0 14px}
   summary{font-size:14px;color:var(--green)}.options{margin:12px 0;gap:12px 16px}
   .options input[type=number]{width:106px}.options label{font-size:13px}.options input,.options select{padding:6px 8px}
   .options input[type=text]{min-width:100px;flex:1}.options input[type=file]{max-width:100%}
   .job{border-top:1px solid var(--line);padding:7px 0}.job button{font-size:12px;padding:4px 8px}
   .tabs{margin:20px 0 14px;gap:7px}.list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
   article{display:grid;grid-template-columns:29% minmax(0,1fr);gap:15px;background:white;border:1px solid var(--line);padding:14px}
   .picture{display:grid;place-items:center;position:relative;background:#edf0e8;aspect-ratio:1;align-self:start;overflow:hidden}
   .picture img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
   .tag{font-size:11px;background:#e8eee2;padding:2px 7px;color:#355539}.hot{background:#d5efa9;color:#153628}
   h3{font-size:15px;line-height:1.45;margin:7px 0;overflow-wrap:anywhere}
   strong{font-weight:600;font-size:22px;letter-spacing:-.03em}
   .prices{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}
   .prices div{padding:8px;background:#f1f4ee;overflow-wrap:anywhere}
   .prices b,.prices small{display:block}.prices b{font-size:15px}.prices small{font-size:11px}
   .detail{grid-column:1/-1;margin:0;border-width:1px 0 0;padding:8px 0 0}
   .detail summary,.reason{font-size:13px}.detail p{font-size:12px;padding:3px 0;color:var(--sub)}
   .empty{padding:36px 22px;background:#eef0e9;color:var(--sub);text-align:center;grid-column:1/-1}
   .toast{color:#78460c;font-size:14px;padding:6px 0}.hint{margin:12px 0}
   @media(max-width:980px){.list{grid-template-columns:1fr}}
   @media(max-width:640px){.banner{grid-template-columns:1fr 1fr;gap:17px 0}
    .banner>div{padding:0 12px}.buttons,.tasks{gap:6px}.buttons button,.job button{padding:6px 9px;font-size:12px}
    .tasks button,.tabs button{font-size:12px;padding:5px 7px}.job small{width:100%}
    article{gap:10px;padding:10px;grid-template-columns:25% minmax(0,1fr)}
    .prices b{font-size:13px}.prices div{padding:5px}.prices small{font-size:10px}.options{gap:8px}details{padding:10px}}
   `;
  let host,root,filter='all',group='',limit=12,working=false,latest;
  const day=86400000;
  function card(i,params){
    const c=i.check||{},r=c.ref,was=i.previous&&i.previous>i.price;
    const old=Date.now()-i.last>Math.max(3*3600000,params.minutes*params.tasks.length*120000);
    const worthy=c.worthy&&!old&&Date.now()-Date.parse(r?.observed)<=6*3600000;
    const url='https://www.goofish.com/item?id='+encodeURIComponent(i.id);
    const link=r?'https://www.grailed.com/listings/'+encodeURIComponent(r.id):'';
    const image=/^https:\/\/(?:[a-z0-9-]+\.)+alicdn\.com\//i.test(i.image)?`<img src="${esc(i.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:'闲鱼 ↗';
    const price=r?`<div class="prices"><div><small>Grailed 挂价</small><b>${usd(r.usd)}</b><small>${r.ask?'≈ '+yuan(r.ask):'汇率不可用'}</small></div>
      <div><small>同类预测 · ${r.count||0} 笔</small><b>${usd(r.estimateUsd)}</b><small>${r.estimate?'≈ '+yuan(r.estimate):'仅参考'}</small></div></div>
      <p class="reason">${c.diff!=null?'较海外挂价'+(c.diff>=0?'低 ':'高 ')+yuan(Math.abs(c.diff))+'　':''}<a href="${link}" ${out}>Grailed ↗</a></p>`:'';
    return `<article><a class="picture" href="${url}" ${out}>${image}</a>
      <div><div class="row"><span class="tag ${worthy?'hot':''}">${worthy?'值得核实':old?'历史记录':i.kind==='new'?'首次发现':i.kind==='drop'?'已降价':'已记录'}</span><small>${time(i.last)} 观察</small></div>
      <h3><a href="${url}" ${out}>${esc(i.title.slice(0,76))} ↗</a></h3>
      <strong>${yuan(i.price)}</strong> ${was?`<small><s>${yuan(i.previous)}</s>　↓ ${yuan(i.previous-i.price)}</small>`:''}
      ${price}<p class="reason">${old?'近期未观察到，库存待确认':c.worthy&&!worthy?'海外报价已过期，请重查':esc(c.why)}</p>
      <small>${i.notified?'上次推送 '+yuan(i.notified.price)+' · '+time(i.notified.time):''}</small></div>
      <details class="detail"><summary>${r?esc(r.level)+'　·　':''}挂价轨迹与比价依据</summary>
      ${r?`<p>${esc(r.title)} · ${esc(r.size||'尺码待核')}</p><p>匹配线索　${esc(r.reasons.join(' / '))}　·　${esc(r.scope)}</p>
      <p>海外采集 ${time(r.observed)} · 汇率 ${esc(r.fxDay||'未知')} ${c.delta==null?'':' · 较两项中较低价'+(c.delta>=0?'低 ':'高 ')+Math.abs(c.delta)+'%'}</p>`:''}
      <p>${esc(i.query)} · 首见 ${time(i.first)} · 近 40 次变价</p>
      ${i.history.slice().reverse().map(([t,v])=>`<p>${time(t)}　${yuan(v)}</p>`).join('')}</details></article>`;
  }
  function draw(response,note=''){
    latest=response;
    const s=response.data,open=root.querySelector('#config')?.open||false;
    const items=Object.values(s.items).filter(i=>!group||i.query===group).sort((a,b)=>b.changed-a.changed||b.last-a.last);
    const fresh=items.filter(i=>Date.now()-i.first<day&&s.events.some(e=>e.id===i.id&&e.kind==='new'));
    const down=items.filter(i=>i.kind==='drop'&&Date.now()-i.changed<day);
    const good=items.filter(i=>i.check?.worthy&&Date.now()-Date.parse(i.check.ref.observed)<=6*3600000&&
      Date.now()-i.last<=Math.max(3*3600000,s.minutes*s.tasks.length*120000));
    const groups={all:['全部',items],new:['24h 新发现',fresh],drop:['24h 降价',down],good:['值得核实',good],sent:['已推送',items.filter(i=>i.notified)]};
    const list=groups[filter][1];
    const state=s.enabled?'监控中':s.blocked?'需要处理':'已暂停';
    const status=s.cachedAt&&s.status==='ok'?'行情连接暂时中断，使用 '+time(s.cachedAt)+' 缓存的 Grailed 报价':tips[s.status];
    const task=s.tasks.slice().sort((a,b)=>a.last-b.last)[0];
    const counts=`<div class="banner"><div><small>本机 Chrome　/　${s.tasks.length} 组</small><b>${state}</b><small>${s.checked?'最近成功 '+time(s.checked):'尚未建立基准'}</small></div>
      <div><small>24h 新发现</small><b>${fresh.length}</b></div><div><small>24h 降价</small><b>${down.length}</b></div><div><small>值得核实</small><b>${good.length}</b></div></div>`;
    root.innerHTML=`<style>${css}</style>
      <div class="row mast"><div><div class="kicker">LOCAL WATCH　 /　 XIANYU</div><h2>闲鱼监控</h2></div>
      <div class="buttons"><button data-op="test">测试通知</button>
      <button data-op="manual" ${s.blocked||!task?'disabled':''}>检查下一组</button>
      <button class="primary" data-op="${s.enabled?'pause':'start'}">${s.enabled?'暂停监控':s.blocked?'恢复监控':'开启监控'}</button></div></div>
      ${counts}<div class="clock row ${s.blocked||s.cachedAt||['offline','stale'].includes(s.status)?'warning':''}"><span>${s.lastQuery?esc(s.lastQuery)+'　·　':''}${status||'等待检查'}${s.blocked?'　<a href="https://www.goofish.com/" target="_blank" rel="noopener noreferrer">打开闲鱼 ↗</a>':''}</span>
      <span>${s.enabled&&response.next?'下次 '+time(response.next)+'　'+esc(task?.q):'每 '+s.minutes+' 分钟检查一组'}　·　${s.notify?'通知开启':'通知关闭'}</span></div>
      <div class="toast" role="status">${esc(note|| (response.busy?'正在读取…':''))}</div>
      <details id="config" ${open?'open':''}><summary>监控词与提醒条件　·　低于两项参考价至少 ${s.discount}%　·　${s.budget?'预算 '+yuan(s.budget):'不限预算'}</summary>
        <form class="options" id="settings"><label>间隔 <select name="minutes">${opts([10,20,30,60],s.minutes,' 分钟 / 组')}</select></label>
        <label>最低价差 <select name="discount">${opts([10,15,20,25,30,40],s.discount,'%')}</select></label>
        <label>预算 ¥ <input type="number" min="0" max="1000000" step="1" name="budget" value="${s.budget}" placeholder="0 不限"></label>
        <label><input name="notify" type="checkbox" ${s.notify?'checked':''}> 桌面通知</label><button class="primary">保存</button></form>
        <form class="options" id="add"><input type="text" name="q" required minlength="2" maxlength="70" placeholder="输入品牌和系列，如 Raf Simons Riot"><button>＋ 添加监控词</button></form>
        ${s.tasks.map(t=>`<div class="row job"><b>${esc(t.q)}</b><small>${time(t.last)} ${t.ready?' · '+t.count+' 件':' · 待建基准'}</small>
        <div class="buttons"><button data-op="manual" data-q="${esc(t.q)}" ${s.blocked?'disabled':''}>立即检查</button><button data-op="remove" data-q="${esc(t.q)}">停止追踪</button></div></div>`).join('')}
        <p class="hint">每次只检查一个搜索页，轮完约 ${s.minutes*s.tasks.length} 分钟。停止追踪保留历史记录。首次检查不推送。电脑休眠、Chrome 退出期间不会采集。</p>
        ${local?'<label class="options">导入 Goofish Monitor 历史快照 <input id="file" type="file" accept=".json,application/json"></label>':'<button data-op="options">打开本地面板 / 导入开源监控历史</button>'}</details>
      <div class="tasks">${['',...s.tasks.map(t=>t.q)].map(q=>`<button data-group="${esc(q)}" class="${q===group?'on':''}">${esc(q||'全部监控词')}</button>`).join('')}</div>
      <div class="tabs">${Object.entries(groups).map(([id,[title,rows]])=>`<button data-tab="${id}" class="${filter===id?'on':''}">${title}　${rows.length}</button>`).join('')}</div>
      <div class="list">${list.slice(0,limit).map(i=>card(i,s)).join('')||`<div class="empty">${items.length?'该筛选下暂无记录。':s.blocked?'请先处理上方提示，历史结果会保留。':s.checked?'最近搜索没有匹配的可用挂牌。':'开启监控后，首轮搜索结果会出现在这里。'}</div>`}</div>
      ${list.length>limit?'<button data-more>查看更多</button>':''}
      <p class="hint">首次发现按本机观察时间计算，不代表真实上架时间。对照价为原币折算，不含运税。判断基于标题线索和同类成交，仍需核对真伪、年份、尺码及成色。所有记录仅保存在当前 Chrome。</p>
      <p class="hint">${s.lastDelivery?(s.lastDelivery.ok?'最近一次通知已提交给 Chrome':'通知提交失败，请检查权限')+' · '+time(s.lastDelivery.at):'尚无通知记录'}　·　历史保留最多 90 天和 1,200 件。</p>`;
  }
  function info(text){const box=root?.querySelector('.toast');if(box)box.textContent=text;}
  async function act(action,args={}){
    if(working)return;
    working=true;
    info(['start','manual'].includes(action)?'正在检查闲鱼和 Grailed，请稍候…':'正在处理…');
    try{
      const r=await send(action,args);
      if(!r||r.error)throw Error(r?.error||'扩展未连接');
      if(action==='remove'&&group===args.q)group='';
      const text={test:r.data.lastDelivery?.ok?'测试通知已提交给 Chrome，请检查系统通知。':'通知未送达，请检查 Chrome 通知权限。',
        save:'已保存提醒条件。',add:'已添加，下次轮询时建立基准。',import:'已导入 '+(r.data.imported||0)+' 条记录。'}[action]||'';
      draw(r,text);
    }catch(e){info(e.message||'请重新加载扩展');}finally{working=false;}
  }
  function mount(){
    const el=document.getElementById('archive-watch');
    if(!el||host===el)return;
    host=el;host.replaceChildren();root=el.attachShadow({mode:'closed'});
    root.innerHTML='<p class="toast">正在读取本机监控…</p>';
    root.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b||!e.isTrusted||b.closest('form'))return;
      const d=b.dataset;
      if('group' in d){group=d.group;limit=12;draw(latest);}
      else if(d.tab){filter=d.tab;limit=12;draw(latest);}
      else if('more' in d){limit+=12;draw(latest);}
      else if(d.op==='options')chrome.runtime.sendMessage({action:'options'});
      else if(d.op)act(d.op,{q:d.q});
    });
    root.addEventListener('submit',e=>{
      e.preventDefault();
      if(!e.isTrusted)return;
      const f=new FormData(e.target);
      if(e.target.id==='add')act('add',{q:f.get('q')});
      else act('save',{minutes:+f.get('minutes'),budget:+f.get('budget'),discount:+f.get('discount'),notify:f.has('notify')});
    });
    root.addEventListener('change',async e=>{
      if(local&&e.target.id==='file'&&e.isTrusted){
        const file=e.target.files?.[0];
        if(!file)return;
        if(file.size>3000000)return info('文件过大，请缩小导入范围。');
        try{await act('import',{rows:JSON.parse(await file.text())});}catch{info('导入文件不是有效 JSON。');}
      }
    });
    act('read');send('seen').catch(()=>{});
  }
  if(!local){
    document.addEventListener('click',async e=>{
      const b=e.target.closest('button[data-track-title]');
      if(!b||!e.isTrusted)return;
      e.stopImmediatePropagation();
      try{
        const r=await send('add',{q:XYMatch.query(b.dataset.trackTitle)});
        b.textContent=r.error||(r.data.enabled?'已加入监控':'已添加，前往闲鱼监控开启');
      }catch{b.textContent='请刷新后重试';}
    },true);
    new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});
  }
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&changes.archiveRadarV1&&host?.isConnected&&!working&&!root.activeElement?.matches('input,select'))act('read');
  });
  mount();
})();
