const {app,BrowserWindow,ipcMain,shell}=require('electron');
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises');
const path=require('node:path');
let child,starting,location,stopping=false;
const ids=['default','campus'];
async function startEngine(){
 const workspace=path.join(app.getPath('userData'),'station');
 const source=app.isPackaged?path.join(process.resourcesPath,'station'):path.join(__dirname,'engine-build');
 const node=app.isPackaged?path.join(process.resourcesPath,'runtime','node.exe'):'node';
 await fs.mkdir(workspace,{recursive:true});
 const marker=path.join(workspace,'.vesper-build');
 const build=app.getVersion()+'-moonphase-connection-1';
 if((await fs.readFile(marker,'utf8').catch(()=>''))!==build||!app.isPackaged){
   for(const name of await fs.readdir(source)){
     if(name==='persona.md' && await fs.stat(path.join(workspace,name)).catch(()=>null))continue;
     const patch=path.join(workspace,'integrations','dsh','cordis.patch.yml');
     const preservePatch=name==='integrations' && !!await fs.stat(patch).catch(()=>null);
     await fs.cp(path.join(source,name),path.join(workspace,name==='vendor-modules'?'node_modules':name),{
       recursive:true,filter:(_src,dest)=>!preservePatch || dest!==patch
     });
   }
   await fs.writeFile(marker,build);
 }
 if(stopping)throw Error("工作台正在退出");
 const args=[path.join(workspace,'src','gui.js'),'--no-open'];
 if(app.commandLine.hasSwitch('smoke-test'))args.push('--no-connect');
 const processHandle=spawn(node,args,{cwd:workspace,windowsHide:true,stdio:['ignore','ignore','pipe','ipc']});
 child=processHandle;let failure='';
 processHandle.stderr.on('data',chunk=>{failure=(failure+chunk.toString()).slice(-2000)});
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{processHandle.kill();reject(Error('工作台启动超时'))},45000);
  processHandle.once('error',error=>{clearTimeout(timer);reject(error)});
  processHandle.once('exit',()=>{clearTimeout(timer);location=null;starting=null;reject(Error('本地服务已退出'+(failure.includes('MODULE_NOT_FOUND')?'，运行组件缺失':'')))});
  processHandle.on('message',m=>{if(m.type!=='ready')return;const url=new URL(m.url);if(url.hostname!=='127.0.0.1'||url.protocol!=='http:'||!/^#[a-f0-9]{64}$/.test(url.hash))return;clearTimeout(timer);location=url;resolve(url)});
 });
}
function ready(){if(stopping)return Promise.reject(Error("工作台正在退出"));return location?Promise.resolve(location):(starting??=startEngine().catch(error=>{starting=null;throw error}))}
async function api(route,body,timeout=15000){
 const service=await ready();
 const res=await fetch(new URL('/api/'+route,service.origin),{method:body?'POST':'GET',headers:{'X-Session-Token':service.hash.slice(1),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(timeout)});
 const data=await res.json();if(!res.ok)throw Error(data.error||'请求失败');return data;
}
const panels=new Map();
function openLocalPanel(parent,kind,port){
 const origin='http://127.0.0.1:'+port;
 const existing=panels.get(kind);
 if(existing && existing.origin===origin){existing.window.show();existing.window.focus();return existing.ready}
 if(existing)existing.window.destroy();
 const panel=new BrowserWindow({parent,width:1120,height:780,show:false,title:'月蚀观测台 · '+kind,
   webPreferences:{partition:'persist:vesper-panels',sandbox:true,contextIsolation:true,nodeIntegration:false}});
 panel.removeMenu();
 panel.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 panel.webContents.session.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
 const restrict=(event,url)=>{if(new URL(url).origin!==origin)event.preventDefault()};
 panel.webContents.on('will-navigate',restrict);
 panel.webContents.on('will-redirect',restrict);
 const record={window:panel,origin};
 panels.set(kind,record);
 panel.once('closed',()=>{if(panels.get(kind)===record)panels.delete(kind)});
 record.ready=panel.loadURL(origin+'/').then(()=>panel.show()).catch(()=>{
   if(!panel.isDestroyed())panel.destroy();
   throw Error('管理面板尚未就绪，请先启动对应服务。');
 });
 return record.ready;
}
function bindStation(window){
 const introVoice=require('./intro-voice.cjs').createIntroVoice(path.join(app.getPath('userData'),'intro-voice'),body=>api('voice/preview',body,240000));
 ipcMain.handle('vesper:service',async(event,action,data)=>{
   if(event.sender!==window.webContents||event.senderFrame!==window.webContents.mainFrame||event.senderFrame.url!=='vesper://app/index.html')throw Error('窗口来源无效');
   if(['introVoiceState','readIntroVoice','generateIntroVoice'].includes(action))return introVoice(action,data);
   if(action==='panel'){
     const downloads={edge:'https://www.microsoft.com/edge/download',webview2:'https://developer.microsoft.com/microsoft-edge/webview2/',dotnet:'https://dotnet.microsoft.com/download/dotnet-framework',python:'https://www.python.org/downloads/',astrbot:'https://docs.astrbot.app/',wechat:'https://pc.weixin.qq.com/',codex:'https://openai.com/codex/',voice:'https://github.com/RVC-Boss/GPT-SoVITS',speech:'https://github.com/QwenAudio/SenseVoice'};
     if(data.kind==='dependency'&&Object.hasOwn(downloads,data.key))return shell.openExternal(downloads[data.key]);
     if(data.kind==='plugin')return openLocalPanel(window,'AstrBot',6185);
     throw Error('不支持的管理入口');
   }
   if(action==='quit'){app.quit();return}
   if(action==='open')return (await ready()).href;
   if(action==='album')return api('vesper/album');
   if(action==='personas')return api('vesper/personas');
   if(action==='save'&&ids.includes(data?.id))return api('personas/save',{id:data.id,name:data.name,text:data.text,category:''});
   if(action==='stars'&&ids.includes(data))return api('vesper/stars?id='+data);
   throw Error('未知工作台操作');
 });

}
async function stopStation(){
 stopping=true;
 const worker=child;
 if(!worker||worker.exitCode!==null||worker.signalCode)return;
 await new Promise(resolve=>{
   const timer=setTimeout(()=>{worker.kill()},10000);
   worker.once('exit',()=>{clearTimeout(timer);resolve()});
   worker.once('error',()=>{clearTimeout(timer);resolve()});
   if(worker.connected)worker.send({type:'close'},error=>{if(error)worker.kill()});
   else worker.kill();
 });
}
module.exports={bindStation,stopStation};
