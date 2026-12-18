'use strict';
// Hand-checked public listing references. Keep them separate from the API and from sold prices.
const Shops=(()=>{
  const appURL='https://archive-selection-system-2qhfvjhxgpcsauqfsqkzbm.streamlit.app/';
  const names={eBay:'eBay',Rakuten:'日本乐天'};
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
  let shopBrand='',shopType='',platform='',pending=0,timeout=0,failed=false;
  function price(item){
    return (item.currency==='JPY'?'JP¥':'US$')+Number(item.price).toLocaleString('en-US',{maximumFractionDigits:2});
  }
  function image(item){
    return `<span class="shop-photo"><span>${esc(item.brand||names[item.provider])}</span>${item.image?`<img src="${esc(item.image)}" alt="${esc(item.title)}" referrerpolicy="no-referrer">`:''}</span>`;
  }
  function teaser(){
    return `<aside class="dispatch">
      <button class="edit-link" data-mode="shops">
        <span class="eyebrow"><i></i> MARKET EDIT &nbsp; / &nbsp; 01</span>
        <strong>跨站选品 <span>↗</span></strong>
        <small>eBay 与日本乐天 · 查看全部</small>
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
      <h2>${esc(item.title)} ↗</h2><strong>${price(item)}</strong><small>${label}</small></div></a>`;
  }
  function stamp(provider){
    return provider==='Rakuten'?`<!-- Rakuten Web Services Attribution Snippet FROM HERE -->
    <a href="https://developers.rakuten.com/" target="_blank">Supported by Rakuten Developers</a>
    <!-- Rakuten Web Services Attribution Snippet TO HERE -->`:'';
  }
  function results(provider,standalone){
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
    const brands=connected?feed.brands:[...new Set(references.map(i=>i.brand))];
    const types=connected?Object.keys(feed.terms):[...new Set(references.filter(i=>!shopBrand||i.brand===shopBrand).map(i=>i.category))];
    if(!types.includes(shopType))shopType='';
    const controls=`<div class="shop-controls">
      <select aria-label="筛选平台" id="platform">${option('',platform,'两个平台')}${Object.keys(names).map(k=>option(k,platform,names[k])).join('')}</select>
      <select aria-label="筛选品牌" id="shopBrand">${option('',shopBrand,'全部品牌')}${brands.map(b=>option(b,shopBrand)).join('')}</select>
      <select aria-label="筛选品类" id="shopType">${option('',shopType,'全部品类')}${types.map(t=>option(t,shopType)).join('')}</select>
      ${connected?`<button id="fetchShop" ${pending||!shopBrand?'disabled':''}>${pending?'正在查询…':!shopBrand?'选品牌后查价':'查询在售'}</button>`:''}
    </div>`;
    return `<header>${masthead('跨站选品')}${standalone?`<a class="go-online" href="${appURL}">打开完整看板 ↗</a>`:nav()}</header>
      <div class="shop-heading"><div><span class="eyebrow">MARKET EDIT &nbsp; / &nbsp; USD + JPY</span>
      <h2>跨站选品</h2></div>${controls}</div>
      <p class="shop-note">参考记录按收录时的公开页面整理，价格和库存可能已变。点击单品查看原站。各站独立计价，运费和税费另计，挂价不参与成交预测。</p>
      <div class="shop-board ${platform?'one':''}">${Object.keys(names).filter(p=>!platform||platform===p).map(p=>results(p,standalone)).join('')}</div>
      ${standalone?`<p class="shop-note">本地文件仅展示参考记录。实时选品、个人推荐和接口报价请使用 <a href="${appURL}">Streamlit 看板 ↗</a></p>`:''}`;
  }
  function open(brand='',category=''){
    shopBrand=brand;shopType=category;platform='';pending=0;failed=false;
    if(feed.providers?.length&&!shopBrand)shopBrand='Raf Simons';
    if(!feed.providers?.length&&!references.some(i=>i.brand===brand))shopBrand=shopType='';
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
      if(el.id==='shopBrand'){shopBrand=el.value;shopType='';}
      if(el.id==='shopType')shopType=el.value;
      pending=0;failed=false;
    }
    if(standalone)app.innerHTML=page(true);
    else render();
    return true;
  }
  function offers(i){
    const data=feed.quotes;
    const fallback=references.filter(r=>r.brand===i.brand&&r.category===i.category);
    const useful=fallback.length||feed.providers?.length;
    const link=`<button class="request" data-shop="${i.id}">${useful?'查看两站商品与价格':'浏览跨站选品'} ↗</button>`;
    if(!feed.providers?.length)return link;
    const ask=`<button class="request" data-offers="${i.id}" ${pending?'disabled':''}>${pending?'正在查询…':'查询在售报价'}</button>`;
    if(data?.brand!==i.brand||data?.category!==i.category)return ask+link;
    return `<div class="quotes">${Object.entries(data.groups||{}).map(([key,g])=>`<p>${names[key]}${g.sandbox?' 沙盒测试':''} · ${g.state==='ok'?date(g.time):problems[g.state]}</p>
      ${g.items.map(r=>`<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${price(r)} · ${esc(r.title)} ↗</a>`).join('')}${stamp(key)}`).join('')}</div>${ask+link}`;
  }
  return {page,teaser,open,check,request,receive,change,offers,lookup:()=>request(shopBrand,shopType)};
})();
