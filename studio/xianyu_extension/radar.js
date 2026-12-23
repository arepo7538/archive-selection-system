'use strict';
// Pure data layer. Only the extension's service worker writes observations.
const Radar=(()=>{
  const match=typeof module!=='undefined'?require('./match.js'):XYMatch;
  const minute=60000,day=1440*minute;
  const defaults=['Helmut Lang Astro','Raf Simons AW03','Margiela 5 Zip','Vetements Bomber','Balenciaga 牛仔夹克','Undercover Paper Doll'];
  const task=q=>({q,last:0,count:0,ready:false});
  function initial(){
    return {tasks:defaults.map(task),minutes:10,discount:20,budget:0,enabled:false,notify:true,
      items:{},events:[],status:'idle',checked:0,fxDay:'',lastDelivery:null};
  }
  const tidy=s=>String(s||'').trim().replace(/\s+/g,' ');
  function add(state,query){
    const q=tidy(query);
    if(q.length<2||q.length>70||!/^[\p{L}\p{M}\p{N} .+&/×'-]+$/u.test(q))throw Error('请使用 2 到 70 个字的品牌或款式关键词');
    if(state.tasks.some(i=>i.q.toLowerCase()===q.toLowerCase()))throw Error('已在监控列表');
    if(state.tasks.length>=12)throw Error('最多监控 12 组，请先移除一组');
    state.tasks.push(task(q));
  }
  function setup(s,{minutes,discount,budget,notify}){
    if(![10,20,30,60].includes(minutes)||![10,15,20,25,30,40].includes(discount)
        ||!Number.isInteger(budget)||budget<0||budget>1000000||typeof notify!=='boolean')throw Error('监控参数无效');
    Object.assign(s,{minutes,discount,budget,notify});
  }
  function next(s){
    return s.tasks.slice().sort((a,b)=>a.last-b.last)[0];
  }
  function rate(fx,now){
    const days=Math.floor(now/day)-Date.parse(fx?.date)/day;
    return days>=0&&days<=7&&Number.isFinite(fx.USD)&&fx.USD>0&&Number.isFinite(fx.CNY)&&fx.CNY>0?fx.CNY/fx.USD:null;
  }
  function index(feed,now){
    const groups=new Map();
    for(const ref of (feed?.version===1&&Array.isArray(feed.cards)?feed.cards:[])){
      if(!/^\d{5,22}$/.test(ref.id)||typeof ref.title!=='string'||!Number.isFinite(ref.amount)||ref.amount<=0)continue;
      const tag=match.describe(ref.title);
      if(!tag.brand)continue;
      if(!groups.has(tag.brand))groups.set(tag.brand,[]);
      groups.get(tag.brand).push(ref);
    }
    return {groups,fx:rate(feed?.fx,now),date:feed?.fx?.date};
  }
  const risk=/定金|预售|预订|预定|瑕疵|开裂|破损|脱皮|发霉|污渍|严重|大修|改短|高版|仿制|非卖|价格私|收一|收件|求衣|求同|勿拍|出租|仅供|无货|配件|代购|似乎|不保真|自制|定制|非原|单出|单卖|不单出|拆卖|图仅|订购|求货|\b(?:damaged|custom|deposit|repair)\b/i;
  function evaluate(item,refs,s,now){
    const subject=match.eligible(item);
    const tag=match.describe(subject);
    const size=subject.match(/(?:尺码|码数|size|\s|^)\s*[:：]?\s*(XXL|XL|XS|S|M|L|[3-5]\d)(?:码|号|\s|$)/i)?.[1]?.toUpperCase();
    const candidates=[];
    for(const ref of refs.groups.get(tag.brand)||[]){
      const m=match.rank(ref.title,[item])[0];
      if(!m)continue;
      const age=now-Date.parse(ref.observed);
      const conflict=!!(size&&ref.size&&/^(XXL|XL|XS|S|M|L|[3-5]\d)$/i.test(ref.size)&&
        isNaN(Number(size))===isNaN(Number(ref.size))&&size!==ref.size.toUpperCase());
      const design=tag.parts.some(v=>v!=='拉链'&&m.reasons.includes(v));
      const distinct=tag.models.some(v=>['5 Zip','Astro','Paper Doll','Riot','Unskinny','Baguette','TFD','Virginia Creeper'].includes(v));
      const corroborated=m.year||design||tag.colors.some(v=>m.reasons.includes(v));
      const strong=m.sku||(m.family&&!m.missingMotif&&((distinct||m.motif)?corroborated:m.year&&design));
      candidates.push({m,ref,strong,conflict,fresh:age>=-minute*5&&age<=6*60*minute});
    }
    if(!candidates.length)return {incomplete:!refs.groups.size,why:refs.groups.size?'没有可靠的同款线索':'Grailed 行情暂不可用'};
    // Prefer SKU and consistent version. With equally good evidence use the cheaper ask.
    candidates.sort((a,b)=>Number(b.fresh)-Number(a.fresh)||Number(a.conflict)-Number(b.conflict)||
      Number(b.m.sku)-Number(a.m.sku)||Number(b.strong)-Number(a.strong)||b.m.score-a.m.score||a.ref.amount-b.ref.amount);
    const {m,ref,strong,conflict,fresh}=candidates[0];
    const p=ref.pricing||{},fx=refs.fx;
    const ask=fx?Math.round(ref.amount*fx):null;
    const estimate=fx&&Number.isFinite(p.price)&&p.price>0?Math.round(p.price*fx):null;
    const diff=ask?Math.round(ask-item.price):null;
    const anchor=ask&&estimate?Math.min(ask,estimate):0;
    const delta=anchor?100*(1-item.price/anchor):null;
    let why='';
    if(!fresh)why='Grailed 挂价已超过 6 小时或时间异常';
    else if(!fx)why='缺少有效汇率';
    else if(!strong)why=m.missingMotif?'图案信息不全，先核版本':'同款证据不足，先核版本';
    else if(conflict)why='尺码有冲突';
    else if(risk.test(item.title))why='有瑕疵或非实价线索';
    else if(!estimate||p.quality!=='可比样本'||!(p.count>=8))why='可比成交证据不足';
    else if(item.price<anchor*.35||(p.low&&item.price<p.low*fx*.45))why='价格异常低，先核真伪';
    else if(s.budget&&item.price>s.budget)why='超出预算';
    else if(delta+1e-8<s.discount)why='价差未达提醒线';
    return {ref:{id:ref.id,title:ref.title,observed:ref.observed,usd:ref.amount,ask,estimate,estimateUsd:p.price,
      count:p.count,scope:p.scope,size:ref.size,level:m.level,reasons:m.reasons,fxDay:refs.date,conflict},
      diff,incomplete:!fresh||!fx,delta:delta==null?null:Math.floor(delta+1e-8),worthy:!why,why:why||'价差达标，优先验货'};
  }
  function relevant(q,i){
    const x=match.eligible(i);
    if(!x)return false;
    const a=match.describe(q),b=match.describe(x);
    if(a.brand&&a.brand!==b.brand)return false;
    if(a.season&&a.season!==b.season)return false;
    if(a.models.length&&!a.models.some(name=>b.models.includes(name)))return false;
    if(a.motifs.length&&!a.motifs.some(name=>b.motifs.includes(name)))return false;
    if(a.codes.length&&!a.codes.some(code=>b.codes.includes(code)))return false;
    if(a.type&&a.type!==b.type&&a.type!=='夹克')return false;
    return true;
  }
  function update(s,t,cards,feed,now){
    const refs=index(feed,now),seen=new Set(),alerts=[];
    for(const raw of cards){
      if(!relevant(t.q,raw)||seen.has(raw.id))continue;
      seen.add(raw.id);
      const id=String(raw.id),price=raw.price;
      const prior=s.items[id];
      if(prior&&prior.last>=now)continue;
      const event=!prior?(t.ready?'new':'base'):prior.price>price?'drop':'';
      const changed=!prior||prior.price!==price;
      const history=(prior?.history||[]).slice(-39);
      if(changed)history.push([now,price]);
      const item={id,price,title:raw.title.slice(0,260),image:raw.image||prior?.image||'',query:t.q,
        first:prior?.first||now,last:now,history,previous:changed?prior?.price:prior?.previous,
        kind:changed?event:prior.kind,changed:changed?now:prior.changed,notified:prior?.notified};
      s.items[id]=item;
      item.check=evaluate(item,refs,s,now);
      const triggered=['new','drop'].includes(event);
      // A failed public feed must not permanently consume a fresh opportunity.
      const pending=!changed&&prior?.pending&&now-prior.changed<day;
      if(!triggered&&!pending)continue;
      if(triggered)s.events.unshift({id,time:now,kind:event,price,was:prior?.price});
      item.pending=!!(s.notify&&item.check.incomplete);
      const last=prior?.notified;
      if(item.check.worthy&&s.notify&&(!last||price<last.price&&(now-last.time>=day||price<=last.price*.95)))alerts.push(item);
    }
    t.last=now;t.count=seen.size;t.ready=true;
    s.checked=now;s.cachedAt=feed?.cachedAt||0;
    const fresh=feed?.cards?.some(r=>now-Date.parse(r.observed)<=360*minute);
    s.status=!refs.groups.size?'offline':!fresh||!refs.fx?'stale':'ok';s.fxDay=refs.fx?refs.date:'';
    s.items=Object.fromEntries(Object.entries(s.items).filter(([,i])=>now-i.last<=90*day)
      .sort((a,b)=>b[1].last-a[1].last).slice(0,1200));
    s.events=s.events.filter(e=>s.items[e.id]&&now-e.time<=90*day).slice(0,300);
    return alerts.sort((a,b)=>b.check.delta-a.check.delta);
  }
  // The monitor may receive read-only snapshots exported from ai-goofish-monitor.
  // Never generate new-item alerts for historical imports.
  function ingest(s,rows,feed,now){
    if(!Array.isArray(rows)||rows.length>6000)throw Error('导入文件格式或数量不符');
    const refs=index(feed,now);
    let count=0;
    for(const row of rows.slice().sort((a,b)=>Date.parse(a.snapshot_time)-Date.parse(b.snapshot_time))){
      const id=String(row.item_id),stamp=Date.parse(row.snapshot_time);
      const item={id,price:row.price,title:row.title};
      if(!match.eligible(item)||!Number.isFinite(stamp)||stamp>now||stamp<now-90*day)continue;
      const last=s.items[id];
      if(last&&last.last>=stamp)continue;
      const history=(last?.history||[]).slice(-39);
      if(!last||last.price!==row.price)history.push([stamp,row.price]);
      Object.assign(item,{first:last?.first||stamp,last:stamp,query:'Goofish 导入',title:item.title.slice(0,260),
        image:last?.image||'',previous:last?.price,kind:'base',history,changed:stamp,notified:last?.notified});
      item.check=evaluate(item,refs,s,now);
      s.items[id]=item;count++;
    }
    if(Object.keys(s.items).length>1200)throw Error('超出本地 1,200 件容量，请缩小导入范围');
    return count;
  }
  return {initial,add,setup,next,index,evaluate,relevant,update,ingest};
})();
if(typeof module!=='undefined')module.exports=Radar;
