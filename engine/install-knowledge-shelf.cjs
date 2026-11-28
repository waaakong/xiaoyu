const fs=require('node:fs');
const path=require('node:path');

module.exports=function installShelf({target,rewrite}){
  const ui=path.join(target,'ui');
  fs.copyFileSync(path.join(__dirname,'knowledge-shelf.js'),path.join(ui,'knowledge-shelf.js'));
  fs.appendFileSync(path.join(ui,'vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'knowledge-shelf.css'),'utf8'));
  rewrite('src/gui.js',"'note-shelf.js','lunar-date.js'","'note-shelf.js','lunar-date.js','knowledge-shelf.js'");
  rewrite('ui/cognition-ui.js',"import {renderNotesDesk}","import {installKnowledgeShelf} from './knowledge-shelf.js';\nimport {renderNotesDesk}");
  rewrite('ui/cognition-ui.js','  function table(headers,rows)',`  const knowledge=installKnowledgeShelf({target:sections.get('knowledge'),node,button,api,getCatalog,viewText,edit,openMap,notice,kinds,
    reload:()=>load({targetPage:'knowledge'}),
    changeRange:async(chat,person)=>{
      const desk=sections.get('knowledge'),previous=[scope,personaId];
      scope=chat;personaId=person;desk.inert=true;
      try{
        if(!await load()&&!desk.hidden){[scope,personaId]=previous;await load();}
      }finally{desk.inert=false;}
    }});
  function table(headers,rows)`);
  const original=fs.readFileSync(path.join(ui,'cognition-ui.js'),'utf8').split('\n').find(s=>s.trimStart().startsWith("if(page==='knowledge')"));
  if(!original)throw Error('找不到旧知识页面');
  rewrite('ui/cognition-ui.js',original,'');
  rewrite('ui/cognition-ui.js',"    if(targetPage==='notebook'){",`    if(targetPage==='knowledge'){
      const rows=await api('knowledge/notes?'+new URLSearchParams({scope,personaId}));
      if(n!==seq||!isCurrent())return false;
      page=targetPage;knowledge(rows,scope,personaId);return true;
    }
    if(targetPage==='notebook'){`);
  rewrite('ui/app.js','function edit(title,fields',`import {bindLunarInput} from './lunar-date.js';
function edit(title,fields`);
  rewrite('ui/app.js',"$('editorFields').append(label);}form.onsubmit",`$('editorFields').append(label);
    if(f.type==='date'){
      const diary=f.diarySources||f.name==='diaryDate';
      bindLunarInput({node,api,input,title:diary?'选择日记日期':f.label.replace(/（.*?）/g,''),
        range:diary?()=>({scope:$('edit-scope')?.value||'',personaId:$('edit-personaId')?.value||''}):undefined});
    }
  }form.onsubmit`);
  rewrite('ui/memory-star-map.js',"import {createStarCanvas,starTypes}","import {bindLunarInput} from './lunar-date.js';\nimport {createStarCanvas,starTypes}");
  rewrite('ui/memory-star-map.js',"  const clear=button('重置筛选'",`  const syncDate=bindLunarInput({node,api,input:date,title:'选择截至日期'});
  const clear=button('重置筛选'`);
  for(const before of ["search.value='';date.value='';","search.value=query;date.value='';"])
    rewrite('ui/memory-star-map.js',before,before+'syncDate();');
};
