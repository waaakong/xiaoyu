const fs=require('node:fs');
const path=require('node:path');

module.exports=function installVideoDesk(target){
  const file=path.join(target,'ui/life-ui.js');
  let source=fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
  function change(from,to){
    if(!source.includes(from))throw Error('视频观测台接入点已变化：'+from.slice(0,80));
    source=source.replace(from,()=>to);
  }
  change("import {renderVideoBrowse}", "import {installVideoDesk}");
  change("map(x=>[x.id,x.name]);", "map(x=>[x.id,({default:'原版',campus:'校园版'}[x.id]||x.id)+' · '+x.name]);");
  change("function videoSettings(c){edit('视频观察与限额',[",`function videoSettings(c,group,modal){
    const groups={
      browse:['浏览与采样',['platform','scope','personaId','keywords','maxCandidates','deepRead','sampleSeconds','frameLimit','asr'],'采样参数用于短时观察。'],
      budget:['预算与缓存',['roundMinutes','dailyMinutes','dailyCalls','dailyTokenLimit','retentionDays'],'两种模式共用滚动 24 小时预算。'],
      auto:['定时与分享',['autoEnabled','intervalMinutes','autoShare','shareScope','shareDailyLimit'],'自动分享还需要主动陪伴和目标聊天的授权。']
    };
    const [title,names,hint]=groups[group];
    const fields=[`);
  const fieldsEnd=source.indexOf('  ],async v=>{for(const k',source.indexOf('function videoSettings'));
  const shareStart=source.indexOf('  async function share',fieldsEnd);
  if(fieldsEnd<0||shareStart<0)throw Error('找不到采样设置字段');
  source=source.slice(0,fieldsEnd)+`    ].filter(f=>names.includes(f.name));
    modal(title,fields,async v=>{
      for(const f of fields)if(f.type==='number')v[f.name]=Number(v[f.name]);
      await api('video/settings',v);await refresh('video');
    },hint,'保存设置');
  }\n`+source.slice(shareStart);
  change("},p.scope+'\\n\\n'+p.text+'\\n\\n'+p.notice);","},p.scope+'\\n\\n'+p.text+'\\n\\n'+p.notice,'确认发送');");
  change("},'当前只准备本地草稿，下一步再次显示完整内容。');","},'核对接收聊天和内容后，再确认发送。','预览分享');");
  const start=source.indexOf('  function renderVideo(d)'),end=source.indexOf('  const timer=',start);
  if(start<0||end<0)throw Error('找不到视频页面渲染函数');
  source=source.slice(0,start)+"  const renderVideo=installVideoDesk({video,node,button,edit,notice,viewText,api,refresh,label,stamp,getCatalog,people,settings:videoSettings,share});\n"+source.slice(end);
  fs.writeFileSync(file,source);
  fs.copyFileSync(path.join(__dirname,'video-desk.js'),path.join(target,'ui/video-browse-ui.js'));
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'video-desk.css'),'utf8'));
};
