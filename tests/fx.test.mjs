import test from 'node:test';
import assert from 'node:assert/strict';
import Fx from '../studio/live_web/fx.js';

const rates={date:'2026-12-17',USD:1.0711,JPY:172.65,CNY:7.1818};
const clock=Date.parse('2026-12-18T09:00:00Z');
const visible=html=>html.replace(/<[^>]+>/g,'');

test('prices keep the original quote and use same-day cross rates before rounding',()=>{
  assert.ok(Fx.select(rates,clock));
  assert.equal(visible(Fx.price(1100,'USD')),'US$1,100 ≈ ¥7,376');
  assert.equal(visible(Fx.price(684291,'JPY')),'JP¥684,291 ≈ ¥28,465');
  assert.equal(visible(Fx.price(126.25,'USD',209.5)),'US$126.25–US$209.5 ≈ ¥847–¥1,405');
  assert.equal(Fx.price(null),'暂无预测');
  assert.match(Fx.note(true),/2026-12-17/);
  assert.equal(Fx.approx(300,'CNY'),'');
  assert.equal(Fx.toYuan(1100,'USD'),7376);
  assert.equal(Fx.toYuan(684291,'JPY'),28465);
  assert.equal(Fx.toYuan(null,'JPY'),null);
  assert.equal(Fx.toYuan(100,'CNY'),null);
});
test('invalid, incomplete, future and expired rates never invent an estimate',()=>{
  const later=clock+8*86400000;
  for(const bad of [null,rates,{...rates,date:'2026-12-27'},{...rates,date:'2026-12-26',CNY:NaN},
                    {...rates,date:'2026-12-26',JPY:0},{date:'2026-12-26',CNY:7}]){
    assert.equal(Fx.select(bad,later),false);
    assert.equal(Fx.price(100,'JPY'),'JP¥100');
    assert.equal(Fx.toYuan(100,'JPY'),null);
    assert.doesNotMatch(Fx.note(),/NaN|Infinity/);
  }
});
