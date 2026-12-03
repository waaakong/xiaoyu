import {snsKeystream} from './sns-isaac64.js';
import {gunzipSync} from 'node:zlib';
export function fields(buffer){
 if(!Buffer.isBuffer(buffer)||buffer.length>8192)throw Error('评论媒体元数据过大');let at=0;const a=[];
 const integer=()=>{let n=0n;for(let i=0;i<10&&at<buffer.length;i++){const b=buffer[at++];if(i===9&&b>1)throw Error('整数无效');n|=BigInt(b&127)<<BigInt(i*7);if(!(b&128))return n;}throw Error('媒体字段截断');};
 while(at<buffer.length){const tag=integer(),k=Number(tag>>3n),w=Number(tag&7n);if(!k)throw Error('字段无效');if(w===0)a.push({k,w,v:integer()});else if(w===2){const n=Number(integer());if(n>buffer.length-at)throw Error('字段截断');a.push({k,w,v:buffer.subarray(at,at+=n)});}else throw Error('媒体字段类型未核验');}return a;
}
const one=(a,k,w=2)=>{const x=a.filter(f=>f.k===k&&f.w===w);if(x.length>1)throw Error('媒体字段重复');return x[0]?.v;};
const str=(a,k)=>one(a,k)?.toString('utf8')??'';
export function nativeAttachments(extensions){
 const items=[];for(const e of extensions.filter(e=>[15,21].includes(e.field)&&e.base64).slice(0,2))try{
   const a=fields(Buffer.from(e.base64,'base64'));
   if(e.field===15){const wrapper=fields(one(a,2)),inner=fields(one(wrapper,2));items.push({kind:'sticker',url:str(inner,2),md5:str(a,1),native:true});}
   else{const seed=str(a,10),idx=str(a,11),token=str(a,2);if(!/^\d{1,20}$/.test(seed)||!/^\d{1,5}$/.test(idx)||token.length>512)throw Error('图片下载参数未核验');const u=new URL(str(a,1));u.searchParams.set('tp','wxpc');u.searchParams.set('token',token);u.searchParams.set('idx',idx);items.push({kind:'image',url:u.href,seed,md5:str(a,15),native:true});}
 }catch{items.push({kind:e.field===15?'sticker':'image',url:null,native:true});}return items;
}
export function nativeCommentUrl(value){const u=new URL(value);if(u.username||u.password||u.port||!['http:','https:'].includes(u.protocol)||!['vweixinf.tc.qq.com','szmmsns.qpic.cn','shmmsns.qpic.cn'].includes(u.hostname))throw Error('评论媒体来源不在已核验CDN内');return u.href;}
export async function downloadNativeAttachment(item,{signal,fetcher=fetch}={}){
 const url=nativeCommentUrl(item.url),r=await fetcher(url,{redirect:'error',signal:signal??AbortSignal.timeout(8000)});if(!r.ok)throw Error('评论媒体下载失败（'+r.status+'）');if(Number(r.headers.get('content-length'))>5*1024*1024)throw Error('评论图片超过5MB');
 let n=0;const chunks=[];for await(const c of r.body){n+=c.length;if(n>5*1024*1024)throw Error('评论图片超过5MB');chunks.push(c);}let b=Buffer.concat(chunks);
 if(item.seed){const k=snsKeystream(item.seed,b.length);b=Buffer.from(b.map((v,i)=>v^k[i]));if(b[0]===31&&b[1]===139)b=gunzipSync(b,{maxOutputLength:5*1024*1024});}return b;
}
