const personaIds=['default','campus'];
const stationUI={frame:null,origin:'',busy:false,assetReady:false,pendingSticker:null};
function locateAlbumSticker(id){
  stationUI.pendingSticker=id;
  dismissGallery();
  go('desk');
  deliverAlbumSelection();
}
function deliverAlbumSelection(){
  if(!stationUI.pendingSticker||!stationUI.assetReady||page!=='desk')return;
  stationUI.frame.contentWindow.postMessage({type:'locate-album-sticker',id:stationUI.pendingSticker},stationUI.origin);
  stationUI.pendingSticker=null;
}
function deskButton(text,action,cls){const button=el('button',text,cls);button.type='button';button.onclick=action;return button}
async function connectWorkbench(){
 const host=document.querySelector('.station-host');if(!host||stationUI.busy)return;
 stationUI.busy=true;
 try{
   const address=new URL(await window.observatory.open());
   stationUI.origin=address.origin;
   const frame=document.createElement('iframe');frame.title='本地服务工作区';
   stationUI.assetReady=false;frame.src=address.href;stationUI.frame=frame;host.replaceChildren(frame);
 }catch{host.replaceChildren(el('p','本地工作台服务未能启动。'),deskButton('重试连接',connectWorkbench,'desk-action'))}
 finally{stationUI.busy=false}
}
window.addEventListener('message',async event=>{
  if(event.origin!==stationUI.origin||event.source!==stationUI.frame?.contentWindow)return;
  const m=event.data;
  if(m?.type==='asset-desk-ready'){
    stationUI.assetReady=true;deliverAlbumSelection();
  }else if(m?.type==='open-desktop-album'){
    if(!stickerCatalog.some(s=>s.id===m.id))return;
    albumState.selected=m.id;albumState.query='';albumState.group='全部';showAlbum();
    document.querySelector('.sticker-tile[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  }else if(m?.type==='panel'){
    let error;
    try{await window.observatory.panel(m.kind,m.key)}catch(e){error=e.message}
    event.source.postMessage({type:'panel-result',id:m.id,error},event.origin);
  }else if(m?.type==='persona-saved'){
    const index=personaIds.indexOf(m.id);
    if(index<0||typeof m.name!=='string'||typeof m.text!=='string')return;
    profiles[index]={name:m.name,text:m.text};
    localStorage.setItem(key,JSON.stringify(profiles));
    if(page==='edit'&&who===index&&!personaDrafts.has(index))render();
  }
  else if(m?.type==='request-quit')window.observatory.quit();
  else if(m?.type==='error'){
    document.querySelector('.station-host').replaceChildren(el('p',m.message),deskButton('重新连接',connectWorkbench));
  }
});
function renderWorkbench(){
  const desk=document.getElementById('desk');
  if(desk.firstChild)return;
  desk.setAttribute('aria-label','观测工作台');
  const body=el('div',null,'desk-body');
  const host=el('section',null,'station-host');
  host.append(el('p','正在连接本地工作台…'));
  body.append(host);desk.append(body);
  connectWorkbench();
}

let initialProfileSync;
function syncProfiles(){
 if(!initialProfileSync)initialProfileSync=(async()=>{
   const rows=await window.observatory.personas();
   for(let i=0;i<2;i++){
     const remote=rows.find(p=>p.id===personaIds[i]);if(!remote)throw Error('缺少固定人格档案');
     if(!remote.text && profiles[i].text.trim()){
       await window.observatory.save({...profiles[i],id:personaIds[i]});
     }else profiles[i]={name:remote.name,text:remote.text};
   }
   localStorage.setItem(key,JSON.stringify(profiles));
 })().catch(error=>{initialProfileSync=null;throw error});
 return initialProfileSync;
}
let refreshEpoch=0;
async function loadStars(person){
 const epoch=++refreshEpoch;
 try{
   const result=await window.observatory.stars(personaIds[person]);if(epoch!==refreshEpoch||who!==person)return;
   const tints={fact:'知识摘录',note:'观测手记',event:'共同经历',relationship:'人物笔记',plan:'未来约定',topic:'知识摘录',fixed:'外观设定'};
   const rows=result.map(([name,type,body,source])=>[name,tints[type]||'观测手记',body,source]);
   if(JSON.stringify(records[person])===JSON.stringify(rows))return;
   records[person]=rows;sel=Math.min(sel,Math.max(0,rows.length-1));if(page==='memory'||page==='home')render();
 }catch{if(page==='memory'&&who===person){const p=document.querySelector('#right .entrytext');if(p)p.textContent='本机档案暂时无法读取。'}}
}
