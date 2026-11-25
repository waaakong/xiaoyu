const {app, Menu, Tray, dialog}=require('electron');
const fs=require('node:fs');
const path=require('node:path');

function installWindowLifecycle(window,stopStation){
  const preferences=path.join(app.getPath('userData'),'window-close.json');
  const choices={ask:'每次询问',tray:'收起到托盘',quit:'退出程序'};
  let mode='ask',asking=false,stopping=false,allowedToExit=false,menu;
  try{const saved=JSON.parse(fs.readFileSync(preferences,'utf8'));if(Object.hasOwn(choices,saved.mode))mode=saved.mode}catch{}
  const tray=new Tray(path.join(__dirname,'icon.ico'));
  tray.setToolTip('伊蕾希娅 · 月蚀观测台');

  function restore(){
    if(window.isDestroyed()||stopping)return;
    if(window.isMinimized())window.restore();
    window.show();window.focus();
  }
  function setMode(value){
    mode=value;rebuildMenu();
    try{const temp=preferences+'.tmp';fs.writeFileSync(temp,JSON.stringify({mode}));fs.renameSync(temp,preferences)}catch{dialog.showErrorBox('关闭窗口偏好','本次选择已生效，但未能写入本机。')}
  }
  async function hasDraft(){
    if(window.webContents.isDestroyed())return false;
    const main=window.webContents.mainFrame;
    const frames=[main,...main.frames].filter(f=>f===main||f.url.startsWith('http://127.0.0.1:'));
    const results=await Promise.all(frames.map(f=>f.executeJavaScript(f===main?
      "typeof personaDrafts!=='undefined' && personaDrafts.size>0":
      "document.getElementById('unsavedIndicator')?.hidden===false").catch(()=>false)));
    return results.some(Boolean);
  }
  async function askUser(kind){
    const contents=window.webContents;
    if(!contents.isDestroyed() && !contents.isCrashed() && contents.getURL()==='vesper://app/index.html'){
      try{
        const answer=await contents.mainFrame.executeJavaScript(
          'window.showVesperCloseSheet('+JSON.stringify(kind)+')');
        if(answer && ['tray','quit','cancel','discard'].includes(answer.action))return answer;
      }catch{/* The renderer may be reloading; keep native window controls available. */}
    }
    const draft=kind==='draft';
    const result=await dialog.showMessageBox(window,draft?
      {type:'warning',message:'退出会丢弃未保存的修改。',buttons:['继续编辑','放弃修改并退出'],cancelId:0,defaultId:0}:
      {type:'question',message:'关闭观测台窗口？',buttons:['收起到托盘','退出程序','取消'],defaultId:0,cancelId:2,checkboxLabel:'记住选择'});
    return {action:(draft?['cancel','discard']:['tray','quit','cancel'])[result.response],remember:result.checkboxChecked};
  }
  async function closeRequest(source){
    if(asking||stopping||allowedToExit)return;
    asking=true;
    try{
      let action=source==='quit'?'quit':mode,remember=false;
      if(action==='ask'){
        restore();
        const answer=await askUser('choose');
        action=answer.action;remember=answer.remember;
      }
      if(action==='quit' && await hasDraft()){
        restore();const answer=await askUser('draft');
        if(answer.action!=='discard')return;
      }
      if(action!=='tray'&&action!=='quit')return;
      if(remember)setMode(action);
      if(action==='tray'){window.hide();return}
      stopping=true;
      try{await stopStation()}finally{allowedToExit=true;tray.destroy();app.quit()}
    }finally{asking=false}
  }
  function rebuildMenu(){
    menu=Menu.buildFromTemplate([
      {label:'打开月蚀观测台',click:restore},
      {label:'收起到托盘',click:()=>window.hide()},
      {type:'separator'},
      {label:'关闭窗口时',submenu:Object.entries(choices).map(([id,label])=>({label,type:'radio',checked:mode===id,click:()=>setMode(id)}))},
      {label:'退出并停止服务',click:()=>closeRequest('quit')}
    ]);
    tray.setContextMenu(menu);
  }
  rebuildMenu();tray.on('click',restore);tray.on('double-click',restore);
  window.on('close',event=>{if(!allowedToExit){event.preventDefault();void closeRequest('window')}});
  window.on('session-end',()=>{allowedToExit=true;void stopStation()});
  app.on('before-quit',event=>{if(!allowedToExit){event.preventDefault();void closeRequest('quit')}});
  app.on('second-instance',restore);
}
module.exports={installWindowLifecycle};
