'use strict';
// Prices, target comparisons and predictions stay in the original currency.
// All three reference rates have the same date and the same base (one euro).
const Fx=(()=>{
  const source='https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html';
  const units=['CNY','USD','JPY'];
  const decimal=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
  const yuan=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:0});
  const day=86400000;
  let rates=null;

  function valid(data,now=Date.now()){
    if(!data||typeof data.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(data.date))return false;
    const time=Date.parse(data.date);
    const age=Math.floor(now/day)-time/day;
    return age>=0&&age<=7&&new Date(time).toISOString().slice(0,10)===data.date
      &&units.every(k=>Number.isFinite(data[k])&&data[k]>0);
  }
  function select(data,now=Date.now()){
    if(!valid(rates,now))rates=null;
    if(!valid(data,now)||(rates&&rates.date>data.date))return false;
    rates=data;
    return true;
  }
  // Also supports the standalone HTML and older snapshots with no FX field.
  async function fallback(){
    if(valid(rates))return false;
    try{
      const response=await fetch('https://api.frankfurter.dev/v2/rates?base=EUR&quotes=USD,JPY,CNY&providers=ECB',
        {referrerPolicy:'no-referrer',credentials:'omit',signal:AbortSignal.timeout(6000)});
      if(!response.ok)return false;
      const rows=await response.json();
      if(!Array.isArray(rows)||rows.length!==3||!rows.every(r=>r.base==='EUR'&&r.date===rows[0].date&&units.includes(r.quote)))return false;
      return select({date:rows[0].date,...Object.fromEntries(rows.map(r=>[r.quote,r.rate]))});
    }catch{return false;}
  }
  function approx(value,unit='USD',upper=null){
    if(!rates||!['JPY','USD'].includes(unit)||!Number.isFinite(value))return '';
    const convert=n=>n*rates.CNY/rates[unit];
    const low=convert(value),high=upper===null?null:convert(upper);
    if(!Number.isFinite(low)||(high!==null&&!Number.isFinite(high)))return '';
    const amount='¥'+yuan.format(low)+(high===null?'':'–¥'+yuan.format(high));
    return ` <span class="cny" title="人民币估算 · 欧洲央行 ${rates.date}">≈ ${amount}</span>`;
  }
  function price(value,unit='USD',upper=null){
    if(!Number.isFinite(value))return '暂无预测';
    const symbol=unit==='JPY'?'JP¥':'US$';
    const range=Number.isFinite(upper)?'–'+symbol+decimal.format(upper):'';
    return symbol+decimal.format(value)+range+approx(value,unit,upper);
  }
  function note(both=false){
    if(!rates)return '<span class="fx-note">人民币换算暂不可用，显示原币价格</span>';
    const usd=(rates.CNY/rates.USD).toFixed(4),jpy=(100*rates.CNY/rates.JPY).toFixed(4);
    return `<span class="fx-note"><a href="${source}" target="_blank" rel="noopener noreferrer">欧洲央行 · ${rates.date} ↗</a>
      <span>人民币估算</span><span>US$1 ≈ ¥${usd}</span>${both?`<span>JP¥100 ≈ ¥${jpy}</span>`:''}</span>`;
  }
  function toYuan(value,unit){
    if(!rates||!['USD','JPY'].includes(unit)||!Number.isFinite(value))return null;
    return Math.round(value*rates.CNY/rates[unit]);
  }
  return {select,fallback,price,approx,note,toYuan};
})();
if(typeof module!=='undefined')module.exports=Fx;
