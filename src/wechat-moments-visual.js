import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';
import sharp from 'sharp';
import {findMomentsCamera} from './wechat-moments-camera.js';
import {findMomentsDiscard,readMomentsControlText} from './wechat-moments-ocr.js';
import {windowsPowerShell,windowsPowerShellEnv} from './windows-powershell.js';

export const visualMomentsVersion = '4.2.0.53';
const cancelDialog = {left:96,top:309,width:245,height:92};
const rect = (left,top,width,height) => ({left,top,width,height});
const privateChoice=[80,303],saveChoice=[160,528];
const textOnly = {body:rect(65,185,296,65), placeholder:rect(62,181,300,80),
  editor:rect(42,160,353,393), privacy:rect(302,415,39,20),
  privacyRow:[325,425], publish:[160,511], cancel:[278,511],
  privateChoice,saveChoice};
const picture = {body:rect(65,146,296,65), placeholder:rect(62,142,300,80),
  editor:rect(42,121,353,470), privacy:rect(302,459,39,20),
  privacyRow:[325,469], publish:[160,550], cancel:[278,550],
  privateChoice,saveChoice,media:rect(72,263,96,96)};

export const normalizeMomentText = value => value.normalize('NFC').replace(/\s+/gu,' ')
  .replace(/(?<=\p{Script=Han}) (?=\p{Script=Han})/gu,'').trim();

export async function matchMomentThumbnail(previewFile, sourceFile) {
  const sample = async (input, limitInputPixels) => sharp(input,{limitInputPixels}).autoOrient()
    .resize(16,16,{fit:'cover'}).toColourspace('srgb').flatten({background:'#fff'}).raw().toBuffer();
  const [preview,expected]=await Promise.all([sample(previewFile,512*512),sample(sourceFile,40_000_000)]);
  let total=0,high=0;
  for(let i=0;i<preview.length;i++){
    const difference=Math.abs(preview[i]-expected[i]);
    total+=difference;
    if(difference>30)high++;
  }
  return total/preview.length<=8&&high/preview.length<=0.05;
}

// Serialize the local foreground worker. A timed-out command ends the session.
function windowTransport(root, pid, framePath) {
  const child=spawn(windowsPowerShell(),[
    '-NoProfile','-NonInteractive','-STA','-ExecutionPolicy','Bypass','-File',
    path.join(root,'integrations','wechat','moments-visual-window.ps1'),
    '-TargetPid',String(pid),'-FramePath',framePath,
  ],{windowsHide:true,env:windowsPowerShellEnv(),stdio:['pipe','pipe','ignore']});
  const lines=createInterface({input:child.stdout});
  let pending,closed=false;
  function close(){
    if(closed)return;
    closed=true;
    pending?.reject(Error('朋友圈窗口操作已停止'));
    lines.close();
    child.stdin.destroy();
    child.kill();
  }
  function receive(timeout){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(close,timeout);
      pending={resolve(value){clearTimeout(timer);pending=null;resolve(value);},
        reject(error){clearTimeout(timer);pending=null;reject(error);}};
    });
  }
  child.once('error',close);
  child.stdin.once('error',close);
  lines.once('close',close);
  lines.on('line',line=>{
    try{pending?.resolve(JSON.parse(line));}
    catch{close();}
  });
  const ready=receive(12000);
  return {
    async command(action,body={}){
      if(!(await ready).ready||closed)throw Error('朋友圈窗口组件未就绪');
      const response=receive(6000);
      child.stdin.write(JSON.stringify({action,...body})+'\n');
      const result=await response;
      if(!result.ok){
        const error=Error(result.error);
        if(result.submissionAttempted===false)error.submissionAttempted=false;
        throw error;
      }
      return result.value;
    },
    close,
  };
}

async function greenButton(frame,{left,top},[x,y]){
  const {data}=await sharp(frame).extract(rect(x-left-31,y-top-5,8,8))
    .removeAlpha().raw().toBuffer({resolveWithObject:true});
  let green=0;
  for(let i=0;i<data.length;i+=3){
    if(data[i+1]>105&&data[i+1]>data[i]+45&&data[i+1]>data[i+2]+14)green++;
  }
  return green>=51;
}

export async function matchMomentControl(sample, reference){
  const raw=input=>sharp(input,{limitInputPixels:100_000}).greyscale().raw()
    .toBuffer({resolveWithObject:true});
  const [a,b]=await Promise.all([raw(sample),raw(reference)]);
  const {width,height}=a.info;
  if(width!==b.info.width||height!==b.info.height)return false;
  function ink(data){
    const histogram=new Uint32Array(256);
    for(const value of data)histogram[value]++;
    let sum=0,background=0;
    while((sum+=histogram[background])<data.length/2)background++;
    return data.map(value=>Math.max(0,value-background-8));
  }
  const actual=ink(a.data),expected=ink(b.data);
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
    let dot=0,actualEnergy=0,expectedEnergy=0;
    for(let y=2;y<height-2;y++)for(let x=2;x<width-2;x++){
      const v=actual[(y+dy)*width+x+dx],r=expected[y*width+x];
      dot+=v*r;actualEnergy+=v*v;expectedEnergy+=r*r;
    }
    if(actualEnergy>=expectedEnergy*0.36&&actualEnergy<=expectedEnergy*2.6&&
      expectedEnergy>0&&dot>0.84*Math.sqrt(actualEnergy*expectedEnergy))return true;
  }
  return false;
}

export async function readMomentBodyImage(image,readText,expected){
  const {data, info}=await sharp(image).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  const neutral=Buffer.alloc(info.width*info.height);
  let x1=info.width,y1=info.height,x2=-1,y2=-1;
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){
    const index=(y*info.width+x)*3;
    const low=Math.min(data[index],data[index+1],data[index+2]);
    const high=Math.max(data[index],data[index+1],data[index+2]);
    const brightness=(high-low>24)?30:low;
    neutral[y*info.width+x]=brightness;
    if(brightness<128)continue;
    x1=Math.min(x1,x);y1=Math.min(y1,y);x2=Math.max(x2,x);y2=Math.max(y2,y);
  }
  if(x2<x1||y2<y1)return false;
  const left=Math.max(x1-7,0),top=Math.max(y1-8,0);
  const width=Math.min(x2+9,info.width)-left,height=Math.min(y2+10,info.height)-top;
  const trimmed=await sharp(neutral,{raw:{width:info.width,height:info.height,channels:1}})
    .extract({left,top,width,height}).png().toBuffer();
  return normalizeMomentText((await readText(trimmed)).join(' '))===normalizeMomentText(expected);
}

export async function resolveDetachedMomentWindow(driver,matchControl,wait=delay){
  const opened=await driver.find('朋友圈');
  if(opened)return opened;
  const {main}=driver;
  if(main){
    await driver.focus(main);
    const size=await driver.size(main);
    if(size.width===866&&size.height===667){
      const toolbar=rect(685,38,162,44);
      const camera=await findMomentsCamera((await driver.frame(main,toolbar)).image);
      const sidebar=await matchControl('sidebar',(await driver.frame(main,rect(71,89,95,33))).image);
      const detach=await matchControl('detach',(await driver.frame(main,rect(814,44,29,32))).image);
      if(camera&&Math.abs(camera.x-99)<=3&&sidebar&&detach){
        await driver.click(main,[827,58]);
        for(let n=0;n<4;n++){
          if(n)await wait(250);
          const result=await driver.find('朋友圈');
          if(result)return result;
        }
      }
    }
  }
  throw Error('请先打开微信独立朋友圈窗口');
}

export async function runDetachedMoment({req,driver,readText,readDiscard,
  readThumbnail,matchControl,guard,wait=delay}) {
  if(!req.text||req.text.length>120||req.media.length>1||
     req.media.some(file=>!/\.(png|jpe?g|bmp)$/iu.test(file))||!['private','public'].includes(req.privacy)){
    throw Error('当前微信独立窗口自动适配支持 120 字以内的正文，可附一张静态图片');
  }
  const layout=req.media.length?picture:textOnly;
  const fullEditor=layout.editor;
  let created=false,submissionAttempted=false,stage='window';
  const {focus,size,frame,click,type,selectFile,commit}=driver;
  let handle;
  const observe=async box=>frame(handle,box);
  const textAt=async box=>normalizeMomentText((await readText((await observe(box)).image)).join(' '));
  const isControl=async (role,box)=>matchControl(role,(await observe(box)).image);
  const cancelBox=point=>rect(point[0]-20,point[1]-9,40,18);
  const privacyMatches=()=>req.privacy==='private'?textAt(layout.privacy).then(text=>text==='私密'):isControl('public',layout.privacy);
  const clickAt=async (point,right=false)=>click(handle,point,right);
  async function waitFor(check,message){
    for(let attempt=0;attempt<4;attempt++){
      if(attempt)await wait(250);
      const result=await check();
      if(result)return result;
    }
    throw Error(message);
  }
  async function closeDraft(){
    if(!await isControl('cancel',cancelBox(layout.cancel)))throw Error('无法确认取消按钮，草稿留在编辑器');
    await clickAt(layout.cancel);
    const target=await waitFor(async()=>readDiscard((await observe(cancelDialog)).image),
      '无法确认不保留按钮，草稿留在编辑器');
    await clickAt([Math.round(target.x+cancelDialog.left),Math.round(target.y+cancelDialog.top)]);
    await waitFor(async()=>!await isControl('cancel',cancelBox(layout.cancel)),
      '编辑器取消结果未确认');
    created=false;
  }
  try{
    handle=await resolveDetachedMomentWindow(driver,matchControl,wait);
    await focus(handle);
    const bounds=await size(handle);
    if(bounds.width!==442||bounds.height!==719)throw Error(`独立朋友圈窗口尺寸与已适配布局不符（${bounds.width} × ${bounds.height}）`);
    const camera=await findMomentsCamera((await observe(rect(15,5,110,40))).image);
    if(!camera||Math.abs(camera.x-53)>3||Math.abs(camera.y-20)>3)
      throw Error('未确认独立朋友圈相机入口');
    if(await isControl('cancel',cancelBox(textOnly.cancel))||await isControl('cancel',cancelBox(picture.cancel)))
      throw Error('微信已打开朋友圈编辑器，请先关闭当前草稿');
    stage='open';
    await clickAt([Math.round(camera.x+15),Math.round(camera.y+5)],!req.media.length);
    if(req.media.length){
      await wait(350);
      await selectFile(handle,req.media[0]);
    }else{
      await waitFor(()=>isControl('menu',rect(77,70,83,21)),'未确认发表文字菜单');
      await clickAt([106,80]);
    }
    stage='body';
    await waitFor(()=>isControl('cancel',cancelBox(layout.cancel)),
      '未确认新建朋友圈编辑器');
    created=true;
    if(!await isControl('placeholder',layout.placeholder))throw Error('正文编辑框状态异常，未写入');
    await clickAt([80,layout.body.top+18]);
    await type(handle,req.text);
    await waitFor(async()=>readMomentBodyImage((await observe(layout.body)).image,readText,req.text),'正文写入回读未匹配');
    stage='privacy';
    if(req.privacy==='private'&&!await privacyMatches()){
      await clickAt(layout.privacyRow);
      await waitFor(async()=>(await textAt(rect(64,layout.privateChoice[1]-14,86,35))).startsWith('私密'),
        '未确认仅自己可见选项');
      await clickAt(layout.privateChoice);
      await waitFor(()=>isControl('save-choice',rect(140,layout.saveChoice[1]-9,40,18)),'未确认可见范围保存按钮');
      await clickAt(layout.saveChoice);
    }
    stage='verification';
    await waitFor(privacyMatches,'可见范围回读未匹配');
    const locked=await observe(fullEditor);
    const verified=await readThumbnail(locked.image,fullEditor,layout,req);
    const ready=verified&&await greenButton(locked.image,fullEditor,layout.publish)&&
      await matchControl('publish',await sharp(locked.image).extract(
        rect(layout.publish[0]-fullEditor.left-19,layout.publish[1]-fullEditor.top-9,38,18)).png().toBuffer());
    if(!ready)throw Error('发布前画面复核失败');
    if(!req.publish){
      await closeDraft();
      return {ok:true,stage:'canceled',canceled:true,prepared:true,submissionAttempted:false,
        textSet:true,mediaCount:req.media.length,privacy:req.privacy,published:false};
    }
    stage='commit-guard';
    await guard();
    stage='submitting';
    submissionAttempted=true;
    await commit(handle,fullEditor,locked.signature,layout.publish);
    return {ok:true,stage:'submitted',published:false,submissionAttempted:true,
      textSet:true,privacy:req.privacy,mediaCount:req.media.length};
  }catch(error){
    if(error.submissionAttempted===false)submissionAttempted=false;
    error.stage=stage;
    error.submissionAttempted=submissionAttempted;
    error.retryable=false;
    if(created&&!submissionAttempted&&['body','privacy','verification','commit-guard','submitting'].includes(stage)){
      try{await closeDraft();}catch{error.message+='；微信编辑器待手动核对';}
    }
    throw error;
  }
}

export async function withVisualMomentsDriver({root,pid,mainTitle='微信'},task){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'xiaoyu-moments-window-'));
  const framePath=path.join(dir,'frame.png'),controlPath=path.join(dir,'control.png');
  const transport=windowTransport(root,pid,framePath);
  const {command}=transport;
  try{
    const find=async title=>{const value=await command('find',{title});return /^[1-9]\d*$/u.test(value)?value:null;};
    const driver={
      main:await find(mainTitle),find,
      focus:handle=>command('focus',{handle}),
      size:handle=>command('size',{handle}),
      async frame(handle,box){
        const signature=await command('frame',{handle,...box});
        return {image:await fs.readFile(framePath),signature};
      },
      click:(handle,[x,y],right)=>command('click',{handle,x,y,right}),
      scroll:(handle,amount)=>command('scroll',{handle,amount}),
      async profile(handle){
        const value=await command('profile',{handle});
        return /^[1-9]\d*$/u.test(value)?value:null;
      },
      async profileFrame(handle,popup){
        await command('profile-frame',{handle,popup});
        return fs.readFile(framePath);
      },
      openProfileAlbum:(handle,popup)=>command('profile-open-album',{handle,popup}),
      type:(handle,text)=>command('type',{handle,text}),
      selectFile:(handle,file)=>command('select-file',{handle,file}),
      commit:(handle,box,signature,[x,y])=>command('submit',{handle,...box,signature,x,y}),
    };
    const control=async (image,read)=>{await fs.writeFile(controlPath,image);return read(controlPath);};
    const readText=image=>control(image,readMomentsControlText);
    const readDiscard=image=>control(image,findMomentsDiscard);
    const matchControl=(role,image)=>matchMomentControl(image,path.join(root,'integrations','wechat','moments-visual-controls',role+'.png'));
    return await task({driver,readText,readDiscard,matchControl});
  }finally{
    transport.close();
    await fs.rm(framePath,{force:true});
    await fs.rm(controlPath,{force:true});
    await fs.rmdir(dir);
  }
}

export async function publishDetachedMoment({root,pid,req,guard,mainTitle='微信'}){
  return withVisualMomentsDriver({root,pid,mainTitle},async({driver,readText,readDiscard,matchControl})=>{
    const readThumbnail=async (image,box,layout,expected)=>{
      async function crop(area){
        return sharp(image).extract({...area,left:area.left-box.left,top:area.top-box.top}).png().toBuffer();
      }
      if(!await readMomentBodyImage(await crop(layout.body),readText,expected.text))return false;
      const audience=await crop(layout.privacy);
      const verifiedPrivacy=expected.privacy==='private'?
        normalizeMomentText((await readText(audience)).join(' '))==='私密':await matchControl('public',audience);
      if(!verifiedPrivacy)return false;
      return !layout.media||matchMomentThumbnail(await crop(layout.media),expected.media[0]);
    };
    return await runDetachedMoment({req,driver,readText,readDiscard,readThumbnail,matchControl,guard});
  });
}
