const fs=require('node:fs');
const path=require('node:path');

module.exports=function installEmotionWindow(target){
  const read=file=>fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
  const gui=path.join(target,'src/gui.js');
  const server=read(gui),marker='  const uiSnapshot=';
  if(!server.includes(marker))throw Error('找不到工作台静态资源入口');
  const ui=read(path.join(__dirname,'emotion-window.js'));
  const icons=[...new Set(Array.from(ui.matchAll(/'[^']+':'(\d{2})'/g),m=>m[1]))];
  if(!icons.length)throw Error('没有心情表情资源');
  const routes=icons.map(id=>{
    if(!fs.existsSync(path.join(target,'vesper-stickers',id+'.webp')))throw Error('缺少表情 '+id);
    return "  files['/mood-"+id+".webp']='../vesper-stickers/"+id+".webp';";
  });
  fs.writeFileSync(gui,server.replace(marker,routes.join('\n')+'\n'+marker));
  fs.writeFileSync(path.join(target,'ui/companion-ui.js'),ui);
  const self=path.join(target,'ui/self-model-ui.js'),content=read(self);
  if(!content.includes('capabilities.open=true;'))throw Error('找不到能力目录');
  fs.writeFileSync(self,content.replace('capabilities.open=true;',''));
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),'\n'+read(path.join(__dirname,'emotion-window.css')));
};
