'use strict';
// One selected listing across discovery, pricing and the optional model report.
const Research=(()=>{
  const labels={market:'选品台',rank:'行情排行',price:'单品估价',ai:'AI 研判',shops:'跨站比价',watch:'闲鱼监控',visual:'以图找款',looks:'名人上身',press:'潮流资讯',lab:'数据实验室'};
  const names={baseline:'同类中位数',rules:'款式分层匹配',neighbors:'文本近邻检索'};
  const questions={value:'现在值得买吗？',verify:'要核对哪些细节？',message:'怎么和卖家谈价？'};
  const out='target="_blank" rel="noopener noreferrer"';
  const active=m=>['rank','price','ai','lab','watch'].includes(m);
  function route(v,id){
    if(typeof id==='string' && /^\d+$/.test(id))selected=id;
    const aliases={selection:'rank',prediction:'price',analysis:'ai'};
    return Object.hasOwn(labels,v)?v:Object.hasOwn(aliases,v)?aliases[v]:'market';
  }
  const header=()=>`<header>${masthead()}${navigation()}</header>`;
  const title=(en,cn,right='')=>`<div class="page-title"><div><div class="kicker">${en}</div><h2>${cn}</h2></div>${right}</div>`;
  const picture=i=>i.image?`<img src="${esc(i.image)}" alt="${esc(i.name)}" referrerpolicy="no-referrer">`:'<small>暂无图片</small>';
  const count=n=>Number(n||0).toLocaleString('en-US');
  const stamp=()=>Object.values(feed.sources).sort().at(-1);
  const end=()=>feed.benchmark?.end||stamp().slice(0,10);
  const age=d=>Math.round((Date.parse(end())-Date.parse(d))/86400000);
  const recent=(d,n)=>age(d)>=0&&age(d)<n;
  const sold=()=>Object.values(feed.sales||{});
  const keyFor=i=>i.brand+'|'+i.category;
  const med=a=>{
    if(!a.length)return null;
    const v=a.slice().sort((x,y)=>x-y),mid=Math.floor(v.length/2);
    return v.length%2?v[mid]:(v[mid-1]+v[mid])/2;
  };
  const amount=n=>n==null?'—':usd(n);
  const method=f=>f.method==='neighbors'?'近三年同类成交，按标题相似度、季节、成色、尺码和时间取至多 15 笔，用加权中位数估价。':'近三年同品牌同品类成交，优先匹配款式、季节和成色，用最近至多 30 笔的中位数估价。';
  let selected='',origin='',backId='',feature=0,days=90,designer='',order='volume',query='',pageSize=8,inspect='';
  let pending=0,question='value',timer;
  const replies=new Map(),costs=new Map();
  function navigation(){
    const stale=statusText||!since(stamp(),95/60);
    return `<div class="modes" role="navigation" aria-label="看板">${Object.entries(labels).map(([v,t])=>
      `<button ${mode===v?'aria-current="page" class="selected"':''} data-mode="${v}">${t}</button>`).join('')}</div>
      <button class="sync ${stale?'late':''}" data-inspect title="${esc(statusText||'查看数据来源与最近采集时间')}">
      <i></i>${stale?'快照':'采集'} ${date(stamp()).slice(-5)} ↗</button>
      ${statusText?`<div class="delay">${esc(statusText)} · ${date(stamp())} 北京时间</div>`:''}`;
  }
  function picks(list){
    const curated=list.filter(i=>i.image&&i.note&&choices[i.id]?.vote!=='skip');
    const ids=['115310963','110247047','112407061','91256236','115306653','111428799'];
    const order=i=>ids.includes(i.id)?ids.indexOf(i.id):100;
    return curated.sort((a,b)=>order(a)-order(b)).slice(0,6);
  }
  function activity(rows,span=180){
    const n=18,step=span/n,bins=Array(n).fill(0);
    for(const s of rows)if(recent(s[2],span))bins[n-1-Math.floor(age(s[2])/step)]++;
    const peak=Math.max(1,...bins);
    return `<svg class="bars" viewBox="0 0 360 84" preserveAspectRatio="none" role="img" aria-label="每 ${step} 天成交笔数，从早到晚 ${bins.join('、')}">
      ${[1,27,54,83].map(y=>`<path d="M0 ${y}H360" stroke="currentColor" stroke-dasharray="2,3" opacity=".25"/>`).join('')}
      ${bins.map((num,j)=>`<rect x="${1+j*20}" y="${83-78*num/peak}" width="14" height="${78*num/peak}" rx="1" fill="${j===n-1?'#d0f598':'currentColor'}"><title>${(n-j)*step-1} 至 ${(n-j-1)*step} 天前 · ${num} 笔成交</title></rect>`).join('')}</svg>`;
  }
  function cover(list){
    const group=picks(list);
    if(!group.length)return '';
    const pos=feature%group.length,i=group[pos],f=i.pricing,all=sold(),total=all.filter(r=>recent(r[2],180)).length;
    return `<div class="spread">
      <button class="cover-img" data-price="${i.id}" aria-label="${esc(i.name)} · 查看估价">${picture(i)}</button>
      <div class="cover-copy">
        <div class="row"><div class="kicker">THE EDIT &nbsp; / &nbsp; ${String(pos+1).padStart(2,'0')} — ${String(group.length).padStart(2,'0')}</div>
        <div class="turn"><button data-turn="-1" aria-label="上一件">←</button><button data-turn="1" aria-label="下一件">→</button></div></div>
        <h2>${esc(i.brand)}</h2><div class="headline">${esc([i.season,i.name].filter(Boolean).join('　'))}</div>
        <p>${esc(i.note)}</p>
        <div class="row cover-price"><div><b>${usd(i.amount)}</b><small>预测 ${amount(f.price)} · ${esc(f.advice)}</small></div>
        <button class="solid" data-price="${i.id}">查看估价 &nbsp; ↗</button></div>
      </div>
      <div class="pulse"><div class="row"><span class="kicker">MARKET PULSE</span><button data-ranking>行情排行 &nbsp; ↗</button></div>
        <div class="volume"><b>${count(total)}</b> 笔成交 <small>近 180 天</small></div>
        ${activity(all)}
        <div class="row scale"><span>180 天前</span><span>每 10 天</span><span>${end().replaceAll('-','.')}</span></div>
        <div class="row pulse-foot"><span>Grailed · ${feed.brands.length} 个品牌</span><span>${count(feed.cards.length)} 件在售</span></div>
      </div></div>`;
  }
  function rankings(){
    const groups=new Map();
    function entry(b,c){
      const key=b+'|'+c;
      if(!groups.has(key))groups.set(key,{b,c,items:[],volume:0,prices:[],active:0,below:0});
      return groups.get(key);
    }
    for(const i of feed.cards){
      const g=entry(i.brand,i.category);
      g.items.push(i);g.active++;
      if(i.pricing.quality==='可比样本'&&i.amount<=i.pricing.price)g.below++;
    }
    for(const [,price,day,,b,c] of sold()){
      if(!b||!recent(day,days))continue;
      const g=entry(b,c);g.volume++;g.prices.push(price);
    }
    const list=[...groups.values()].filter(g=>!designer||designer===g.b).sort((a,b)=>b[order]-a[order]||b.volume-a.volume||b.active-a.active);
    const top=Math.max(1,...list.map(g=>g.volume));
    const rows=list.map((g,j)=>{
      const i=g.items.find(i=>i.image)||g.items[0];
      const match=`data-match="${esc(g.b)}" data-cat="${esc(g.c)}"`;
      return `<div class="rank-line"><span class="ordinal">${String(j+1).padStart(2,'0')}</span>
        <button class="identity" ${match} ${!i?'disabled':''}>${i?picture(i):''}<span>${esc(g.b)}<small>${esc(g.c)}</small></span></button>
        <div class="quantity"><b>${g.volume}</b><i style="width:${g.volume/top*70}%"></i></div>
        <div>${amount(g.prices.length>=3?med(g.prices):null)}</div>
        <div>${amount(med(g.items.map(x=>x.amount)))}</div><span>${g.active}</span><span>${g.below}</span>
        <div>${i?`<button ${match}>看单品 ↗</button>`:'—'}</div></div>`;
    }).join('');
    return title('MARKET INDEX','行情排行',`<div class="switches">
        <select aria-label="排行品牌" id="designer">${['',...feed.brands].map(v=>option(v,designer,v||'全部品牌')).join('')}</select>
        <select aria-label="排行指标" id="order">${Object.entries({volume:'按成交量',active:'按在售量',below:'按低于估价件数'}).map(([v,t])=>option(v,order,t)).join('')}</select>
        ${[30,90,180].map(n=>`<button class="${n===days?'selected':''}" data-days="${n}">${n} 天</button>`).join('')}</div>`)+
      `<p class="sub">Grailed 样本 · 截至 ${end()}，按品牌和品类汇总。近 ${days} 天成交不足 3 笔时隐藏成交中位数。低于估价含持平，仅统计可比样本充足的在售商品。</p>
      <div class="scroll"><div class="rank-table"><div class="rank-line colhead"><span>#</span><span>品牌 / 品类</span><span>近 ${days} 天成交</span><span>成交中位数</span><span>当前挂价中位数</span><span>在售</span><span>低于估价</span><span></span></div>${rows}</div></div>${Fx.note()}`;
  }
  function current(){
    return feed.cards.find(i=>i.id===selected)||feed.cards.find(i=>choices[i.id]?.vote==='keep')||
      picks(feed.cards)[feature%Math.max(1,picks(feed.cards).length)]||feed.cards.find(i=>choices[i.id]?.vote!=='skip')||feed.cards[0];
  }
  function search(){
    const tokens=query.toLowerCase().split(/\s+/);
    const items=query?feed.cards.filter(i=>tokens.every(t=>[i.id,i.brand,i.season,i.title,i.name,i.category].join(' ').toLowerCase().includes(t))):[];
    return `<div class="find-row"><button data-back>← ${labels[origin]||'选品台'}</button>
      <form id="find"><input aria-label="搜索在售商品" type="search" placeholder="搜索品牌、季节、款式或编号" value="${esc(query)}"><button>查找</button></form>
      <div class="turn"><button data-step="-1" aria-label="上一件">←</button><button data-step="1" aria-label="下一件">→</button></div></div>
      ${query?`<div class="search-list"><div class="row"><b>找到 ${items.length} 件在售商品</b><button data-dismiss>收起 ×</button></div>
        ${items.slice(0,pageSize).map(i=>`<button data-result="${i.id}">${picture(i)}<span>${esc(i.brand)} · ${esc(i.name)}</span><b>${usd(i.amount)}</b></button>`).join('')}
        ${items.length>pageSize?'<button data-next>更多结果 ↓</button>':''}</div>`:''}`;
  }
  function itemPanel(i){
    const kept=choices[i.id]?.vote==='keep';
    return `<article class="specimen" data-id="${i.id}"><a class="big-image" href="${link(i.id)}" ${out}>${picture(i)}<span>Grailed 原图 ↗</span></a>
      <div class="item-actions"><button data-vote="${kept?'new':'keep'}">${kept?'取消留意':'♡ 留意'}</button>
      ${i.vector?`<button data-similar="${i.id}">找相似款</button>`:''}
      <button data-shop="${i.id}">跨站比价 ↗</button>
      <button class="watch-add" data-track-title="${esc(i.title)}">＋ 监控此款</button></div>
      <small>Grailed #${i.id}　·　${date(i.observed)} 北京时间</small></article>`;
  }
  function calculate(i){
    const {bid,fee}=costs.get(i.id)||{bid:i.amount,fee:0};
    if(!(bid>0&&fee>=0))return '请输入有效金额';
    const cny=Fx.toYuan(bid,'USD'),ref=Fx.toYuan(i.pricing.price,'USD');
    if(!cny)return '当前缺少可用汇率';
    const sum=Math.round(cny+fee);
    return `预计到手 <b>¥${count(sum)}</b> ${ref?`· ${sum===ref?'与同类估价持平':(sum>ref?'比同类估价高':'比同类估价低')+' ¥'+count(Math.abs(sum-ref))}`:''}`;
  }
  function estimator(i){
    const f=i.pricing,{bid,fee}=costs.get(i.id)||{bid:i.amount,fee:0};
    const comp=f.ids.map(id=>[id,feed.sales[id]]).filter(r=>r[1]);
    const quartiles=f.price==null?'':`<p>中间 50% 的成交 &nbsp; ${Fx.price(f.low,'USD',f.high)}</p>`;
    return `<div class="brief"><div class="row"><b>${esc(f.advice)}</b><span>${esc(f.quality||'')} · ${f.count} 笔</span></div>
       ${esc(f.reason)}${quartiles}</div>
       <div class="section-head"><b>到手价试算</b><small>仅本次浏览</small></div>
       <div class="calculator"><label>拟出价 · USD<input id="bid" type="number" min=".01" step=".01" value="${bid}"></label>
       <label>运费及税费 · CNY<input id="fee" type="number" min="0" step=".01" value="${fee}"></label>
       <output id="cost">${calculate(i)}</output></div>
       <div class="section-head"><b>估价依据</b><button data-inspect>回测结果 ↗</button></div>
       <p class="sub">${esc(f.scope)} · ${method(f)}${i.error==null?' 该品类可回测样本不足 10 条。':` 该品类近 180 天回测误差中位数为 ${i.error}%。`}</p>
       <div class="receipts">${comp.map(([id,r])=>`<a href="${link(id)}" ${out}>
       <span>${esc(r[2])}<small>尺码 ${esc(r[3]||'未知')}</small></span><span>${esc(r[0])} ↗</span><b>${usd(r[1])}</b></a>`).join('')||'<p>暂无足够的同类成交记录。</p>'}</div>`;
  }
  function reasoning(i){
    const f=i.pricing,report=replies.get(i.id+'|'+question);
    const stories=(feed.press.news||[]).filter(n=>n.brands.includes(i.brand)).slice(0,2);
    const looks=feed.looks.filter(r=>r.brands.includes(i.brand)&&r.category===i.category);
    const answer=report&&report.observed===i.observed?(report.error?'暂时无法生成，请稍后再试。':report.text):'';
    return `<div class="section-head"><b>买手笔记</b><small>基于成交规则与编辑标注</small></div>
      <div class="reason"><b>01 &nbsp; ${esc(f.advice)}</b><p>${esc(f.reason)}${f.price!=null?` ${esc(f.scope)}有 ${f.count} 笔，价格中间区间为 ${Fx.price(f.low,'USD',f.high)}。`:''}</p>
      <b>02 &nbsp; 核实版本与成色</b><p>${esc(i.note||'向卖家索取水洗标、货号和磨损部位近照，对照原版资料。')} 标注尺码 ${esc(i.size||'未知')}，下单前核对平铺实测尺寸。</p>
      <b>03 &nbsp; 风格线索</b><p>${looks.length?`<button data-looks="${esc(i.brand)}" data-type="${esc(i.category)}">看 ${looks.length} 条同类造型 ↗</button>`:'暂无同品牌同类造型。'}
      ${stories.map(n=>`<a href="${esc(n.url)}" ${out}>${esc(n.title)} ↗</a>`).join('')}</p></div>
      <div class="section-head"><b>AI 追问</b><small>${feed.aiEnabled?'DeepSeek · 点击后生成':'未配置服务端密钥'}</small></div>
      ${feed.aiEnabled?`<div class="switches">${Object.entries(questions).map(([k,v])=>`<button data-request="${k}" ${pending?'disabled':''} class="${question===k?'selected':''}">${v}</button>`).join('')}</div>
      <p class="answer" role="status">${pending?'正在分析公开商品与成交摘要…':esc(answer)||'只发送此商品的公开资料与估价摘要。回复供参考，不能鉴定真伪。'}</p>`:
      '<p class="sub">当前展示规则分析。AI 追问暂未启用，可以先查看逐笔成交和同类造型。</p>'}`;
  }
  function desk(){
    const missing=selected&&!feed.cards.some(row=>row.id===selected);
    const i=current();
    if(missing)return search()+'<p class="brief">这件商品已不在当前快照中。请搜索其他单品，或使用上方箭头切换。</p>';
    if(!i)return '<p>暂无可供分析的商品。</p>';
    selected=i.id;
    const f=i.pricing;
    return search()+`<div class="desk">${itemPanel(i)}
      <div class="dossier"><div class="kicker">${esc([i.brand,i.season,i.category,i.size].filter(Boolean).join('　 / 　'))}</div>
      <h2>${esc(i.name)}</h2><p class="sub">${esc(i.title)}</p>
      <div class="money"><div>Grailed 挂价<b>${usd(i.amount)}</b></div><div>同类成交预测<b>${amount(f.price)}</b></div>
      <div>挂价偏差<b>${f.gap==null?'—':(f.gap>0?'+':'')+f.gap+'%'}</b></div></div>
      <div class="lens"><button data-price="${i.id}" class="${mode==='price'?'selected':''}">价格预测</button>
      <button data-ai="${i.id}" class="${mode==='ai'?'selected':''}">AI 研判</button></div>
      ${mode==='price'?estimator(i):reasoning(i)}</div></div>${Fx.note(true)}`;
  }
  function lab(){
    const b=feed.benchmark,q=feed.quality;
    if(!b||!q)return '<p>此版本暂无回测数据。</p>';
    const groups=Object.entries(feed.validation).sort((a,b)=>b[1].tested-a[1].tested);
    if(!feed.validation[inspect])inspect=groups[0]?.[0]||'';
    const sample=feed.validation[inspect];
    const metrics=Object.entries(names).map(([k,label])=>{
      const v=b.valid.metrics[k],t=b.test.metrics[k];
      return `<div class="metric-line ${k===b.chosen?'in-use':''}"><div>${label} ${k===b.chosen?'<mark>使用中</mark>':''}</div>
        <span>${v?v.mdape+'%':'—'}</span><span>${amount(v?.mae)}</span>
        <span>${t?t.mdape+'%':'—'}</span><span>${amount(t?.mae)}</span></div>`;
    }).join('');
    const coverage=b.test.total?Math.round(1000*b.test.tested/b.test.total)/10+'%':'—';
    const data=[['原始搜索结果',q.raw,Object.keys(q.inputs).length+' 组 Grailed 查询'],['清洗后记录',q.normalized,'品类校验与跨查询去重'],['保留成交',q.sold,'四年内 · 含历史留存 '+q.retained+' 笔'],['在售单品',q.active,count(q.priced)+' 件可估价']];
    return title('DATA LAB','数据实验室',`<span class="asof">Grailed &nbsp; / &nbsp; ${end()} UTC</span>`)+
      `<div class="flow">${data.map(([label,num,note],j)=>`<div><span class="kicker">0${j+1}　${label}</span><b>${count(num)}</b><small>${note}</small></div>`).join('')}</div>
      <div class="section-head"><b>时间回测</b><span>同一批可估价样本 · 误差越低越好</span></div>
      <div class="periods"><div>模型初选 &nbsp; / &nbsp; ${b.start} 之后至 ${b.split}<b>${b.valid.tested} / ${b.valid.total} 笔</b></div>
      <div>上线复核 &nbsp; / &nbsp; ${b.split} 之后至 ${b.end}<b>${b.test.tested} / ${b.test.total} 笔 · 覆盖 ${coverage}</b></div></div>
      <div class="scroll"><div class="metrics"><div class="metric-line colhead"><span>估价策略</span><span>初选 MdAPE</span><span>初选 MAE</span><span>复核 MdAPE</span><span>复核 MAE</span></div>${metrics}</div></div>
      <p class="sub">MdAPE 是绝对百分比误差的中位数，MAE 是平均绝对误差。每笔只检索成交日前的样本，排除同图和自身。每期至少 30 笔且文本近邻在复核期两项误差都胜过其他方法，才替换款式匹配。${b.nominee!==b.chosen?'文本近邻通过了初选，复核未通过。':''}这两段历史都参与决策，实际表现还需跟踪新成交。</p>
      <div class="section-head"><b>逐笔复盘</b>${sample?`<select id="inspect" aria-label="复盘品类">${groups.map(([k,v])=>option(k,inspect,k.replace('|',' · ')+' ｜ '+v.tested+' 笔')).join('')}</select>`:''}</div>
      ${sample?`<div class="trace"><div><div class="kicker">${names[b.chosen]}　 /　 MdAPE</div><strong>${sample.mdape==null?'样本不足':sample.mdape+'%'}</strong><div>${sample.tested} 笔 · 按成交日排列</div>
      <small>● 实际成交　○ 预测价格</small></div>${plot(sample.replay)}</div>`:'<p>暂无可复盘样本。</p>'}
      <div class="section-head"><b>新成交跟踪</b><small>近 180 天 · 按挂牌 ID</small></div>
      <div class="forward"><span>已锁定估价 <b>${count(b.forward?.frozen)}</b></span><span>后续确认售出 <b>${count(b.forward?.resolved)}</b></span>
      <span>MdAPE　<b>${b.forward?.mdape==null?'不足 10 笔':b.forward.mdape+'%'}</b></span>
      <span>MAE　<b>${amount(b.forward?.mae)}</b></span></div>
      <p class="sub">每个挂牌在跟踪期内只记首次估价，之后不随改价重写。只核对估价日之后明确售出的同一挂牌。同日售出、暂未搜到或仍在售均不计入误差。</p>
      <div class="section-head"><b>数据来源与采集状态</b><small>北京时间 · 计划每 30 分钟采集</small></div>
      <div class="inputs">${Object.entries(q.inputs).map(([name,s])=>`<div><b>${esc(name)}</b><span>${s.raw} → ${s.kept} 条</span>
      <small>${feed.failed.includes(name)?'沿用上次 · ':''}${date(feed.sources[name])}</small></div>`).join('')}</div>
      <p class="sub">来源行展示单组清洗前后数量，合并时还会去重。失去搜索曝光不会记为成交。仅限平台可检索的样本，历史记录存在检索偏差。外站挂价、资讯和名人造型均不计入成交估价。</p>${Fx.note(true)}`;
  }
  function plot(rows){
    const max=Math.max(1,...rows.flatMap(r=>r.slice(1)));
    const y=n=>135-125*n/max;
    return `<svg viewBox="0 0 650 150" role="img" aria-label="逐笔实际成交与预测，美元上限 ${max}">
      ${[0,.5,1].map(k=>`<text x="1" y="${y(max*k)+4}" fill="currentColor" font-size="11">$${Math.round(max*k)}</text><path d="M48 ${y(max*k)}H646" stroke="#b6bcaf" stroke-dasharray="2 3"/>`).join('')}
      ${rows.map(([d,a,p],j)=>{
        const x=50+590*(j+.5)/rows.length;
        return `<g><title>${d} · 成交 $${a} / 预测 $${p}</title><path d="M${x} ${y(a)}V${y(p)}" stroke="#839b8e"/>
          <circle cx="${x}" cy="${y(a)}" r="3" fill="#164436"/><circle cx="${x}" cy="${y(p)}" r="3.4" stroke="#194d38" fill="white"/></g>`;
      }).join('')}</svg>`;
  }
  function watch(){
    const searches=[['Helmut Lang Astro',/helmut lang.*astro/i],['Raf Simons AW03',/raf simons.*(?:aw|fw)\s*(?:20)?03/i],
      ['Margiela 5 Zip',/margiela.*5[ -]?zip/i],['Vetements Bomber',/vetements.*bomber/i],
      ['Balenciaga 牛仔夹克',/balenciaga.*denim.*jacket/i],['Undercover Paper Doll',/undercover.*paper ?doll/i]];
    const picks=searches.map(([q,test])=>[q,feed.cards.find(i=>i.image&&test.test(i.title))]).filter(([,i])=>i);
    return `<div id="archive-watch">
      <div class="page-title"><div><div class="kicker">LOCAL WATCH　 /　 XIANYU</div><h2>闲鱼监控</h2></div>
      <small>仅在你的 Chrome 中显示</small></div>
      <div class="flow watch-intro">
      <div><span class="kicker">01　发现</span><h2>轮流检查上新</h2><small>按品牌和款式追踪可见挂牌</small></div>
      <div><span class="kicker">02　跟踪</span><h2>记录同件降价</h2><small>首次记录作为基准，区分改价与转挂</small></div>
      <div><span class="kicker">03　对照</span><h2>匹配 Grailed</h2><small>对比原币挂价及同类成交估价</small></div>
      <div><span class="kicker">04　提醒</span><h2>只推值得核实的</h2><small>按价差、匹配证据和预算筛选</small></div>
      </div>
      <div class="brief"><b>当前浏览器没有连接本地监控</b>
      <p>用安装了「Archive · 闲鱼比价」2.0 的桌面 Chrome 打开此页。已加载旧版时，请到 Chrome 扩展程序页重新加载，再刷新看板。</p>
      <p>启动后可以关闭看板，请保持电脑唤醒、Chrome 运行和闲鱼登录。登录过期或出现访问限制时会暂停。本地记录不会公开。</p>
      <a class="go-online" href="https://github.com/arepo7538/archive-selection-system/blob/main/docs/xianyu.md" ${out}>查看接入说明 ↗</a>
      </div>
      <div class="section-head"><b>监控词参考</b><small>以下仅展示 Grailed 挂价，点击可在闲鱼核对</small></div>
      <div class="watch-references">${picks.map(([q,i])=>`<div><button data-price="${i.id}" aria-label="查看 ${esc(q)} 估价">${picture(i)}</button>
      <h3>${esc(q)}</h3><b>${usd(i.amount)}</b>
      <a href="https://www.goofish.com/search?q=${encodeURIComponent(q)}" ${out}>闲鱼找同款 ↗</a></div>`).join('')}</div></div>`;
  }
  function page(){
    app.innerHTML=header()+(mode==='watch'?watch():mode==='rank'?rankings():mode==='lab'?lab():desk());
  }
  function move(to){
    mode=to;render();app.scrollIntoView({block:'start'});
  }
  function click(btn){
    const d=btn.dataset;
    if('home' in d){
      if(!standalone){origin='';app.querySelector('.modes [data-mode=market]').click();}
      return true;
    }
    if('turn' in d){
      const n=picks(feed.cards).length||1;
      feature=(feature+Number(d.turn)+n)%n;
      selected=picks(feed.cards)[feature]?.id||'';
      render();return true;
    }
    if('days' in d){days=Number(d.days);render();return true;}
    if('dismiss' in d){query='';render();return true;}
    if('next' in d){pageSize+=8;render();return true;}
    if('step' in d){
      if(!feed.cards.length)return true;
      const list=feed.cards.filter(i=>choices[i.id]?.vote!=='skip'),idx=list.indexOf(current());
      if(list.length)selected=list[(idx+Number(d.step)+list.length)%list.length].id;
      query='';move(mode);return true;
    }
    if('back' in d){
      query='';move(origin||'market');
      if(backId)app.querySelector(`article[data-id="${backId}"]`)?.scrollIntoView({block:'start'});
      return true;
    }
    if('request' in d){
      if(pending||!feed.aiEnabled)return true;
      question=d.request;pending=Date.now();
      send('setComponentValue',{dataType:'json',value:{action:'analysis',listing:selected,question,nonce:pending}});
      timer=setTimeout(()=>{pending=0;if(mode==='ai')render();},70000);
      render();return true;
    }
    const target=d.price?'price':d.ai?'ai':d.result?mode:'ranking' in d?'rank':'inspect' in d?'lab':d.mode;
    if(target==='market'&&['price','ai'].includes(mode)&&origin==='market'){
      move('market');return true;
    }
    if(!active(target)){
      if(d.shop)selected=d.shop;
      return false;
    }
    if(['price','ai'].includes(target)&&!['price','ai'].includes(mode)){
      origin=mode;backId=btn.closest('article')?.dataset.id||'';
    }
    if(d.price||d.ai||d.result)selected=d.price||d.ai||d.result;
    else if(mode==='market'&&(brand||piece||category||tab!=='picks')&&!app.querySelector(`article[data-id="${selected}"]`)){
      selected=app.querySelector('article[data-id]')?.dataset.id||'';
    }
    if(target==='lab')inspect='inspect' in d&&selected&&current()?keyFor(current()):'';
    query='';move(target);
    return true;
  }
  function input(el){
    if(!['bid','fee'].includes(el.id))return false;
    const i=current();
    const state=costs.get(i.id)||{bid:i.amount,fee:0};
    state[el.id]=el.valueAsNumber;
    costs.set(i.id,state);
    document.getElementById('cost').innerHTML=calculate(i);return true;
  }
  function change(el){
    if(el.id==='bid'||el.id==='fee')return true;
    if(el.id==='designer')designer=el.value;
    else if(el.id==='order')order=el.value;
    else if(el.id==='inspect')inspect=el.value;
    else return false;
    render();return true;
  }
  function submit(form){
    if(form.id!=='find')return false;
    query=form.querySelector('input').value.trim();pageSize=8;render();return true;
  }
  function receive(report){
    if(!report)return;
    replies.set(report.listing+'|'+report.question,report);
    if(report.nonce===pending){clearTimeout(timer);pending=0;}
  }
  return {navigation,route,active,method,cover,page,click,input,change,submit,receive};
})();
