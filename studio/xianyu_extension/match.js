'use strict';
// Work only with product text. A listing title cannot prove authenticity or a sale.
const XYMatch=(()=>{
  const brands=[
    ['Raf Simons',/raf[\s.-]*simons?|拉夫[ ·]*(?:西蒙斯|西蒙兹)/i],
    ['Helmut Lang',/helmu?t[\s.-]*lang|海尔穆特[ ·]*朗/i],
    ['Margiela',/margiela|马吉拉|马基拉|\bmmm\b/i],
    ['Undercover',/under\s*cover|高桥盾/i],
    ['Balenciaga',/balenciaga|巴黎世家/i],
    ['Vetements',/vetements?|\bvtm\b|维特萌/i],
    ['Rick Owens',/rick\s*owens?|瑞克欧文斯/i],
    ['Louis Vuitton',/louis\s*vuitton|\blv\b|路易威登/i],
    ['Fendi',/fendi|芬迪/i],['Prada',/prada|普拉达/i]
  ];
  const concepts=[
    ['Alpha',/\balpha(?: industries)?\b|阿尔法/i],['TFD',/\btfd\b|total fucking darkness/i],
    ['5 Zip',/\b(?:5|five)[ -]?zip|五拉链|5拉链/i],['Astro',/astro|宇航员|太空服/i],
    ['Bondage',/bondage|绑带|束缚/i],['Riot',/\briot\b|暴乱/i],
    ['Closer',/\bcloser\b/i],['Consumed',/\bconsumed\b|消耗/i],['Waves',/\bwaves\b/i],
    ['History of My World',/history of my world|我的世界/i],['I Love NY',/i\s*(?:love|♥|❤)\s*(?:ny|new york)/i],
    ['Paper Doll',/paper doll|纸娃娃/i],['Scab',/\bscab\b/i],['New Warriors',/new warriors/i],
    ['Virginia Creeper',/virginia creeper|爬山虎/i],['City',/\b(?:le )?city\b|机车包/i],
    ['Baguette',/baguette|法棍包/i],['Speedy',/speedy/i],['Geth',/\bgeth\b/i],
    ['Metal',/\bmetal\b|金属字体/i],['Strike',/\bstrike\b/i],['Unskinny',/unskinny/i],
    ['Snoop',/snoop|狗爷/i],['Parachute',/parachute|降落伞|伞兵/i],
    ['Apple',/\bapple\b|苹果/i],['Trompe',/trompe|假两件/i],['Painter',/painter|油漆工/i]
  ];
  const types=[
    ['墨镜',/sunglass|eyewear|shades|墨镜|太阳镜/i],['靴子',/\bboots?\b|靴/i],
    ['包',/\b(?:bags?|handbag|tote|speedy|baguette)\b|斜挎包|手袋|肩包|手提包|机车包|法棍包/i],
    ['牛仔夹克',/(?:denim|jean)\s*(?:trucker\s*)?(?:jacket|blouson)|牛仔.{0,4}(?:夹克|外套|上衣)|牛仔衣/i],
    ['牛仔裤',/\bjeans\b|denim pants|牛仔裤/i],['裤子',/\bpants\b|trousers?|裤/i],
    ['飞行夹克',/bomber|ma-?1\b|飞行(?:员)?(?:夹克|服|外套)|棒球服/i],
    ['卫衣',/hoodie|sweatshirt|卫衣|帽衫/i],['针织',/knit|sweater|毛衣|针织/i],
    ['派克',/parka|派克|风衣|大衣|长款外套|coat\b/i],['短袖',/\btee\b|t-?shirt|短袖|T恤/i],
    ['西装',/\bblazer|suit jacket|西服|西装/i],
    ['夹克',/\bjacket\b|blouson|biker|rider|外套|夹克|皮衣|羽绒服|骑士服/i]
  ];
  const details=[
    ['迷彩',/camo|迷彩/i],['做旧',/distress|destroyed|做旧|破坏/i],['皮革',/leather|皮衣|皮夹克|皮革/i],
    ['涂层',/coated|polyurethane|涂层|涂蜡/i],['解构',/reconstructed|解构|拼接/i],
    ['长袖',/elongated sleeves|超长袖|长袖短款/i],['拉链',/zip|拉链/i],['毛领',/fur|毛领/i],
    ['尼龙',/nylon|尼龙/i],['亮片',/sequin|亮片/i],['印花',/printed|print|印花/i],
    ['双层',/double layer|双层/i],['工装',/cargo|工装/i],['机车',/biker|moto|rider|机车|骑士/i],['双面',/reversible|双面/i],['羽绒',/puffer|羽绒/i]
  ];
  const shades=[['黑',/\bblack\b|黑色|纯黑/i],['白',/\bwhite\b|白色|纯白/i],['红',/\bred\b|红色/i],
    ['蓝',/\bblue\b(?!\s+monday)|蓝色(?!(?:星期|周)一)/i],['橙',/\borange\b|橙色/i],['绿',/\bgreen\b|绿色/i],['灰',/\bgr[ae]y\b|灰色/i]];
  // A collection can have many distinct prints on otherwise identical garments.
  const motifs={
    'Raf Simons':[
      ['Blue Monday',/blue\s*monday|蓝色星期一|蓝色周一/i],['Dazzle Ships',/dazzle\s*ships|迷彩船/i],
      ['Unknown Pleasures',/unknown\s*pleasures|未知的快乐/i],['Bauhaus',/bauhaus|包豪斯/i],
      ['Technique',/\btechnique\b/i],['Nordic',/\bnordic\b|北欧雪花/i],
      ['PCL',/\bpcl\b|power[,]?\s*corruption\s*(?:and|&)\s*lies/i]
    ],
    Balenciaga:[
      ['Graffiti',/graffiti|涂鸦/i],['Tape Type',/tape\s*type|胶带字母/i],
      ['I Heart Paris',/i\s*(?:heart|love|♥|❤)\s*paris|我爱巴黎/i],
      ['Logo Back',/logo\s*back|back\s*logo|背后(?:大)?(?:标志|logo)|背标印花/i]
    ]
  };
  const materials=[['皮革',/\bleather\b|皮衣|皮夹克|皮革|牛皮|羊皮/i],['棉布',/\bcotton\b|纯棉|棉布/i],
    ['羊毛',/\bwool\b|羊毛/i],['尼龙',/\bnylon\b|尼龙/i]];
  const excluded=/高仿|精仿|仿品|仿款|复刻|平替|一比一|原单|纯原|盗版|同款定制|非正品|(?:^|[^\d])1\s*[:：]\s*1\b|\b(?:replica|fake|bootleg|dupe|repro|inspired|wanted|wtb|sold)\b|求购|诚收|高价收|回收|收购|求一件|求一条|求一双|求[这此]款|鉴定费|专业鉴定|鉴定服务|服饰鉴定|有偿鉴定|真假鉴别|只售吊牌|空盒|仅展示|已出(?:售|掉|完|$)|已售|不出[售卖]|不卖|标价为定金|定金链接|订金|补差价|引流|标价勿拍|价格勿拍|非实价|拍下不发/i;
  const offshoot=/by\s+raf|raf\s+x\s+raf|redux|re[- ]?(?:issue|edition)|calvin klein|adidas|eastpak|fred perry|jil sander|prada|dior|再版|副线|支线|联名|普拉达|迪奥|阿迪达斯/i;
  const hit=(options,t)=>options.filter(([,re])=>re.test(t)).map(([k])=>k);
  function season(t){
    const m=t.match(/(?:^|[^a-z])([afs])\s*\/?([sw])\s*['’.-]?(?:19|20)?(\d{2})(?!\d)/i);
    if(m)return (m[1].toLowerCase()==='s'?'SS':'AW')+m[3];
    const y=t.match(/(?:^|[^\d])(?:19|20)?(\d\d)\s*年?\s*(aw|fw|ss|春夏|秋冬)/i);
    return y?(y[2].match(/ss|春夏/i)?'SS':'AW')+y[1]:'';
  }
  function tokens(t){
    const codes=t.toUpperCase().match(/\b[A-Z0-9]{6,20}\b/g)||[];
    return codes.filter(c=>/\d{4}/.test(c)&&/[A-Z]/.test(c)&&!season(c));
  }
  function describe(t){
    t=t.normalize('NFKC');
    const brand=hit(brands,t)[0];
    return {brand,type:hit(types,t)[0],models:hit(concepts,t),motifs:hit(motifs[brand]||[],t),
      materials:hit(materials,t),parts:hit(details,t),colors:hit(shades,t),season:season(t),codes:tokens(t)};
  }
  const same=(a,b)=>a.filter(x=>b.includes(x));
  const differs=(a,b)=>a.length&&b.length&&!same(a,b).length;
  function query(t){
    const a=describe(t);
    if(!a.brand)return t.trim().slice(0,65);
    const key=a.codes[0]||a.motifs[0]||a.models[0];
    if(key)return [a.brand,key].join(' ');
    return [a.brand,a.season||a.parts[0],a.type||(!a.parts.length?t.replace(brands.find(([b])=>b===a.brand)[1],'').trim().slice(0,32):'')].filter(Boolean).join(' ');
  }
  function eligible(i){
    if(!i||typeof i.title!=='string'||!/^[0-9]{5,22}$/.test(i.id)||!Number.isFinite(i.price)||
       i.price<20||i.price>1000000||[9999,99999,999999,88888,888888,123456].includes(i.price))return '';
    const subject=i.title.normalize('NFKC').split(/关联(?:词|品牌)?\s*[:：]?|相关(?:品牌|搜索)\s*[:：]?|关键词\s*[:：]?|[#＃]/)[0].trim();
    if(excluded.test(subject)||/^(?:【[^】]+】\s*)?(?:鉴定|求收|收\s*[:：]?|蹲)|(?:鉴定|代找|代购服务)$/.test(subject)||
       (describe(subject).brand==='Raf Simons'&&offshoot.test(subject)))return '';
    return subject;
  }
  function rank(t,items){
    const a=describe(t),found=[],seen=new Set();
    if(!a.brand||(a.brand==='Raf Simons'&&offshoot.test(t)))return found;
    for(const i of items){
      const subject=eligible(i);
      if(!subject||seen.has(i.id))continue;
      const b=describe(subject);
      if(a.brand!==b.brand||differs(a.codes,b.codes)||differs(a.models,b.models)||
         differs(a.materials,b.materials)||differs(a.motifs,b.motifs)||
         (a.season&&b.season&&a.season!==b.season)||differs(a.colors,b.colors))continue;
      if(a.type&&b.type&&a.type!==b.type&&!( [a.type,b.type].includes('夹克')&&[a.type,b.type].every(v=>['牛仔夹克','夹克','飞行夹克','派克'].includes(v))))continue;
      const sku=same(a.codes,b.codes),model=same(a.models,b.models),part=same(a.parts,b.parts);
      const kind=a.type&&a.type===b.type,year=a.season&&a.season===b.season;
      const motif=same(a.motifs,b.motifs);
      if(!sku.length&&!model.length&&(!kind||(!motif.length&&(a.models.length||(!year&&!part.length)))))continue;
      const colors=same(a.colors,b.colors);
      const score=10*sku.length+6*motif.length+5*model.length+2*Number(!!kind)+2*Number(!!year)+part.length+colors.length;
      const reasons=[...new Set([...sku,...model,...motif,year&&a.season,kind&&a.type,...part,...same(a.materials,b.materials),...colors].filter(Boolean))];
      const family=kind&&!!(model.length||motif.length);
      const missingMotif=!motif.length&&!!(a.motifs.length||b.motifs.length);
      seen.add(i.id);
      found.push({...i,score,reasons,sku:!!sku.length,family,motif:!!motif.length,missingMotif,year,parts:part.length,level:sku.length?'货号匹配 · 待核验':family&&!missingMotif?'同款候选 · 待核版':'相似候选 · 仅供参考'});
    }
    return found.sort((x,y)=>Number(y.sku)-Number(x.sku)||y.score-x.score).slice(0,5);
  }
  return {rank,query,describe,eligible};
})();
if(typeof module!=='undefined')module.exports=XYMatch;
