const fs=require('node:fs');
const path=require('node:path');

module.exports=function installContinuityDesk({target,rewrite}){
  const ui=path.join(target,'ui');
  fs.copyFileSync(path.join(__dirname,'continuity-desk.js'),path.join(ui,'continuity-desk.js'));
  fs.appendFileSync(path.join(ui,'vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'continuity-desk.css'),'utf8'));
  rewrite('src/gui.js',"'lunar-date.js','knowledge-shelf.js'","'lunar-date.js','knowledge-shelf.js','continuity-desk.js'");
  rewrite('src/gui.js',"if(route==='/api/notebook/notes'||",`if(route==='/api/continuity/spaces'){json(200,runtime.store.continuity.list());return;}
      if(route==='/api/notebook/notes'||`);
  rewrite('src/continuity.js',"if(body.id&&!old)throw Error('续聊空间不存在');",`if(body.id&&!old)throw Error('共享规则不存在');
    if(old&&body.revision!=null&&body.revision!==old.revision)throw Error('共享范围已变更，请关闭窗口并刷新规则。');`);
  rewrite('src/continuity.js','enabled=1,revision=continuity_spaces.revision+1','enabled=CASE WHEN ? THEN 1 ELSE continuity_spaces.enabled END,revision=continuity_spaces.revision+1');
  rewrite('src/continuity.js','run(id,name.trim(),account,String(owner),personaId);','run(id,name.trim(),account,String(owner),personaId,body.resume===true?1:0);');
  rewrite('src/continuity.js',"old?'updated':'created'","old?(body.resume===true&&!old.enabled?'resumed':'updated'):'created'");
  rewrite('ui/workspace-copy.js','管理明确发布给其他聊天的续聊内容；原始对话不会自动跨聊。','指定哪些聊天可为同一人的回复提供上下文。');
  const file='ui/cognition-ui.js',source=fs.readFileSync(path.join(target,file),'utf8');
  for(const start of ['function continuityEditor(space)',"if(page==='continuity'){"]){
    const line=source.split('\n').find(s=>s.trimStart().startsWith(start));
    if(!line)throw Error('找不到跨聊共享接入点：'+start);
    rewrite(file,line,'');
  }
  rewrite(file,'import {installKnowledgeShelf}',"import {installContinuityDesk} from './continuity-desk.js';\nimport {installKnowledgeShelf}");
  rewrite(file,'  const knowledge=installKnowledgeShelf',`  const continuity=installContinuityDesk({target:sections.get('continuity'),node,button,api,viewText,edit,getCatalog,reload:()=>load({targetPage:'continuity'})});
  const knowledge=installKnowledgeShelf`);
  rewrite(file,"    if(targetPage==='knowledge'){",`    if(targetPage==='continuity'){
      const rules=await api('continuity/spaces');
      if(n!==seq||!isCurrent())return false;
      page=targetPage;continuity(rules);return true;
    }
    if(targetPage==='knowledge'){`);
};
