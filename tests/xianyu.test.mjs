import test from 'node:test';
import assert from 'node:assert/strict';
import m from '../studio/xianyu_extension/match.js';
import parser from '../studio/xianyu_extension/search.js';
const row=(title,n=0,price=2900)=>({id:String(234567+n),title,price});
const riot='Raf Simons AW01 Riot Camo Bomber';
test('builds concise brand and model queries, including archive dates',()=>{
  assert.equal(m.query(riot),'Raf Simons Riot');
  assert.equal(m.query('Helmut Lang AW1999 denim trucker jacket'),'Helmut Lang AW99 牛仔夹克');
  assert.equal(m.query('Maison Margiela 5 Zip Leather Jacket'),'Margiela 5 Zip');
  assert.equal(m.query('Vetements Unskinny hoodie'),'Vetements Unskinny');
});
test('parses one unambiguous list price, not a strike-through or deposit',()=>{
  assert.equal(parser.money('￥ 2,888 .50 '),2888.5);
  for(const s of ['¥100 ¥999','1.25万','¥50起','¥99包邮','¥-500','¥123.45.0','运费 ¥980'])assert.equal(parser.money(s),null);
});
test('separates equivalent season spellings and rejects wrong versions and non-sales',()=>{
  const good='Raf Simons 01fw Riot 迷彩飞行夹克';
  const bad=['高仿','平替','求购','已售','已出','副线','复刻','Redux','定金链接','鉴定服务','Raf by Raf Simons','求一件'];
  assert.equal(m.rank(riot,[...bad.map((v,i)=>row(good+ ' '+v,i)),row(good,55,99999),
      row('Raf Simons AW21 Riot Camo Bomber',98),row('Raf Simons riot 迷彩牛仔裤',45),
      row('某品牌 飞行夹克 关联词 Raf Simons Riot',96),row('Raf Simons closer Bomber',84)]).length,0);
  const r=m.rank(riot,[row(good),row(good)]);
  assert.equal(r.length,1);
  assert.ok(r[0].reasons.includes('AW01'));
  assert.equal(m.rank('Maison Margiela 黑色 5zip 皮衣',[row('马吉拉 白色 5zip 皮衣')]).length,0);
});
test('does not match on brand alone or use a lower price to overrule a better SKU',()=>{
  const target='Balenciaga 720406TNVB41070 black hoodie';
  const rows=m.rank(target,[row('巴黎世家 黑色卫衣'),row('巴黎世家 黑色卫衣 720406TNVB41071',1),
    row('巴黎世家 黑色卫衣 720406TNVB41070',2,3890)]);
  assert.equal(rows.length,1);
  assert.equal(rows[0].price,3890);
  assert.match(rows[0].level,/货号/);
  assert.equal(m.rank('Helmut Lang jacket',[row('Helmut Lang 夹克')]).length,0);
  assert.equal(m.rank('Maison Margiela 5 zip leather jacket',[row('马吉拉 5zip 黑色皮衣')]).length,1);
});
