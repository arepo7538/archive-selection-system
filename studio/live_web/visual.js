'use strict';

// Both listing vectors and reference photos use the same pinned FashionCLIP encoder.
const Vision=(()=>{
  const runtime='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.23.2/dist/';
  const digest='c6d61df38ae56329347400dc42a285a4233d0c681744fb37f52129b5fe248952';
  const vectors=new Map();
  let encoder;

  function unit(values){
    if(values.length!==512)return null;
    const scale=Math.hypot(...values);
    return scale>0&&Number.isFinite(scale)?Float32Array.from(values,x=>x/scale):null;
  }
  function vector(encoded){
    if(!encoded)return null;
    if(!vectors.has(encoded)){
      const data=atob(encoded);
      vectors.set(encoded,unit(Int8Array.from(data,c=>c.charCodeAt(0))));
    }
    return vectors.get(encoded);
  }
  function dot(a,b){
    let total=0;
    for(let n=0;n<a.length;n++)total+=a[n]*b[n];
    return total;
  }
  function refresh(cards){
    const current=new Set(cards.map(i=>i.vector));
    for(const key of vectors.keys())if(!current.has(key))vectors.delete(key);
  }
  function preference(cards,choices){
    const keep=[],skip=[];
    for(const item of cards){
      const vote=choices[item.id]?.vote;
      if(!vote||!item.vector)continue;
      (vote==='keep'?keep:skip).push(vector(item.vector));
    }
    if(!keep.length)return null;
    const closest=(v,refs)=>refs.reduce((best,r)=>Math.max(best,dot(v,r)),0);
    return i=>{
      const v=vector(i.vector);
      return v?closest(v,keep)-0.22*closest(v,skip):0;
    };
  }
  function rank(cards,reference){
    const seen=new Set([reference.cover]);
    const result=[];
    for(const i of cards){
      if(!i.vector||seen.has(i.vector)||i.id===reference.id)continue;
      seen.add(i.vector);
      result.push({...i, similarity:dot(reference.v,vector(i.vector))});
    }
    return result.sort((a,b)=>b.similarity-a.similarity);
  }

  async function load(model,status){
    if(model.sha!==digest||!model.url.startsWith('https://huggingface.co/ff13/fashion-clip/'))throw Error('模型版本不匹配，请刷新页面。');
    if(!window.ort){
      await new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src=runtime+'ort.wasm.min.js';
        script.crossOrigin='anonymous';
        script.integrity='sha256-xryfjh0OzDmDpXkQ5qMLIjClErzS4CB81kMGRZw957Q=';
        script.onload=resolve;
        script.onerror=()=>reject(Error('无法读取浏览器推理组件。可先从商品卡找相似款。'));
        document.head.appendChild(script);
      });
    }
    const ort=window.ort;
    ort.env.wasm.wasmPaths=runtime;
    ort.env.wasm.numThreads=1;
    status('加载 FashionCLIP · 首次约 89 MB');
    const response=await fetch(model.url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(120000)});
    if(!response.ok)throw Error('暂时无法下载模型。请稍后重试，或选择已有商品。');
    const bytes=await response.arrayBuffer();
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if(Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('')!==digest)throw Error('模型校验失败，请稍后重试。');
    status('正在浏览器中启动模型…');
    return ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
  }

  async function describe(file,model,status){
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)
      throw Error('请选择不超过 12 MB 的 JPG、PNG 或 WebP 图片。');
    const bmp=await createImageBitmap(file).catch(()=>null);
    if(!bmp)throw Error('图片无法解码，请换一张。');
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=224;
    const ctx=canvas.getContext('2d');
    const side=Math.min(bmp.width,bmp.height);
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(bmp,(bmp.width-side)/2,(bmp.height-side)/2,side,side,0,0,224,224);
    bmp.close();
    const rgba=ctx.getImageData(0,0,224,224).data;
    const mean=[0.48145466,0.4578275,0.40821073],std=[0.26862954,0.26130258,0.27577711];
    const plane=224*224, values=new Float32Array(3*plane);
    for(let k=0;k<3;k++)for(let j=0;j<plane;j++)values[k*plane+j]=(rgba[4*j+k]/255-mean[k])/std[k];
    if(!encoder)encoder=load(model,status).catch(err=>{encoder=null;throw err;});
    const session=await encoder;
    status('正在比较在售单品…');
    const x=new window.ort.Tensor('float32',values,[1,3,224,224]);
    const result=await session.run({pixel_values:x});
    const v=unit(result.image_embeds.data);
    if(!v)throw Error('没有识别到有效特征，请换图。');
    return {v,image:canvas.toDataURL('image/jpeg',0.86),name:'我的参考图'};
  }
  return {vector,rank,preference,refresh,describe};
})();
if(typeof module!=='undefined')module.exports=Vision;
