'use strict';
const Looks=(()=>{
  let period='recent';
  const labels={source:'来源标注同款',version:'同系列 · 尺寸待核',editor:'编辑推荐相似款',
    candidate:'标题匹配 · 待核版',series:'同系列 · 版本待核',similar:'同品牌同类'};
  const sources={street:'WHAT’S ON THE STAR',vogue:'Vogue',grailed:'Grailed 款式比价'};
  const out='target="_blank" rel="noopener noreferrer"';
  function advice(market,first){
    const p=market?.offers[0];
    if(p){
      if(!since(market.observed,2))return '先确认在售状态 · Grailed 挂价超过 2 小时，可能已经变化。';
      if(p.kind!=='candidate')return '先核版本 · 推荐先看货号、尺寸和用料。以下挂价只能帮你判断同系列预算。';
      if(!market.median)return `先等等 · 近两年只有 ${market.count} 笔匹配成交，暂时无法判断二手挂价是否划算。`;
      if(market.spread>0.35)return '暂缓出价 · 成交价格分散，先找相同版本和成色。';
      const gap=Math.round(100*(p.price/market.median-1));
      const reason=`最低候选挂价${gap?'比成交中位数'+(gap>0?'高':'低')+Math.abs(gap)+'%':'与成交中位数持平'}。`;
      if(gap>15)return '等降价 · '+reason;
      if(gap>0)return '建议议价 · '+reason;
      if(gap<-45)return '谨慎核验 · '+reason+'先排除残损、配件缺失与仿品。';
      return '核实后可考虑 · '+reason+'先确认版型、成色和真伪。';
    }
    if(!first)return '暂时观望 · 没有可对照的在售报价，可以用下方关键词继续找。';
    if(first.kind==='version')return '先核尺寸 · 看实测和商品编号再决定，上身尺寸尚未确认。';
    if(first.kind==='editor')return '按搭配选 · 喜欢廓形再考虑，别为名人同款付溢价。';
    return '建议比价 · 暂无足够的匹配成交。优先核对货号和退换条件，再比较含税到手价。';
  }
  function product(p,r){
    const listed=!!p.observed;
    const stamp=p.observed||p.asOf||r.checked||r.date;
    const tag=!p.price?'官网 · 库存待核':listed?'采集时挂价':p.stock?'收录时标为有货':'参考价 · 库存待核';
    return `<a class="deal" href="${esc(p.url)}" ${out}>
      ${p.image?`<img loading="lazy" src="${esc(p.image)}" alt="" referrerpolicy="no-referrer">`:''}
      <div><span class="deal-label">${labels[p.kind]} · ${esc(p.store||r.source)} ↗</span>
      <b>${esc([p.brand,p.title,p.size].filter(Boolean).join(' · '))}</b>
      ${p.price?`<strong>${usd(p.price)}</strong>${Shops.delta(p.price,'USD',listed||p===r.products?.[0]?r.query:[p.brand,p.title].join(' '),p.store||r.source)}`:'查看商品页询价'}
      <small>${esc(stamp.includes('T')?date(stamp):stamp)} · ${tag}</small></div></a>`;
  }
  function panel(r,products,offers){
    const q=encodeURIComponent(r.query);
    const m=r.market;
    const matches=feed.cards.filter(i=>r.brands.includes(i.brand)&&choices[i.id]?.vote!=='skip');
    const exact=matches.find(i=>i.category===r.category);
    const selected=exact||matches[0];
    const stats=m?.median?`<p>Grailed · 近两年 ${m.count} 笔标题匹配成交，中位数 <b>${usd(m.median)}</b>。版本和成色可能不同。</p>`:'';
    return `<div class="deal-panel">
      <p>${esc(r.context)}</p>
      <section><b>${advice(m,products[0])}</b>${stats}</section>
      ${products.map(p=>product(p,r)).join('')}
      ${offers.map(p=>product({...p,observed:m.observed},r)).join('')}
      ${Shops.xianyu(r.query)}
      <div class="deal-links">
        <a href="https://www.grailed.com/shop?query=${q}" ${out}>Grailed ↗</a>
        <a href="https://www.ebay.com/sch/i.html?_nkw=${q}" ${out}>eBay ↗</a>
        <a href="https://search.rakuten.co.jp/search/mall/${q}/?used=1" ${out}>日本乐天 ↗</a>
        <a href="${esc(r.url)}" ${out}>造型出处 ↗</a>
      </div>
      <div class="buttons">${selected?`<button data-match="${esc(selected.brand)}" data-cat="${esc(exact?.category)}">选品 · ${esc(selected.brand)} ${esc(exact?.category||'其他款')} →</button>`:''}
      <button data-deal>收起 ↑</button></div>
    </div>`;
  }
  function card(r,index){
    const products=(r.products||[]).filter(p=>!p.sold),offers=r.market?.offers||[];
    const first=products.find(p=>p.price)||offers[0];
    return `<article class="story look">${lookImage(r,index)}
      <div class="look-copy">
        <div class="brand">${esc(r.date)} · ${esc(r.kind)}${r.source==='Vogue'?' · 专栏日期':''}</div>
        <h2>${esc(r.title)}</h2>
        <div class="deal-summary">${first?`<small>${labels[first.kind]} · ${esc(first.store||r.source)}</small>
          <strong>${usd(first.price)}</strong>`:'<small>暂无可核对挂价</small>'}</div>
        <button class="open-deal" data-deal>看单品与购买建议 <span>→</span></button>
        <template>${panel(r,products,offers)}</template>
      </div></article>`;
  }
  function page(){
    const all=feed.looks,info=feed.lookStatus||{};
    const topics=[...new Set(all.flatMap(r=>r.brands))].sort();
    const list=all.filter(r=>(!brand||r.brands.includes(brand))&&(!lookCategory||r.category===lookCategory)
      &&[r.title,r.source,r.context,r.query,...r.brands,...(r.products||[]).map(p=>p.title)].join(' ').toLowerCase().includes(keyword.toLowerCase()));
    const groups={
      recent:['近 90 天',list.filter(i=>i.recent)],
      month:['近 30 天',list.filter(i=>i.recent&&since(i.date,30*24))],
      identified:['来源标注同款',list.filter(i=>i.products?.some(p=>!p.sold&&p.kind==='source'))],
      archive:['经典档案',list.filter(i=>!i.recent)],all:['全部',list]
    };
    const rows=groups[period][1],times=Object.entries(info.times||{});
    const delayed=statusText||times.some(([k,t])=>!since(t,k==='grailed'?2:8))||info.failed?.length;
    app.innerHTML=`<header>${masthead('名人上身')}${nav()}</header>
      <div class="context"><span>按来源日期排序 · 点图看完整版、购买渠道和建议。原币报价未含运税，库存以商家为准。</span>
      <details class="sources"><summary>更新记录 · 每 6 小时检查造型${delayed?' · 部分延迟':''}</summary>
        ${times.map(([k,t])=>`<p>${esc(sources[k])} · ${date(t)} 北京时间${info.failed?.includes(k)?' · 已保留旧记录':''}</p>`).join('')}
        <p>Grailed 约每小时查一次关联款。媒体专题和经典档案由人工补充。来源日期可能晚于拍摄日。</p>
      </details></div>
      <div class="toolbar"><div class="tabs">${Object.entries(groups).map(([id,[name,items]])=>`<button data-period="${id}" class="${id===period?'selected':''}">${name} <small>${items.length}</small></button>`).join('')}</div>
      <div class="selectors look-filters">
        <select id="topic" aria-label="造型品牌">${option('',brand,'全部品牌')}${topics.map(b=>option(b,brand)).join('')}</select>
        <form id="query"><input type="search" aria-label="搜索造型" value="${esc(keyword)}" placeholder="搜索人物、来源或单品"><button>搜索</button></form>
        ${keyword||brand||lookCategory?`<button data-reset>清除筛选 ${esc(lookCategory)} ×</button>`:''}
      </div></div>${Fx.note()}
      <div class="grid stories looks-grid">${rows.slice(0,limit).map(card).join('')}</div>
      ${rows.length>limit?`<button id="more">再看 ${Math.min(12,rows.length-limit)} 组</button>`:''}
      ${rows.length?'':'<div class="empty">当前范围没有匹配造型。<button data-period="all">查看所有时间</button> <button data-reset>清空筛选</button></div>'}`;
  }
  return {page,setPeriod:value=>{period=value;}};
})();
