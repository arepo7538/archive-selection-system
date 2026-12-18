'use strict';
// Only inspect the rendered product grid in the extension's own search tab.
const XYSearch=(()=>{
  function money(text){
    const m=text.replace(/\s/g,'').match(/^[¥￥]((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)元?$/);
    return m?Number(m[1].replaceAll(',','')):null;
  }
  function read(doc){
    const visible=el=>el&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden';
    const body=doc.body.innerText;
    if(/非法访问|请使用正常浏览器|访问受限|访问过于频繁|操作太频繁|请求太频繁/.test(body))return {state:'denied'};
    if(/请完成验证|拖动滑块|请进行验证|滑动验证|安全验证|验证码登录|扫码登录|扫码安全登录|登录后查看|登录后可见|请先登录/.test(body)
      ||[...doc.querySelectorAll('iframe')].some(f=>visible(f)&&/login|captcha|punish/i.test(f.src)))return {state:'login'};
    const cards=[],seen=new Set();
    let grid=false;
    for(const a of doc.querySelectorAll('a[href*="/item?"]')){
      if(!visible(a))continue;
      const url=new URL(a.href);
      const id=url.searchParams.get('id');
      if(url.origin!=='https://www.goofish.com'||url.pathname!=='/item'||!/^\d{5,22}$/.test(id)||seen.has(id))continue;
      grid=true;
      const titleNode=a.querySelector('[class*="main-title"],[class*="item-title"],[class*="itemTitle"]');
      const priceNode=a.querySelector('[class*="price-wrap"],[class*="priceWrap"],[class*="price-container"]');
      if(!visible(titleNode)||!visible(priceNode))continue;
      const title=titleNode.innerText.trim().slice(0,260);
      const price=money(priceNode.innerText);
      if(!title||!price||/已卖出|已售出|已下架|交易成功|已被拍下|已拍下|交易关闭/.test(a.innerText))continue;
      const img=a.querySelector('img[class*="feeds-image"],img[class*="item-image"],img');
      const raw=img?.currentSrc||img?.src||'';
      const image=/^https:\/\/(?:[a-z0-9-]+\.)+alicdn\.com\//i.test(raw)?raw.split('?')[0].slice(0,800):'';
      cards.push({id,title,price,image});seen.add(id);
      if(cards.length===36)break;
    }
    if(cards.length)return {state:'ok',cards};
    if(/没有找到相关|暂无搜索结果|未找到相关|没找到相关/.test(body))return {state:'empty'};
    return {state:grid?'layout':'loading'};
  }
  return {read,money};
})();
if(typeof module!=='undefined')module.exports=XYSearch;
else chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  if(sender.id!==chrome.runtime.id||msg.action!=='read')return;
  const url=new URL(location.href);
  if(url.pathname!=='/search'||url.searchParams.get('q')!==msg.q)return respond({state:'changed'});
  respond(XYSearch.read(document));
});
