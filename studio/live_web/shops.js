'use strict';
// Hand-checked public listing references. Keep them separate from the API and from sold prices.
const Shops=(()=>{
  const appURL='https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/';
  const names={Grailed:'Grailed',eBay:'eBay',Rakuten:'日本乐天'};
  const reportDate='2026-12-18';
  const references=[
    ['eBay','Raf Simons','卫衣','SS03 · Consumed Penelope 卫衣','M',1100,
      'https://www.ebay.com/itm/236387677329','https://i.ebayimg.com/thumbs/images/g/CMUAAeSw31Bo7WZT/s-l500.jpg'],
    ['Rakuten','Raf Simons','卫衣','AW03 · Closer 套头卫衣','46 · BRING',684291,
      'https://item.rakuten.co.jp/bring-sg/3826d250013/','https://shop.r10s.jp/bring-sg/cabinet/item20261113-20/3826d250013-1.jpg'],
    ['eBay','Helmut Lang','牛仔夹克','1998 · 黑色 Classic Denim 夹克','56 · 意大利制',295,
      'https://www.ebay.com/itm/820169265973','https://i.ebayimg.com/thumbs/images/g/87cAAeSwZMBqtdem/s-l500.jpg'],
    ['Rakuten','Helmut Lang','牛仔夹克','SS03 · 皮革拼接牛仔夹克','48 · BEEGLE',348500,
      'https://item.rakuten.co.jp/beegle/ap15040006/','https://shop.r10s.jp/beegle/cabinet/item20250528/ap15040006-a.jpg'],
    ['eBay','Maison Margiela','夹克','2003 · 5 Zip 涂蜡机车夹克','48',1165,
      'https://www.ebay.com/itm/227337154179','https://i.ebayimg.com/thumbs/images/g/7zYAAeSwHPhp~4o-/s-l500.jpg'],
    ['Rakuten','Maison Margiela','夹克','2011 · 5 Zip 马皮机车夹克','48 · CYCLE HEARTS',262500,
      'https://item.rakuten.co.jp/cyclehearts/1000073307/','https://shop.r10s.jp/cyclehearts/cabinet/ch00127/1000073307_01.jpg'],
    ['Rakuten','Maison Margiela','夹克','AW11 · 14 系列 5 Zip 皮夹克','44 · LIFE',219780,
      'https://item.rakuten.co.jp/auc-life-sendai/5j20458fb0660mad7/','https://shop.r10s.jp/auc-life-sendai/cabinet/d7/5j20458fb0660mad7-1.jpg']
  ].map(([provider,brand,category,title,detail,price,url,image])=>
    ({provider,brand,category,title,detail,price,url,image,currency:provider==='eBay'?'USD':'JPY'}));
  const problems={
    inactive:'尚未配置 API',auth:'密钥未通过验证',permission:'请核对生产权限和允许的网站',
    parameters:'请检查应用设置',limit:'平台限流，稍后重试',offline:'查询失败，稍后重试',
    format:'暂时无法读取平台数据',empty:'暂无匹配商品'
  };
  let anchor=null,shopBrand='',shopType='',platform='',pending=0,timeout=0,failed=false;
  function price(item){
    return Fx.price(item.price,item.currency);
  }
  function image(item){
    return `<span class="shop-photo"><span>${esc(item.brand||names[item.provider])}</span>${item.image?`<img src="${esc(item.image)}" alt="${esc(item.title)}" referrerpolicy="no-referrer">`:''}</span>`;
  }
  function teaser(){
    return `<aside class="dispatch">
      <button class="edit-link" data-mode="shops">
        <span class="eyebrow"><i></i> MARKET EDIT &nbsp; / &nbsp; 01</span>
        <strong>跨站选品 <span>↗</span></strong>
        <small>Grailed · 闲鱼 · eBay · 日本乐天</small>
      </button>
      ${references.slice(0,2).map(i=>`<a class="tease" href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">
        ${image(i)}<div><small>${names[i.provider]} · 参考挂价</small>
        <h2>${esc(i.brand)}<br>${esc(i.title)}</h2><strong>${price(i)}</strong></div></a>`).join('')}
      </aside>`;
  }
  function listing(item,label='收录时挂价'){
    return `<a class="shop-item" target="_blank" rel="noopener noreferrer" href="${esc(item.url)}">
      ${image(item)}
      <div class="shop-copy"><small>${esc(item.brand)}${item.detail?' · '+esc(item.detail):''}</small>
      <h2>${esc(item.title)} ↗</h2><strong>${price(item)}</strong>${delta(item.price,item.currency,phraseFor(item),names[item.provider])}<small>${label}</small></div></a>`;
  }
  function stamp(provider){
    return provider==='Rakuten'?`<!-- Rakuten Web Services Attribution Snippet FROM HERE -->
    <a href="https://developers.rakuten.com/" target="_blank">Supported by Rakuten Developers</a>
    <!-- Rakuten Web Services Attribution Snippet TO HERE -->`:'';
  }
  function phraseFor(item){
    const title=item.query||item.title;
    return (title.toLowerCase().includes(item.brand.toLowerCase())?title:item.brand+' '+title).slice(0,90);
  }
  function delta(amount,unit,phrase,provider){
    const yuan=Fx.toYuan(amount,unit);
    return yuan==null?'':`<span class="xy-diff" data-cny="${yuan}" data-phrase="${esc(phrase)}" data-from="${esc(provider)}"></span>`;
  }
  const searchURL=phrase=>'https://www.goofish.com/search?q='+encodeURIComponent(phrase);
  function automatic(phrase='',yuan=null,from='Grailed'){
    return `<div class="xy-auto" data-source="${esc(from)}" data-title="${esc(phrase)}" data-yuan="${yuan??''}">
      <button type="button" data-xy-fetch>闲鱼找同款</button>
      <div class="xy-results" aria-live="polite"></div></div>`;
  }
  function install(){
    return `<a class="xy-install" href="https://github.com/arepo7538/archive-selection-system/blob/main/docs/xianyu.md" target="_blank" rel="noopener noreferrer">在 Chrome 启用自动比价 ↗</a>`;
  }
  function xianyu(phrase){
    return `<div class="xy">
      <div><a href="${searchURL(phrase)}" rel="noopener noreferrer" target="_blank">闲鱼搜「${esc(phrase)}」 ↗</a>
      <small>选择一件商品，核对款号、尺码和成色。${install()}</small>
      <select aria-label="选择与闲鱼比价的单品" data-compare hidden></select></div>
      <label hidden>手动比价 ¥ <input type="number" min="0.01" step="0.01" inputmode="decimal" autocomplete="off" placeholder="输入人民币" data-xy><output></output></label>${automatic()}</div>`;
  }
  function setup(scope){
    if(!scope)return;
    const lines=scope.querySelectorAll('.xy-diff');
    if(!lines.length)return;
    const select=scope.querySelector('[data-compare]');
    lines.forEach((line,n)=>{
      const d=line.dataset;
      select.add(new Option(`${d.from} · ¥${Number(d.cny).toLocaleString('zh-CN')} · ${d.phrase}`,n));
    });
    select.hidden=false;
    select.closest('.xy').querySelector('label').hidden=false;
    choose(select);
  }
  function choose(select){
    const scope=select.closest('.deal-panel,.shop-compare');
    const line=scope.querySelectorAll('.xy-diff')[select.selectedIndex];
    const auto=scope.querySelector('.xy-auto');
    Object.assign(auto.dataset,{title:line.dataset.phrase,source:line.dataset.from,yuan:line.dataset.cny});
    auto.querySelector('.xy-results').replaceChildren();
    auto.querySelector('[data-xy-fetch]').textContent='闲鱼找同款';
    const a=scope.querySelector('.xy a');
    a.href=searchURL(line.dataset.phrase);
    a.textContent=`闲鱼搜「${line.dataset.phrase}」 ↗`;
    const input=scope.querySelector('[data-xy]');
    input.value='';
    adjust(input);
  }
  function adjust(input){
    const ok=input.validity.valid&&input.valueAsNumber>0;
    const scope=input.closest('.deal-panel,.shop-compare');
    const selected=scope.querySelector('[data-compare]').selectedIndex;
    scope.querySelectorAll('.xy-diff').forEach((line,n)=>{
      if(n!==selected){line.textContent='';return;}
      const diff=Math.round(input.valueAsNumber)-Number(line.dataset.cny);
      line.textContent=!ok?'':diff===0?'与闲鱼约持平':`闲鱼约${diff<0?'低':'高'} ¥${Math.abs(diff).toLocaleString('zh-CN')}`;
      input.nextElementSibling.textContent=line.textContent;
    });
  }
  function grailed(){
    const items=feed.cards.filter(i=>(!shopBrand||i.brand===shopBrand)&&(!shopType||i.category===shopType)&&choices[i.id]?.vote!=='skip');
    if(anchor)items.sort((a,b)=>Number(b.id===anchor.id)-Number(a.id===anchor.id));
    const more=`<button class="all-grailed" data-all data-match="${esc(shopBrand)}" data-cat="${esc(shopType)}">回选品看全部 ${items.length} 件与成交记录 →</button>`;
    return `<div class="platform" data-platform="Grailed">
      <div class="platform-head"><h2>Grailed <small>USD</small></h2><small class="online">${items.length} 件 · ${esc(statusText||'定时采集')}</small></div>
      ${items.length?`<div class="snapshot-label">${anchor?'首件为当前选品 · ':''}展示 ${Math.min(4,items.length)} 件 · 采集时挂价</div>`:'<p class="no-shop">当前筛选下无挂牌。</p>'}
      ${items.slice(0,4).map(i=>listing({brand:i.brand,title:i.name,query:i.title,image:i.image,url:link(i.id),provider:'Grailed',price:i.amount,currency:'USD',
        detail:[i.size,date(i.observed)].filter(Boolean).join(' · ')},
        `${esc(i.pricing.advice)} · ${i.pricing.price==null?'暂无预测':'同类预测 '+usd(i.pricing.price)}`)+`<button class="shop-detail" data-price="${i.id}">查看估价依据 ↗</button>`).join('')}
      ${items.length?more:''}</div>`;
  }
  function results(provider,standalone){
    if(provider==='Grailed')return grailed();
    const enabled=!standalone&&feed.providers?.includes(provider);
    const query=enabled&&feed.quotes;
    const group=query&&query.brand===shopBrand&&query.category===shopType?query.groups?.[provider]:null;
    const live=group?.state==='ok';
    const state=!enabled?'未连接 API':pending?'正在查询…':failed?'请求超时，请重试':
      live?`${group.sandbox?'沙盒测试':'接口返回'} · ${date(group.time)}`:
      (problems[group?.state]||(shopBrand?'点击查询在售':'请选择品牌查询'));
    const items=references.filter(i=>i.provider===provider&&(!shopBrand||i.brand===shopBrand)&&(!shopType||i.category===shopType));
    return `<div class="platform" data-platform="${provider}">
      <div class="platform-head"><h2>${names[provider]} <small>${provider==='eBay'?'USD':'JPY'}</small></h2>
      <small class="${live?'online':''}">${state}</small></div>
      ${live?group.items.map(i=>listing({...i,brand:shopBrand,provider},group.sandbox?'沙盒测试价':'接口挂价')).join(''):''}
      ${enabled&&group?stamp(provider):''}
      ${items.length?`<div class="snapshot-label">参考记录 · ${reportDate} 收录</div>${items.map(i=>listing(i)).join('')}`:
        live?'':'<p class="no-shop">当前筛选下没有收录记录。</p>'}
    </div>`;
  }
  function page(standalone=false){
    const connected=!standalone&&feed.providers?.length;
    const providers=Object.keys(names).filter(p=>!standalone||p!=='Grailed');
    const brands=!standalone?feed.brands:[...new Set(references.map(i=>i.brand))];
    const types=!standalone?Object.keys(feed.terms):[...new Set(references.filter(i=>!shopBrand||i.brand===shopBrand).map(i=>i.category))];
    if(!types.includes(shopType))shopType='';
    const phrase=anchor?phraseFor(anchor):[shopBrand||'Raf Simons',shopType].filter(Boolean).join(' ');
    const controls=`<div class="shop-controls">
      <select aria-label="筛选平台" id="platform">${option('',platform,'全部平台')}${providers.map(k=>option(k,platform,names[k])).join('')}</select>
      <select aria-label="筛选品牌" id="shopBrand">${option('',shopBrand,'全部品牌')}${brands.map(b=>option(b,shopBrand)).join('')}</select>
      <select aria-label="筛选品类" id="shopType">${option('',shopType,'全部品类')}${types.map(t=>option(t,shopType)).join('')}</select>
      ${connected?`<button id="fetchShop" ${pending||!shopBrand?'disabled':''}>${pending?'正在查询…':!shopBrand?'选品牌后查价':'查询在售'}</button>`:''}
    </div>`;
    return `<header>${masthead('跨站选品')}${standalone?`<a class="go-online" href="${appURL}">打开完整看板 ↗</a>`:nav()}</header>
      <div class="shop-heading"><div><span class="eyebrow">MARKET EDIT &nbsp; / &nbsp; USD + JPY → CNY</span>
      <h2>跨站比价</h2></div>${controls}</div>
      <p class="shop-note">按品牌和品类对照，需核对款号、尺码和成色。参考记录的价格和库存可能已变。差额不含运费、税费和换汇成本。</p>
      ${Fx.note(true)}
      <div class="shop-compare">
      ${xianyu(phrase)}
      <div class="shop-board ${!standalone?'three':''} ${platform?'one':''}">${providers.filter(p=>!platform||platform===p).map(p=>results(p,standalone)).join('')}</div></div>
      ${standalone?`<p class="shop-note">本地文件仅展示参考记录。实时选品、个人推荐和接口报价请使用 <a href="${appURL}">Streamlit 看板 ↗</a></p>`:''}`;
  }
  function open(brand='',category='',item=null){
    anchor=item;
    shopBrand=brand;shopType=category;platform='';pending=0;failed=false;
    if(feed.providers?.length&&!shopBrand)shopBrand='Raf Simons';
  }
  function request(brand,category){
    if(!brand||!feed.providers?.length)return;
    failed=false;pending=Date.now();
    clearTimeout(timeout);
    timeout=setTimeout(()=>{if(pending){pending=0;failed=true;render();}},35000);
    send('setComponentValue',{dataType:'json',value:{brand,category,nonce:pending}});
    render();
  }
  function receive(data){
    if(data?.nonce===pending){
      clearTimeout(timeout);pending=0;failed=false;
    }
  }
  function check(){
    if(shopBrand&&feed.providers?.length&&!pending){
      const q=feed.quotes;
      if(!q||q.brand!==shopBrand||q.category!==shopType)request(shopBrand,shopType);
    }
  }
  function change(el,standalone){
    if(!['platform','shopBrand','shopType'].includes(el.id))return false;
    if(el.id==='platform')platform=el.value;
    else {
      anchor=null;
      if(el.id==='shopBrand'){shopBrand=el.value;shopType='';}
      if(el.id==='shopType')shopType=el.value;
      pending=0;failed=false;
    }
    if(standalone){app.innerHTML=page(true);setup(app.querySelector('.shop-compare'));}
    else render();
    return true;
  }
  function offers(i){
    const data=feed.quotes;
    const link=`<button class="request" data-shop="${i.id}">跨站比价 · Grailed / 闲鱼 / eBay / 乐天 →</button>`;
    if(!feed.providers?.length)return link;
    const ask=`<button class="request" data-offers="${i.id}" ${pending?'disabled':''}>${pending?'正在查询…':'查询在售报价'}</button>`;
    if(data?.brand!==i.brand||data?.category!==i.category)return ask+link;
    return `<div class="quotes">${Object.entries(data.groups||{}).map(([key,g])=>`<p>${names[key]}${g.sandbox?' 沙盒测试':''} · ${g.state==='ok'?date(g.time):problems[g.state]}</p>
      ${g.items.map(r=>`<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${price(r)} · ${esc(r.title)} ↗</a>`).join('')}${stamp(key)}`).join('')}</div>${ask+link}`;
  }
  return {automatic,install,phraseFor,delta,xianyu,setup,choose,adjust,page,teaser,open,check,request,receive,change,offers,lookup:()=>request(shopBrand,shopType)};
})();
