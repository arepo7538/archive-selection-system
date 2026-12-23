import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import radar from '../studio/xianyu_extension/radar.js';

const start=Date.parse('2026-12-19T08:00:00Z'),hour=3600000;
const stamp=t=>new Date(t).toISOString();
const xi=(price=2900,id='12345678',title='马吉拉 黑色 5zip 皮衣')=>({price,id,title});
const g={id:'34567891',title:'Maison Margiela Black Leather 5 Zip Jacket',observed:stamp(start),amount:1000,
  size:'S',pricing:{quality:'可比样本',price:800,low:700,count:20}};
const feed={version:1,fx:{date:'2026-12-18',CNY:7,USD:1},cards:[g]};
function judge(i,options={},when=start,s={}){
  return radar.evaluate(i,radar.index({...feed,...options},when),{...radar.initial(),...s},when);
}
test('quiet baseline, later discoveries and decreases, not duplicate hits, stale snapshots or disappearances',()=>{
  const s=radar.initial(),t=s.tasks[2];
  assert.equal(radar.update(s,t,[xi(3800),xi(10)],feed,start).length,0);
  assert.equal(s.events.length,0);
  assert.equal(s.items['12345678'].check.worthy,true);
  assert.equal(t.count,1);
  const visited=[xi(3500),xi(3400),xi(2888,'12345679')];
  const alerts=radar.update(s,t,visited,feed,start+hour);
  assert.equal(alerts.length,2);
  assert.equal(alerts[0].kind,'new');
  assert.equal(alerts[1].kind,'drop');
  assert.deepEqual(alerts[1].history,[[start,3800],[start+hour,3500]]);
  for(const a of alerts)a.notified={time:start+hour,price:a.price};
  assert.equal(radar.update(s,t,[],feed,start+hour*2).length,0);
  assert.equal(Object.keys(s.items).length,2);
  assert.equal(radar.update(s,t,[xi(3490)],feed,start+hour*3).length,0);
  assert.equal(radar.update(s,t,[xi(3000)],feed,start+hour*4).length,1);
  assert.equal(radar.update(s,t,[xi(3100)],feed,start+hour*3).length,0);
  assert.equal(s.items['12345678'].price,3000);
});
test('discount is based on the lower of Grailed price and sale estimate',()=>{
  const r=judge(xi(4480));
  assert.equal(r.ref.ask,7000);assert.equal(r.ref.estimate,5600);assert.equal(r.delta,20);
  assert.equal(r.worthy,true);
  assert.equal(judge(xi(4481)).worthy,false);
  assert.equal(judge(xi(4480),{},start,{budget:3000}).worthy,false);
  assert.equal(judge(xi(4000),{cards:[{...g,amount:600}]}).worthy,false);
});
test('uncertain, risky or stale comparisons do not qualify for alerts',()=>{
  for(const item of [xi(210),xi(3100,'12345434','马吉拉 5zip 黑色皮衣 破损'),xi(3100,'12345435','马吉拉 黑色 5zip 皮衣 尺码 L')]){
    assert.equal(judge(item).worthy,false);
  }
  for(const patch of [{fx:null},{fx:{date:'2026-12-01',CNY:7,USD:1}},
    {cards:[{...g,pricing:{...g.pricing,quality:'仅供参考'}}]},
    {cards:[{...g,pricing:{...g.pricing,count:3}}]}, {cards:[{...g,observed:stamp(start+hour)}]}]){
    assert.equal(judge(xi(),patch).worthy,false);
  }
  assert.equal(judge(xi(),{},start+hour*7).worthy,false);
  assert.ok(!judge(xi(),{version:0}).worthy);
  assert.ok(!judge(xi(3700,'21543440','马吉拉 白色 5zip 皮衣')).ref);
});
test('collection names alone do not establish a model match',()=>{
  const item=xi(2800,'63341793','Raf Simons AW03 Closer 银色骑士夹克');
  const wrong={...g,title:'AW03 Raf Simons Closer Wool Blazer Jacket'};
  const correct={...g,id:'55555777',title:'Raf Simons AW03 CLOSER Puffer Rider Jacket'};
  assert.ok(!judge(item,{cards:[wrong]}).ref);
  assert.equal(judge(item,{cards:[wrong,correct]}).ref.id,correct.id);
  assert.equal(judge(item,{cards:[{...g,title:'Raf Simons AW03 Closer Jacket'}]}).worthy,false);
});
test('motif match beats generic print, even when the generic listing is cheaper',()=>{
  const item=xi(3300,'2547011','巴黎世家 涂鸦印花牛仔夹克');
  const logo={...g,title:'Balenciaga Logo Print Denim Jacket',amount:520};
  const exact={...g,id:'55337722',title:'Balenciaga Graffiti Print Denim Jacket'};
  const result=judge(item,{cards:[logo,exact]});
  assert.equal(result.ref.id,exact.id);
  assert.ok(result.ref.reasons.includes('Graffiti'));
  assert.equal(result.worthy,true);
  assert.equal(judge(item,{cards:[logo]}).worthy,false);
  assert.equal(radar.relevant('Balenciaga Graffiti',xi(3200,'5123344',logo.title)),false);
});
test('different Closer graphics, different fabrics and Raf reissues do not trigger deals',()=>{
  const item=xi(3000,'34541234','Raf Simons AW03 Closer 蓝色星期一 白色印花卫衣');
  const ref=title=>({cards:[{...g,title}]});
  const exact=judge(item,ref('AW03 Raf Simons Closer Blue Monday White Print Hoodie'));
  assert.equal(exact.worthy,true);
  assert.ok(!exact.ref.reasons.includes('蓝'));
  assert.ok(!judge(item,ref('AW03 Raf Simons Closer Dazzle Ships White Print Hoodie')).ref);
  assert.ok(!judge(item,ref('AW03 Raf Simons Redux Closer Blue Monday White Print Hoodie')).ref);
  assert.equal(judge(item,ref('AW03 Raf Simons Closer White Print Hoodie')).worthy,false);
  assert.ok(!judge(xi(),ref('Margiela Black Cotton 5 Zip Jacket')).ref);
});
test('monitor rotates tasks and validates filters',()=>{
  const s=radar.initial();
  assert.equal(radar.next(s).q,'Helmut Lang Astro');
  radar.update(s,s.tasks[0],[],feed,start);
  assert.equal(radar.next(s).q,'Raf Simons AW03');
  assert.throws(()=>radar.add(s,'raf simons aw03'));
  assert.throws(()=>radar.add(s,'<invalid>'));
  assert.throws(()=>radar.setup(s,{minutes:1,discount:10,budget:0,notify:true}));
  assert.equal(radar.relevant('Raf Simons AW03',xi(3000,'111222','Raf Simons AW04 夹克')),false);
  assert.equal(radar.relevant('Helmut Lang Astro',xi(3200,'111222','Helmut Lang Astro 高仿')),false);
});
test('read-only upstream history is a price baseline, never a live alert',()=>{
  const s=radar.initial(),t=s.tasks[2];
  const record={snapshot_time:stamp(start-hour),item_id:xi().id,price:3400,title:xi().title,seller:'redact'};
  assert.equal(radar.ingest(s,[record,{...record,snapshot_time:stamp(start+1)}],feed,start),1);
  assert.equal(JSON.stringify(s).includes('redact'),false);
  assert.equal(s.events.length,0);
  assert.equal(radar.update(s,t,[xi(2900)],feed,start)[0].kind,'drop');
  assert.equal(radar.ingest(s,[record],feed,start+1),0);
});
test('a missing comparison is retried on a later live observation, once',()=>{
  const s=radar.initial(),t=s.tasks[2];
  radar.update(s,t,[],feed,start);
  assert.equal(radar.update(s,t,[xi()],null,start+hour).length,0);
  assert.equal(s.status,'offline');
  assert.equal(radar.update(s,t,[xi()],feed,start+2*hour).length,1);
  assert.equal(radar.update(s,t,[xi()],feed,start+3*hour).length,0);
  assert.equal(s.events.length,1);
});
test('worker switches to the backup index, then a bounded cache during outages',async()=>{
  let now=start,online=true,store={},calls=0;
  const listener={addListener(){}};
  const session={async get(){return store;},async set(o){store=o;}};
  const context={
    importScripts(){},AbortSignal,Date:{now:()=>now},
    chrome:{storage:{session},action:{onClicked:listener},alarms:{onAlarm:listener},
      notifications:{onClicked:listener},runtime:{onMessage:listener,onInstalled:listener,onStartup:listener}},
    async fetch(url,opts){
      calls++;
      assert.equal(opts.credentials,'omit');
      if(!online||!url.startsWith('https://api.github.com/'))throw Error('offline');
      return {ok:true,json:async()=>feed};
    }
  };
  runInNewContext(readFileSync(new URL('../studio/xianyu_extension/worker.js',import.meta.url),'utf8'),context);
  assert.equal(await context.publicIndex(),feed);
  assert.equal(calls,2);
  online=false;
  now+=10*60000;
  const cached=await context.publicIndex();
  const s=radar.initial(),t=s.tasks[2];
  radar.update(s,t,[xi(3400)],feed,start);
  assert.equal(radar.update(s,t,[xi(3200)],cached,now).length,1);
  assert.equal(s.cachedAt,start);
  assert.equal(judge(xi(),cached,start+hour*7).worthy,false);
  now+=20*60000;
  assert.equal(await context.publicIndex(),null);
  radar.update(s,t,[xi(2700)],null,now);
  assert.equal(s.items[xi().id].pending,true);
  assert.equal(s.cachedAt,0);
  online=true;
  assert.equal(radar.update(s,t,[xi(2700)],await context.publicIndex(),now+1).length,1);
});
