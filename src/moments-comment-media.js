import crypto from 'node:crypto';
import {nativeAttachments,downloadNativeAttachment} from './sns-comment-attachments.js';
import {imageInputs,qqImageUrl} from './media.js';

const decode=s=>String(s??'').replace(/&(amp|quot|apos|lt|gt);/g,(_,k)=>({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>'})[k]);
// Only explicit media markup is interpreted. Unknown protobuf fields are evidence,
// never guessed to be a media type or an upload credential.
export function commentMedia(content='',extensions=[]){
  const items=[];
  for(const text of [String(content),...extensions.map(e=>e.xml??'')])for(const tag of text.matchAll(/<(emoji|img)\b[^>]{0,12000}>/giu)){
    const attrs={};for(const a of tag[0].matchAll(/\b([\w]+)\s*=\s*(["'])(.*?)\2/gu))attrs[a[1].toLowerCase()]=decode(a[3]);
    const value=attrs.cdnurl||attrs.src||attrs.url||attrs.thumburl||'';
    let url=null;try{url=qqImageUrl(value);}catch{}
    const item={kind:tag[1].toLowerCase()==='emoji'?'sticker':'image',url,md5:/^[a-f0-9]{32}$/i.test(attrs.md5??'')?attrs.md5.toLowerCase():null};
    if(!items.some(x=>JSON.stringify(x)===JSON.stringify(item)))items.push(item);
    if(items.length===2)return items;
  }
  return items;
}
export function commentExtensions(fields){
  let remaining=8192;const result=[];
  for(const f of fields.filter(f=>f.key>13).slice(0,8)){
    if(f.wire!==2){result.push({field:f.key,wire:f.wire});continue;}
    const b=f.value,keep=b.length<=remaining;remaining-=keep?b.length:0;
    const text=keep?b.toString('utf8'):'';
    result.push({field:f.key,wire:2,bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex'),...(keep?{base64:b.toString('base64')}:{}),...(/<(?:emoji|img)\b/i.test(text)?{xml:text}:{})});
  }
  return result;
}
export function incomingCommentMedia(c){
  const items=[...nativeAttachments(c.extensions??[]),...commentMedia(c.content,c.extensions??[])].slice(0,2),empty=!String(c.content??'').trim();
  return {items,evidence:c.extensions??[],status:items.length?'pending':empty?'unread':'none',reason:empty&&!items.length?'无文字评论，媒体结构尚未核验':null};
}
export async function resolveCommentMedia(runtime,media,{signal}={}){
  const images=[];for(const item of media.items.slice(0,2)){
    if(!item.url)throw Error('评论媒体缺少可读取的官方地址');
    const bytes=item.native?await downloadNativeAttachment(item,{signal}):await runtime.media.fetchSegment({type:'image',data:{url:qqImageUrl(item.url)}},{},{signal});
    images.push(...await imageInputs(bytes));
  }
  return images.slice(0,4);
}
export function commentMediaCapabilities(){return {receive:{text:true,inlineEmoji:true,explicitMarkup:true,nativeSticker:true,nativeImage:true},send:{text:true,inlineEmoji:true,image:false,sticker:false},reason:'现有原生评论组件只验收文字；图片/表情上传协议与媒体回执尚未核验，禁止以文字或聊天发图代替。'};}
