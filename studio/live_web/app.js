'use strict';
const app=document.getElementById('app');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usd=n=>Fx.price(n);
const date=x=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(x));
const link=id=>'https://www.grailed.com/listings/'+encodeURIComponent(id);
const option=(v,selected,t=v)=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(t)}</option>`;
const since=(time,hours)=>time && Date.now()-Date.parse(time)<hours*3600000;
const key='archive.choices.v1';
let feed, lastPayload, statusText='',brand='',category='',advice='',season='',tab='picks',limit=12,sort='',choices={},persistent=true;
try{ choices=JSON.parse(localStorage.getItem(key)||'{}')||{}; }catch{ persistent=false; }
function save(){
  try{localStorage.setItem(key,JSON.stringify(choices));}catch{persistent=false;}
  render();
}
function send(type,extra){
  window.parent.postMessage({isStreamlitMessage:true,type:'streamlit:'+type,...extra},'*');
}
function badge(i){
  if(i.drop && since(i.drop,48))return `<em>降价 ${usd(i.was-i.amount)}</em>`;
  if(since(i.first,24))return '<em>新发现</em>';
  return '';
}
function evidence(i){
  const f=i.pricing;
  const history=f.ids.map(id=>{
    const r=feed.sales[id];
    return r?`<a href="${link(id)}" target="_blank" rel="noopener noreferrer"><span>${esc(r[2])} · ${esc(r[3]||'尺码未知')}<br>${esc(r[0])} ↗</span><b>${usd(r[1])}</b></a>`:'';
  }).join('');
  return `<details><summary>${esc(f.scope)} · ${f.count} 条已售${f.quality==='仅供参考'?' · 仅供参考':''}</summary>
    <p>${Research.method(f)}常见区间取中间 50%，不保证同款。</p>
    <p>${i.error==null?'近 180 天可回测成交不足 10 条。':`该品类近 180 天回测绝对百分比误差中位数为 ${i.error}%。`}</p><div class="sales">${history}</div></details>`;
}
const jpTerms={'牛仔夹克':'デニムジャケット','牛仔裤':'デニムパンツ','裤装':'パンツ',Bomber:'ボンバー',
  '针织':'ニット','卫衣':'パーカー','大衣':'コート','短袖':'Tシャツ','西装':'テーラードジャケット','夹克':'ジャケット'};
let comparing='';
function compare(i){
  const phrase=term=>[i.brand,term].filter(Boolean).join(' ');
  const en=phrase(feed.terms?.[i.category]),jp=phrase(jpTerms[i.category]);
  const query=text=>encodeURIComponent(text).replace(/%20/g,'+');
  const ebay='https://www.ebay.com/sch/i.html?_nkw='+query(en);
  const rakuten='https://search.rakuten.co.jp/search/mall/'+query(jp)+'/?used=1';
  return `<details class="compare" ${comparing===i.id?"open":""}><summary>跨平台查同类</summary>
    <p>${esc(i.brand)} · ${esc(i.category)} · 搜索结果需核对版本、币种与运费，不计入预测。</p>
    ${Shops.offers(i)}
    <a href="https://www.goofish.com/search?q=${query(en)}" target="_blank" rel="noopener noreferrer">闲鱼搜同类 ↗</a>
    <a href="${ebay}" target="_blank" rel="noopener noreferrer">eBay 在售 ↗</a>
    <a href="${ebay}&amp;LH_Sold=1&amp;LH_Complete=1" target="_blank" rel="noopener noreferrer">eBay 已售筛选 ↗</a>
    <a href="${rakuten}" target="_blank" rel="noopener noreferrer">乐天日本中古 ↗</a>
    <p>外站受限时可复制关键词到对应平台搜索</p>
    <div class="phrases"><code lang="en">${esc(en)}</code><code lang="ja">${esc(jp)}</code></div></details>`;
}
let attribute='',reference=null,pendingPhoto=0,photoStatus='',photoBusy=false;
function resetPhoto(){
  reference=null;photoStatus='';photoBusy=false;pendingPhoto++;
}
function startVisual(item){
  resetPhoto();
  mode='visual';brand=category=season=advice=attribute=sort='';limit=12;
  if(item)reference={id:item.id,cover:item.vector,image:item.image,name:item.name,v:Vision.vector(item.vector)};
}
function searchPanel(){
  const ready=feed.cards.filter(i=>i.vector);
  const examples=ready.filter(i=>i.note).slice(0,3);
  const instructions=reference?'可按品牌、品类或服装细节筛选，核对相似款的价格和成色。':'点击任一示例，或选择穿搭截图。建议先裁出想找的单品。';
  return `<div class="visual">
    ${reference?`<img class="ref" alt="当前参考" src="${esc(reference.image)}">`:
      `<div class="examples">${examples.map(i=>`<button data-similar="${i.id}" title="${esc(i.name)}"><img alt="${esc(i.name)}" src="${esc(i.image)}"></button>`).join('')}</div>`}
    <div class="prompt"><small>FashionCLIP · 已索引 ${ready.length} / ${feed.cards.length} 件</small>
      <h2>${esc(reference?.name||'从一张图开始选品')}</h2>
      <p>${instructions}</p><p>参考图仅在此浏览器处理，首次选图需加载约 89 MB 模型。</p>
      <div role="status" id="photoStatus">${esc(photoStatus)}</div></div>
    <div class="choose">
      <input id="photoFile" type="file" hidden accept="image/png,image/jpeg,image/webp">
      <button id="selectPhoto" ${photoBusy?'disabled':''}>${photoBusy?'处理中…':reference?'换一张图':'选择参考图'}</button>
      ${reference||photoBusy?'<button id="removePhoto">清除参考</button>':''}</div></div>`;
}
async function findPhoto(file){
  if(!file)return;
  const id=++pendingPhoto;
  photoBusy=true;photoStatus='读取参考图…';render();
  try{
    const result=await Vision.describe(file,feed.model,msg=>{
      if(id!==pendingPhoto)return;
      photoStatus=msg;
      const status=document.getElementById('photoStatus');
      if(status)status.textContent=msg;
    });
    if(id!==pendingPhoto)return;
    reference=result;
    brand=category=season=advice=attribute=sort='';limit=12;
    photoStatus='';
  }catch(error){
    if(id===pendingPhoto)photoStatus=/[\u4e00-\u9fff]/.test(error.message)?error.message:'模型加载失败。可重试，或点击商品卡找相似款。';
  }finally{
    if(id===pendingPhoto){photoBusy=false;render();}
  }
}
function card(i){
  const f=i.pricing,c=choices[i.id]||{},kept=c.vote==='keep',skip=c.vote==='skip';
  const matches=feed.looks.filter(a=>a.brands.includes(i.brand)&&a.category===i.category);
  const hasCoverage=[...(feed.press.news||[]),...(feed.marketReports||[])].some(a=>a.brands.includes(i.brand));
  const seasonName=i.brand==='Raf Simons'?feed.collections[i.season]:'';
  const subtitle=[i.brand,i.season,seasonName].filter(Boolean).join(' · ');
  const status=({is_used:'使用过',is_gently_used:'轻微使用',is_new:'全新',is_worn:'明显使用',is_very_worn:'明显使用'})[i.condition]||'成色待核实';
  return `<article data-id="${i.id}">
    <button class="photo" data-price="${i.id}" aria-label="查看估价 · ${esc(i.name)}"><span>查看估价 ↗</span>${i.image?`<img loading="lazy" src="${esc(i.image)}" alt="${esc(i.title)}" referrerpolicy="no-referrer">`:''}${badge(i)}<span class="card-label">${esc([i.season,i.size].filter(Boolean).join(" / ")||i.category)}</span></button>
    <div class="row card-head"><b title="${esc(subtitle)}">${esc(i.brand)}</b><span class="tag ${f.tone}">${esc(f.advice)}</span></div>
    <h2><a title="${esc(i.title)}" href="${link(i.id)}" target="_blank" rel="noopener noreferrer">${esc(i.name)} ↗</a></h2>
    <div class="row asking"><strong>${usd(i.amount)}</strong><small>${status}</small></div>
    <div class="estimate">同类预测 <b>${usd(f.price)}</b>${f.gap!=null?`<span>挂价 ${f.gap>0?'+':''}${f.gap}%</span>`:''}</div>
    <div class="quick"><button data-price="${i.id}">估价依据 →</button><button data-ai="${i.id}">AI 研判</button><button data-shop="${i.id}">跨站比价</button></div>
    ${i.similarity!=null?`<small>视觉相似度 ${i.similarity.toFixed(2)}</small>`:''}
    <details class="extra" ${comparing===i.id?'open':''}><summary>款式笔记与成交明细</summary>
    <small>${esc(subtitle)} · ${esc(i.size||'尺码未知')} · ${date(i.observed)}</small>
    <div class="features">
    ${(i.attrs||[]).slice(0,4).map(id=>`<span title="卖家标题匹配 · Fashionpedia #${id}">${esc(feed.attrs[id])}</span>`).join('')}</div>
    <section><div class="row"><span>同类成交预测 <b>${usd(f.price)}</b></span><span class="tag ${f.tone}">${esc(f.advice)}</span></div>
      ${f.price==null?'':`<p>常见成交 ${Fx.price(f.low,'USD',f.high)}${f.gap!=null?' · 挂价'+(f.gap===0?'持平':(f.gap>0?'高 ':'低 ')+Math.abs(f.gap)+'%'):''}${f.trend!=null?' · 半年环比 '+(f.trend>0?'+':'')+f.trend+'%':''}</p>`}
      <div>${f.advice==='建议议价'?`可从 ${usd(f.price)} 谈起，先核实版本和成色。`:esc(f.reason)}</div>
      ${evidence(i)}
      ${compare(i)}
    </section>
    ${i.note?`<p class="note">${esc(i.note)}</p>`:''}
    <div class="related">
    <button class="watch-add" data-track-title="${esc(i.title)}">＋ 监控此款</button>
    ${i.vector?`<button class="similar" data-similar="${i.id}">找相似款 ↗</button>`:''}
    ${matches.length?`<button data-looks="${esc(i.brand)}" data-type="${esc(i.category)}">同类造型 · ${matches.length} →</button>`:''}
    ${hasCoverage?`<button data-coverage="${esc(i.brand)}">品牌资讯 →</button>`:''}
    </div>
    </details>
    ${skip?'':Shops.automatic(Shops.phraseFor(i),Fx.toYuan(i.amount,'USD'))}
    <div class="buttons"><button data-vote="${kept?'new':'keep'}">${kept?'取消留意':'♡ 留意'}</button><button data-vote="${skip?'new':'skip'}">${skip?'放回待看':'跳过'}</button></div>
    ${kept?`<label class="target">目标价 USD <input type="number" min="1" step="1" placeholder="未设定" value="${esc(c.target||'')}"><output>${Fx.approx(c.target)}</output></label>`:''}</article>`;
}
let mode='',newsType='',keyword='',lookCategory='',piece='';
function masthead(title){
  return `<h1 class="wordmark"><button data-home aria-label="ARCHIVE · 返回选品台">ARCHIVE<span class="dot">.</span></button></h1>`;
}
function nav(){
  return Research.navigation();
}
function lookImage(r,index){
  if(mode!=='looks'||!r.image)return '';
  return `<figure>
    <button class="look-photo" aria-expanded="false" aria-label="查看完整照片和购买建议 · ${esc(r.alt)}">
      <img loading="${index<4?'eager':'lazy'}" alt="${esc(r.alt)}" src="${esc(r.image)}" referrerpolicy="no-referrer" decoding="async">
      <span aria-hidden="true">＋ 看单品</span>
    </button>
    <figcaption><a href="${esc(r.imageSource||r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.credit)}</a>
      <a class="original" href="${esc(r.image)}" target="_blank" rel="noopener noreferrer">原图 ↗</a></figcaption>
  </figure>`;
}
function toggleLook(btn){
  const card=btn.closest('.look');
  const grid=card.parentElement;
  const expanded=!card.classList.contains('expanded');
  // Reserve this row for the full image, even when the click was in column 2–4.
  const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const row=Math.floor([...grid.children].indexOf(card)/columns)+1;
  const previous=grid.querySelector('.expanded');
  function setView(item,open){
    const button=item.querySelector('.look-photo');
    item.classList.toggle('expanded',open);
    item.style.gridRow=open?String(row):'';
    const template=item.querySelector('template');
    if(open){
      template.after(template.content.cloneNode(true));
      Shops.setup(item.querySelector('.deal-panel'));
    }
    else item.querySelector('.deal-panel')?.remove();
    if(!button)return;
    button.setAttribute('aria-expanded',String(open));
    button.setAttribute('aria-label',(open?'收起照片':'查看完整照片和购买建议')+' · '+button.querySelector('img').alt);
    button.querySelector('span').textContent=open?'－ 收起':'＋ 看单品';
  }
  if(previous)setView(previous,false);
  if(expanded)setView(card,true);
  card.scrollIntoView({block:'start'});
}
function article(r){
  const matches=feed.cards.filter(i=>r.brands.includes(i.brand));
  const same=matches.filter(i=>i.category===r.category);
  const all=matches[0]?.brand;
  const lookup=same.length?same[0].brand:all;
  const action=lookup?`<button data-match="${esc(lookup)}" data-cat="${same.length?esc(r.category):''}">看 ${esc(lookup)} ${same.length?esc(r.category):'其他款'} · ${same.length||matches.length} →</button>`:'';
  return `<article class="story">
    <div class="brand">${esc(r.kind)} ${r.brands.length?' · '+esc(r.brands.join(' / ')):''}</div>
    <h2><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title)} ↗</a></h2>
    <small>${esc(r.source)} · ${esc(r.date)}${r.channel?.startsWith('GNews')?' · GNews':r.channel?.startsWith('RSSHub')?' · RSSHub':''}</small>
    ${r.context?`<p>${esc(r.context)}</p>`:''}
    <div class="buttons">${action}<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">读原文 ↗</a></div></article>`;
}
function stories(){
  const info=feed.press,all=info.news||[];
  const reports=feed.marketReports||[];
  const available=[...new Set([...all,...reports].flatMap(i=>i.brands))];
  const types=[...new Set(all.map(i=>i.kind))];
  const recent=all.filter(i=>since(i.date,24*7));
  const relevant=i=>(!brand||i.brands.includes(brand))&&(!lookCategory||i.category===lookCategory)
    &&[i.title,i.source,...i.brands,i.context].join(' ').toLowerCase().includes(keyword.toLowerCase());
  const featured=newsType?[]:reports.filter(relevant);
  const list=all.filter(i=>relevant(i)&&(!newsType||newsType===i.kind));
  const times=Object.entries(info.times||{});
  const tags=feed.brands.map(b=>[b,recent.filter(i=>i.brands.includes(b)).length]).filter(r=>r[1]).sort((a,b)=>b[1]-a[1]);
  const dateInfo=times.length?date(times.map(x=>x[1]).sort().at(-1)):'暂无';
  app.innerHTML=`<header>${masthead('潮流资讯')}${nav()}</header>
    <div class="context">近 30 天新闻 · 平台报告另列 · 标题自动分类，提及品牌不代表本人穿过，也不参与价格预测</div>
    <details class="sources"><summary>订阅来源与状态 · 最近读取 ${dateInfo} 北京时间 ${info.failed?.length?' · 部分延迟':''}</summary>
      ${times.map(([name,t])=>`<p>${esc(name)} · ${date(t)}${info.fallback?.includes(name)?' · 使用 Google News RSS 备用源':''}</p>`).join('')}
      ${info.failed?.length?'更新失败 · '+esc(info.failed.join(' / ')):''}</details>
    ${tags.length?`<div class="mentions"><small>近 7 天样本标题提及</small>${tags.map(([b,n])=>`<button data-topic="${esc(b)}">${esc(b)} <b>${n}</b></button>`).join('')}</div>`:''}
    <div class="toolbar"><b>${list.length} 条资讯</b>${lookCategory?`<button data-reset>清除筛选 · ${esc(lookCategory)} ×</button>`:''}<div class="selectors">
      <select id="topic" aria-label="资讯品牌">${option('',brand,'全部品牌')}${available.map(v=>option(v,brand)).join('')}</select>
      <select id="kind" aria-label="资讯类型">${option('',newsType,'全部类型')}${types.map(v=>option(v,newsType)).join('')}</select>
      <form id="query"><input type="search" aria-label="搜索资讯" value="${esc(keyword)}" placeholder="搜索人物、来源或单品"><button>搜索</button></form>
    </div></div>
    ${featured.length?`<details class="reports" ${brand||keyword?'open':''}><summary>平台报告 · eBay 2026 秋冬 · ${featured.length} 条摘记</summary>
      <div class="grid stories">${featured.map(article).join('')}</div></details>`:''}
    <div class="grid stories">${list.slice(0,limit).map(article).join('')}</div>
    ${list.length>limit?'<button id="more">查看更多</button>':''}
    ${list.length||featured.length?'':'<div class="empty">没有匹配记录。<button data-reset>清空筛选</button></div>'}`;
}
app.addEventListener('submit',e=>{
  e.preventDefault();
  if(Research.submit(e.target))return;
  if(e.target.id==='piece-search'){
    piece=e.target.elements.piece.value.trim();
    if(piece)tab='all';
    limit=12;render();return;
  }
  keyword=e.target.querySelector('input').value.trim();
  limit=12;render();
});

function render(){
  if(Research.active(mode))return Research.page();
  if(mode==='looks')return Looks.page();
  if(mode==='shops'){
    app.innerHTML=Shops.page();
    Shops.setup(app.querySelector('.shop-compare'));
    return;
  }
  const visual=mode==='visual';
  if(mode!=='market'&&!visual)return stories();

  const active=new Map(feed.cards.map(i=>[i.id,i]));
  const sold=new Set(feed.sold);
  const watched=Object.entries(choices).filter(([,v])=>v.vote==='keep');
  const alerts=[];
  for(const [id,c] of watched){
    const i=active.get(id);
    if(!i||i.amount<c.price||i.amount<=c.target||since(i.drop,48)){
      const event=!i?(sold.has(id)?'已售':'暂未搜到，状态待确认'):i.amount<=c.target?'已到目标价':`原价 ${usd(i.was??c.price)}`;
      alerts.push(`<div><a href="${link(id)}" target="_blank" rel="noopener noreferrer">${esc(c.title)} ↗</a> · ${event} ${i?usd(i.amount):`<button data-forget="${esc(id)}">取消留意</button>`}</div>`);
    }
  }
  const selected=feed.cards.filter(i=>(!brand||i.brand===brand));
  const categories=[...new Set(selected.map(i=>i.category))];
  const seasons=[...new Set(selected.map(i=>i.season).filter(Boolean))].sort((a,b)=>((+a.slice(-2)+10)%100)-((+b.slice(-2)+10)%100));
  if(!categories.includes(category))category='';
  if(!seasons.includes(season))season='';
  const scores={};
  for(const c of Object.values(choices))scores[c.group]=(scores[c.group]||0)+(c.vote==='keep'?1:-1);
  const labels=[...new Set(selected.flatMap(i=>i.attrs||[]))];
  if(!labels.includes(Number(attribute)))attribute='';
  const words=visual?[]:piece.toLowerCase().split(/\s+/).filter(Boolean);
  const filtered=selected.filter(i=>words.every(w=>[i.name,i.brand,i.category,i.season,i.title,i.id].join(' ').toLowerCase().includes(w))&&(!attribute||i.attrs.includes(Number(attribute)))&&(!category||category===i.category)&&(!season||season===i.season)&&(!advice||advice===i.pricing.tone));
  const live=filtered.filter(i=>choices[i.id]?.vote!=='skip');
  const taste=Vision.preference(feed.cards,choices);
  const seenCovers=new Set(feed.cards.filter(i=>choices[i.id]?.vote).map(i=>i.vector));
  const unseen=live.filter(i=>{
    if(!i.vector||seenCovers.has(i.vector))return false;
    seenCovers.add(i.vector);
    return true;
  });
  const tabs={
    ...(taste?{taste:['猜你喜欢',unseen]}:{}),
    picks:['看图精选',live.filter(i=>i.note)],
    all:['全部挂牌',live],
    recent:['24h 新发现',live.filter(i=>since(i.first,24))],
    drops:['48h 降价',live.filter(i=>since(i.drop,48))],
    buy:['可考虑购买',live.filter(i=>i.pricing.tone==='buy')],
    keep:['已留意',live.filter(i=>choices[i.id]?.vote==='keep')],
    skip:['已跳过',filtered.filter(i=>choices[i.id]?.vote==='skip')]
  };
  if(!tabs[tab])tab='picks';
  if(tab==='picks'&&!tabs.picks[1].length&&live.length)tab='all';
  const group=visual?(reference?Vision.rank(live,reference):live.filter(i=>i.vector)):tabs[tab][1];
  const score=i=>scores[i.brand+' '+i.category]||0;
  if(sort==='asc'||sort==='desc')group.sort((a,b)=>(a.amount-b.amount)*(sort==='asc'?1:-1));
  else if(!visual&&tab==='taste'){
    const mentions=new Map(feed.brands.map(b=>[b,feed.press.news.filter(n=>n.brands.includes(b)&&since(n.date,168)).length]));
    const affinity=new Map(group.map(i=>[i.id,taste(i)+(i.pricing.tone==='buy'?0.025:0)+0.002*Math.min(5,mentions.get(i.brand)||0)]));
    group.sort((a,b)=>affinity.get(b.id)-affinity.get(a.id));
  }
  else if(!visual&&(tab==='recent'||tab==='drops'))group.sort((a,b)=>Date.parse(b[tab==='recent'?'first':'drop'])-Date.parse(a[tab==='recent'?'first':'drop']));
  else if(!visual)group.sort((a,b)=>score(b)-score(a));
  app.innerHTML=`<header>${masthead()}${nav()}</header>
    ${alerts.length?`<details class="alerts" open><summary>关注动态 · ${alerts.length}</summary>${alerts.join('')}</details>`:''}
    ${visual?searchPanel():!brand&&tab==='picks'&&!category&&!advice&&!attribute&&!season&&!piece?Research.cover(live):''}
    <nav>${['',...feed.brands].map(v=>`<button data-brand="${esc(v)}" class="${brand===v?'selected':''}">${esc(v||'全部品牌')} <small>${feed.cards.filter(i=>!v||i.brand===v).length}</small></button>`).join('')}</nav>
    <div class="toolbar"><div class="tabs">${visual?`<strong>${group.length} 件${reference?'按相似度检索':'可作参考'}</strong>`:Object.entries(tabs).map(([v,[t,items]])=>`<button data-tab="${v}" class="${tab===v?'selected':''}">${t} <small>${items.length}</small></button>`).join('')}</div>
    ${visual?'':`<form id="piece-search"><input type="search" name="piece" aria-label="选品搜索" placeholder="找款式、品牌、编号" value="${esc(piece)}"><button>搜索</button></form>`}
    <details class="refine" ${category||attribute||season||advice||sort?'open':''}><summary>筛选与排序 ＋</summary><div class="selectors">
    <select aria-label="品类" id="category">${option('',category,'全部品类')}${categories.map(v=>option(v,category)).join('')}</select>
    <select aria-label="服装细节" id="attr">${option('',attribute,'全部细节')}${labels.map(k=>option(String(k),attribute,feed.attrs[k])).join('')}</select>
    <select aria-label="季节" id="season">${option('',season,'全部季节')}${seasons.map(v=>option(v,season)).join('')}</select>
    <select aria-label="建议" id="advice">${[['','全部建议'],['buy','可考虑购买'],['wait','议价或等降价'],['neutral','需要再看']].map(([v,t])=>option(v,advice,t)).join('')}</select>
    <select aria-label="排序" id="sort">${[['',visual&&reference?'相似度优先':'推荐顺序'],['asc','挂价从低到高'],['desc','挂价从高到低']].map(([v,t])=>option(v,sort,t)).join('')}</select>
    </div></details></div>
    ${!visual&&piece?`<div class="row found"><span>“${esc(piece)}” · 当前列表 ${group.length} 件</span><button data-clear-piece>清空搜索 ×</button></div>`:''}
    ${!visual&&tab==='keep'&&group.length?`<div class="xy-batch">
      ${Shops.install()}<button data-xy-batch>批量查闲鱼 · 最多 5 件</button><small aria-live="polite"></small></div>`:''}
    <div class="grid inventory">${group.slice(0,limit).map(card).join('')}</div>
    ${group.length>limit?`<button id="more">再看 ${Math.min(12,group.length-limit)} 件</button>`:''}
    ${group.length?'':'<div class="empty">暂时没有符合条件的记录。<button id="clear">查看全部挂牌</button></div>'}
    <div class="context fineprint">${visual?'相似度仅供对比，无法鉴定同款。':tab==='taste'?'视觉偏好优先，购买建议和近 7 天品牌报道略微影响排序。':''}Grailed · 美元挂价 · 细节标签按 Fashionpedia 匹配卖家标题，真伪未核实<span>${persistent?'留意与跳过仅保存在当前浏览器，影响同类排序。':'浏览器限制存储，偏好仅限本次访问。'}</span></div>
    <details class="choice-help sources"><summary>留意和跳过怎么用？</summary>
      <p>留意后在「已留意」查看，可设美元目标价。看板更新时，降价、到价、已售或暂未搜到会出现在「关注动态」。</p>
      <p>跳过后从常规选品隐藏，在「已跳过」点「放回待看」可恢复。操作会调整同品牌同品类的排序。有图片特征的留意和跳过也会影响「猜你喜欢」。</p>
      <p>偏好保存在当前浏览器，不跨设备同步。看板内提示，不会代你下单。</p></details>
    ${Fx.note(true)}
`;
}
app.addEventListener('click',e=>{
  if(e.target.closest('.xy-auto,.xy-batch'))return;
  const btn=e.target.closest('button');
  if(!btn){
    const look=e.target.closest('.look');
    if(look&&!e.target.closest('a,.deal-panel'))toggleLook(look);
    return;
  }
  const d=btn.dataset;
  if(btn.closest('form'))return;
  if(Research.click(btn))return;
  if('clearPiece' in d||d.mode||d.match||'all' in d||btn.id==='clear')piece='';
  if(btn.matches('.look-photo,[data-deal]'))return toggleLook(btn);
  if(d.period){Looks.setPeriod(d.period);limit=12;return render();}
  if(d.offers){
    comparing=d.offers;
    const item=feed.cards.find(i=>i.id===d.offers);
    if(item)Shops.request(item.brand,item.category);
    return;
  }
  comparing='';
  if(btn.id==='fetchShop')return Shops.lookup();
  if(d.mode==='shops'||d.shop){
    const item=feed.cards.find(i=>i.id===d.shop);
    resetPhoto();mode='shops';
    Shops.open(item?.brand,item?.category,item);render();Shops.check();
    if(d.shop)app.scrollIntoView({block:'start'});
    return;
  }
  if(btn.id==='selectPhoto')return document.getElementById('photoFile').click();
  if(btn.id==='removePhoto'){startVisual();return render();}
  if(d.similar){
    startVisual(feed.cards.find(i=>i.id===d.similar));
    render();
    app.scrollIntoView({block:'start'});
    return;
  }
  if(d.mode||d.coverage||d.looks||d.match){resetPhoto();attribute=sort='';}
  if(d.mode||'reset' in d){
    Looks.setPeriod('recent');
    mode=d.mode||mode;brand=category=season=advice=newsType=keyword=lookCategory='';tab='picks';
  }
  if(d.coverage||d.looks){
    if(d.looks)Looks.setPeriod('all');
    mode=d.looks?'looks':'press';brand=d.coverage||d.looks;
    lookCategory=d.type||'';newsType=keyword='';
  }
  if(d.match||'all' in d){
    resetPhoto();attribute=sort='';
    mode='market';brand=d.match;category=d.cat;season=advice='';tab='all';
  }
  if(d.topic){brand=d.topic;newsType=keyword='';}
  if(d.vote){
    const id=btn.closest('article').dataset.id;
    const i=feed.cards.find(row=>row.id===id);
    if(d.vote==='new')delete choices[id];
    else choices[id]={vote:d.vote,price:i.amount,title:i.name,group:i.brand+' '+i.category};
    return save();
  }
  if(d.forget){delete choices[d.forget];return save();}
  if('brand' in d){brand=d.brand;category=season=advice=attribute='';tab=piece?'all':'picks';}
  if(d.tab){tab=d.tab;advice='';if(tab==='taste')sort='';}
  if(btn.id==='clear'){brand=category=season=advice=attribute='';tab='all';}
  limit=btn.id==='more'?limit+12:12;
  render();
  if(d.match||'all' in d||d.looks||d.coverage)app.scrollIntoView({block:'start'});
});
app.addEventListener('input',e=>{
  const el=e.target;
  if(Research.input(el))return;
  if(el.matches('[data-xy]'))return Shops.adjust(el);
  if(el.matches('.target input')){
    el.nextElementSibling.innerHTML=el.validity.valid?Fx.approx(el.valueAsNumber):'';
  }
});
app.addEventListener('change',e=>{
  const el=e.target;
  if(Research.change(el))return;
  if(el.matches('[data-compare]'))return Shops.choose(el);
  if(el.matches('[data-xy]')||Shops.change(el,standalone))return;
  if(el.id==='photoFile')return findPhoto(el.files[0]);
  if(el.id==='attr')attribute=el.value;
  if(el.type==='number'){
    const c=choices[el.closest('article').dataset.id];
    c.target=el.valueAsNumber>0&&el.validity.valid?el.valueAsNumber:null;
    return save();
  }
  if(el.type==='search')return;
  if(el.id==='topic'){brand=el.value;lookCategory='';}
  if(el.id==='kind')newsType=el.value;
  if(el.id==='category')category=el.value;
  if(el.id==='season')season=el.value;
  if(el.id==='sort')sort=el.value;
  if(el.id==='advice'){advice=el.value;if(tab==='buy')tab='all';}
  limit=12;render();
});
app.addEventListener('keydown',e=>{
  const expanded=e.target.closest('.look.expanded');
  if(e.key==='Escape'&&expanded)toggleLook(expanded);
});
app.addEventListener('error',e=>{
  if(e.target.tagName!=='IMG')return;
  e.target.hidden=true;
  const photo=e.target.closest('.look-photo');
  if(photo){
    const source=photo.nextElementSibling.querySelector('a');
    const fallback=document.createElement('a');
    fallback.className='look-missing';
    fallback.href=source.href;
    fallback.target='_blank';
    fallback.rel='noopener noreferrer';
    fallback.textContent='图片暂不可用，去来源页查看 ↗';
    photo.nextElementSibling.querySelector('.original').hidden=true;
    photo.replaceWith(fallback);
  }
},true);
window.addEventListener('message',e=>{
  if(e.source!==window.parent||e.data?.type!=='streamlit:render')return;
  const {payload,status}=e.data.args;
  const initial=!mode;
  if(initial)mode=Research.route(e.data.args.view,e.data.args.item);
  if(lastPayload===payload&&status===statusText&&!comparing)return;
  feed=JSON.parse(payload);lastPayload=payload;statusText=status;Vision.refresh(feed.cards);
  Research.receive(feed.aiReport);
  Fx.select(feed.fx);
  if(initial&&!feed.fx)Fx.fallback().then(updated=>{if(updated)render();});
  Shops.receive(feed.quotes);
  if(initial&&mode==='shops')Shops.open();
  render();
  if(mode==='shops'&&(initial||!feed.quotes))Shops.check();
});
const standalone=window.parent===window;
if(standalone){
  const preview=()=>{app.innerHTML=Shops.page(true);Shops.setup(app.querySelector('.shop-compare'));};
  preview();
  Fx.fallback().then(updated=>{if(updated)preview();});
}else{
  new ResizeObserver(()=>send('setFrameHeight',{height:Math.max(380,Math.ceil(app.getBoundingClientRect().height)+4)})).observe(app);
  send('componentReady',{apiVersion:1});
}
const intro=document.getElementById('intro');
function finishIntro(){
  intro.remove();
  document.body.classList.add('entered');
}
if(matchMedia('(prefers-reduced-motion: reduce)').matches)finishIntro();
else{
  intro.addEventListener('animationend',e=>{if(e.target===intro)finishIntro();});
  setTimeout(finishIntro,1400);
}
