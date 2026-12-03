import path from 'node:path';
import sharp from 'sharp';
import {setTimeout as delay} from 'node:timers/promises';
import {findMomentsCamera} from './wechat-moments-camera.js';
import {matchMomentThumbnail,normalizeMomentText,readMomentBodyImage,resolveDetachedMomentWindow,withVisualMomentsDriver} from './wechat-moments-visual.js';

const source='wechat-own-album';
const rect=(left,top,width,height)=>({left,top,width,height});
const dayFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
const day=at=>dayFormatter.format(at);
const cameraRect=rect(15,5,110,40);
const todayRect=rect(20,400,62,33);
const addRect=rect(121,431,49,48);
const detailTitle=rect(194,14,53,21);
const detailBack=rect(24,14,21,22);
const albumBack=rect(107,14,21,22);
const topRow=rect(19,505,399,114);
const lockRect=rect(387,518,22,27);

function minuteFrom(lines,observedAt) {
  const matches=[];
  for(const line of lines){
    const formatted=line.normalize('NFKC').replace(/\s/gu,'');
    const match=formatted.match(/^([01]?\d|2[0-3]):([0-5]\d)(?:[^\d:]{0,2})$/u);
    if(match)matches.push(match[1].padStart(2,'0')+':'+match[2]);
  }
  if(new Set(matches).size!==1)return null;
  return Date.parse(day(observedAt)+'T'+matches[0]+':00+08:00');
}

// The owner delete glyph is beside today's minute, and is never clicked.
async function receiptMinute(frame,reference,readText,observedAt){
  const grayscale=async input=>(await sharp(input).greyscale().raw()
    .toBuffer({resolveWithObject:true}));
  const [raw,template]=await Promise.all([grayscale(frame),grayscale(reference)]);
  const width=raw.info.width, height=raw.info.height;
  const cols=template.info.width,rows=template.info.height;
  const candidates=[];
  for(let y=28;y<height-rows-1;y++){
    for(let x=39;x<=43;x++){
      let dot=0,a=0,b=0;
      for(let j=2;j<rows-2;j++)for(let i=2;i<cols-2;i++){
        const expect=Math.max(0,template.data[j*cols+i]-35);
        const actual=Math.max(0,raw.data[(y+j)*width+x+i]-35);
        dot+=expect*actual;a+=actual*actual;b+=expect*expect;
      }
      const score=dot/Math.sqrt(a*b);
      if(score>=0.89&&a>=b*0.45&&a<=b*2.2)candidates.push({x,y,score});
    }
  }
  candidates.sort((a,b)=>b.score-a.score);
  const hit=candidates[0];
  if(!hit||candidates.some(c=>Math.abs(c.y-hit.y)>6&&c.score>hit.score-0.08))return null;
  // A larger vertical crop gives WinRT enough context for the four small digits.
  const top=Math.max(0,hit.y-23),bottom=Math.min(height,hit.y+rows+5);
  const time=await sharp(frame).extract(rect(0,top,75,bottom-top)).png().toBuffer();
  const publishedAt=minuteFrom(await readText(time),observedAt);
  return Number.isFinite(publishedAt)?{publishedAt,top:hit.y}:null;
}

async function imageStart(frame,before){
  const {data,info}=await sharp(frame).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  let consecutive=0;
  for(let y=24;y<before;y++){
    let occupied=0;
    for(let x=6;x<176;x++){
      const q=(y*info.width+x)*3;
      if(Math.max(...data.subarray(q,q+3))>62)occupied++;
    }
    consecutive=occupied>=108?consecutive+1:0;
    if(consecutive>=7)return y-6;
  }
  return null;
}

export function matchOwnAlbumReceipt(before,after,request,{account,startedAt}){
  if(before?.source!==source||after?.source!==source||before.account!==account||after.account!==account||
    !before.baseline||before.firstMatches||before.baseline===after.baseline||!after.firstMatches||!after.detailVerified||
    after.privacy!==request.privacy||after.mediaCount!==request.media.length||day(before.observedAt)!==day(after.observedAt))return null;
  const oldest=Math.floor(startedAt/60000)*60000;
  if(!Number.isFinite(after.publishedAt)||after.publishedAt<oldest||after.publishedAt>after.observedAt||
    after.observedAt-startedAt>20*60000)return null;
  return {verified:true,source,account,objectId:null,text:request.text,mediaCount:after.mediaCount,
    publishedAt:after.publishedAt,privacy:after.privacy};
}

export async function readOwnAlbum({root,pid,account,request,phase,now=Date.now}){
  return withVisualMomentsDriver({root,pid},async({driver,readText,matchControl})=>{
    const handle=await resolveDetachedMomentWindow(driver,matchControl);
    await driver.focus(handle);
    const size=await driver.size(handle);
    if(size.width!==442||size.height!==719)throw Error('本人相册窗口布局未核验');
    const capture=box=>driver.frame(handle,box);
    const sees=async(role,box)=>matchControl(role,(await capture(box)).image);
    const click=point=>driver.click(handle,point,false);
    const topOwn=async()=>await sees('album-today',todayRect)&&await sees('album-add',addRect);
    async function waitFor(check,message){
      for(let n=0;n<5;n++){
        if(n)await delay(250);
        try{const result=await check();if(result)return result;}
        catch(error){if(!['window-focus-changed','window-obscured'].includes(error.message))throw error;}
      }
      throw Error(message);
    }
    if(await sees('detail-title',detailTitle)&&await sees('detail-back',detailBack)){
      await click([34,25]);await delay(430);
    }
    if(!await topOwn()){
      await driver.scroll(handle,5400);await delay(550);
    }
    if(!await topOwn()){
      const topCamera=await sees('timeline-top-camera',rect(56,13,24,24));
      if(!topCamera)throw Error('未确认朋友圈时间线顶部，已停止核对');
      await click([385,299]);
      const popup=await waitFor(()=>driver.profile(handle),'未找到本人资料卡');
      if(!await matchControl('profile-moments',await driver.profileFrame(handle,popup)))throw Error('未确认本人资料卡朋友圈入口');
      await driver.openProfileAlbum(handle,popup);
      await delay(440);
      await waitFor(topOwn,'未确认本人相册的今天和新增动态入口');
    }
    const {signature}=await capture(topRow);
    const observedAt=now();
    const image=request.media.length===1;
    const rowIsPhoto=image&&await matchMomentThumbnail((await capture(rect(94,512,103,103))).image,request.media[0]);
    // A date beside the first row means it belongs to an older day.
    const dateRegion=await sharp((await capture(rect(19,510,61,35))).image).greyscale().raw().toBuffer();
    const todayFirst=dateRegion.filter(pixel=>pixel>105).length<15;
    const firstWords=[...normalizeMomentText(request.text)].slice(0,12).join('');
    const samePhotoText=image&&rowIsPhoto&&normalizeMomentText((await readText(
      (await capture(rect(198,512,183,64))).image)).join(' ')).startsWith(firstWords);
    const candidate=todayFirst&&(image?(phase==='before'?samePhotoText:rowIsPhoto):
      await readMomentBodyImage((await capture(rect(96,513,284,53))).image,readText,request.text));
    const baseline={source,account,observedAt,baseline:signature,firstMatches:!!candidate};
    const leaveAlbum=async()=>{
      if(!await sees('album-back',albumBack))throw Error('未确认本人相册的返回键');
      await click([116,25]);await delay(440);
      // The dark toolbar is the most reliable entry for the next publish.
      await driver.scroll(handle,-600);await delay(480);
      const camera=await findMomentsCamera((await capture(cameraRect)).image);
      if(!camera||Math.abs(camera.x-53)>3)throw Error('未回到具备相机入口的时间线');
    };
    if(phase==='before'){
      await leaveAlbum();
      return baseline;
    }
    if(!candidate)return baseline;
    const hasLock=await sees('album-lock',lockRect);
    if(!image&&hasLock!==(request.privacy==='private'))return baseline;
    if(image&&request.privacy==='private')return baseline;
    // A picture's detail opens from its text column, avoiding the photo viewer.
    await click(image?[293,531]:[193,531]);
    await waitFor(()=>sees('detail-title',detailTitle),'未确认最新动态的详情页');
    const bodyAndTime=(await capture(rect(73,94,343,500))).image;
    const time=await receiptMinute(bodyAndTime,path.join(root,'integrations','wechat','moments-visual-controls','detail-trash.png'),readText,observedAt);
    if(!time)return baseline;
    const pictureTop=image?await imageStart(bodyAndTime,time.top):null;
    const end=image?pictureTop:time.top;
    if(!end||end<15)return baseline;
    const body=await sharp(bodyAndTime).extract(rect(0,0,343,end)).png().toBuffer();
    if(!await readMomentBodyImage(body,readText,request.text))return baseline;
    return {...baseline,detailVerified:true,publishedAt:time.publishedAt,privacy:request.privacy,
      mediaCount:request.media.length};
  });
}
