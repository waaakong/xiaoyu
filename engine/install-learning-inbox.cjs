const fs=require('node:fs');
const path=require('node:path');

module.exports=function installLearningInbox({target,rewrite}){
  for(const [dir,file] of [['ui','learning-inbox.js'],['src','learning-inbox-route.js']])
    fs.copyFileSync(path.join(__dirname,file),path.join(target,dir,file));
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'learning-inbox.css'),'utf8'));
  rewrite('src/gui.js',"'knowledge-shelf.js','continuity-desk.js'","'knowledge-shelf.js','continuity-desk.js','learning-inbox.js'");
  rewrite('src/gui.js',"import {readPersonaArchive","import {readLearningInbox,readCandidate,compareDraft,applyDraft,saveLearningSettings} from './learning-inbox-route.js';\nimport {readPersonaArchive");
  rewrite('src/gui.js',"if(route==='/api/continuity/spaces'){",`if(route==='/api/learning-inbox'){json(200,readLearningInbox(runtime,url.searchParams));return;}
      if(route==='/api/learning-inbox/candidate'){json(200,readCandidate(runtime,url.searchParams.get('id')));return;}
      if(route==='/api/learning-inbox/draft'){json(200,compareDraft(runtime,hostRuntime,url.searchParams.get('id')));return;}
      if(route==='/api/continuity/spaces'){`);
  rewrite('src/gui.js',"if(route.startsWith('/api/notebook/')){",`if(route==='/api/learning-inbox/apply'){json(200,applyDraft(runtime,hostRuntime,body));return;}
        if(route==='/api/learning-inbox/settings'){json(200,saveLearningSettings(runtime,body));return;}
        if(route==='/api/learning-inbox/cancel'){
          const task=runtime.learningQueue.active;
          if(!task||task.id!==body.id)throw Error('任务状态已改变，请刷新。');
          task.controller.abort();await task.done;json(200,{ok:true});return;
        }
        if(route.startsWith('/api/notebook/')){`);
  rewrite('src/cognition.js',"if(action==='approve'){if(d.status!=='pending')throw Error('候选已经处理');","if(action!=='revoke'&&d.status!=='pending')throw Error('候选已经处理');if(action==='approve'){");
  const page='ui/cognition-ui.js',source=fs.readFileSync(path.join(target,page),'utf8');
  const start=source.indexOf("    if(page==='learning'){"),end=source.indexOf("    if(page==='recall'){",start);
  if(start<0||end<0)throw Error('找不到旧审核页面');
  rewrite(page,source.slice(start,end),'');
  rewrite(page,'import {installContinuityDesk}',"import {installLearningInbox} from './learning-inbox.js';\nimport {installContinuityDesk}");
  rewrite(page,'  const continuity=installContinuityDesk',`  const inbox=installLearningInbox({target:sections.get('learning'),node,button,getCatalog,edit,viewText,notice,api,reload:()=>load({targetPage:'learning'})});
  const continuity=installContinuityDesk`);
  rewrite(page,"    if(targetPage==='continuity'){",`    if(targetPage==='learning'){
      const result=await api(inbox.route());
      if(n!==seq||!isCurrent())return false;
      page=targetPage;inbox.render(result);return true;
    }
    if(targetPage==='continuity'){`);
};
