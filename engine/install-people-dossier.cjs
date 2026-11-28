const fs=require('fs');
const path=require('path');

module.exports=function installPeopleDossier(target){
  function patch(name,pairs){
    const file=path.join(target,name);
    let text=fs.readFileSync(file,'utf8');
    for(const [from,to] of pairs){
      if(!text.includes(from))throw Error('人物档案接入点已变化：'+from.slice(0,70));
      text=text.replace(from,()=>to);
    }
    fs.writeFileSync(file,text);
  }
  const cognition=fs.readFileSync(path.join(target,'ui/cognition-ui.js'),'utf8');
  const old=cognition.split('\n').find(line=>line.includes("if(page==='people'){const persons="));
  if(!old)throw Error('找不到原人物记忆页面');
  patch('ui/cognition-ui.js',[
    ["import {installMemoryLibrary}", "import {installPeopleDossier} from './people-dossier.js';\nimport {installMemoryLibrary}"],
    [old,''],
    ["  function table(headers,rows)",`  const peopleDesk=installPeopleDossier({target:sections.get('people'),getCatalog,node,button,api,viewText,noteEditor,openMap,
    reload:()=>load({targetPage:'people'}),setRange:(chat,person)=>{scope=chat;personaId=person;}
  });
  function table(headers,rows)`],
    ["if(targetPage==='memories'){",`if(targetPage==='people'){
      const range=new URLSearchParams({scope,personaId,projection:'people'});
      const records=await api('memory/catalog?'+range);
      if(n!==seq||!isCurrent())return false;
      page=targetPage;peopleDesk(records,scope,personaId);return true;
    }
    if(targetPage==='memories'){`],
    ["function noteEditor(note,domain='note',text='')","function noteEditor(note,domain='note',text='',defaultScope=scope)"],
    ["value:note?.scope??scope","value:note?.scope??defaultScope"],
    ["value:note?.personaId??personaId??'default'","value:note?.personaId??(personaId||'default')"],
    ["note?'编辑笔记':'新建'+", "domain==='observation'?(note?'编辑观察':'记录观察'):note?'编辑笔记':'新建'+"],
    ["},'仅在选定的角色和聊天内使用。日记可按需检索", "},domain==='observation'?'观察保存在所选聊天和人格中。群聊观察归入群聊记录。':'仅在选定的角色和聊天内使用。日记可按需检索"],
    ["options:personaOptions(),value:note?.personaId","options:domain==='observation'?getCatalog().personas.map(p=>[p.id,personaLabel(p)]):personaOptions(),value:note?.personaId"],
    ["import {renderMemoryOverview}", "import {renderMemoryOverview,personaLabel}"]
  ]);
  patch('src/gui.js',[
    ["'memory-overview.js','memory-library.js'", "'memory-overview.js','memory-library.js','people-dossier.js'"],
    ["json(200,runtime.store.catalog.page({platform:runtime.platform,account,scope,personaId,policy:s=>runtime.configPolicy(s)},params));return;",
    `const context={platform:runtime.platform,account,scope,personaId,policy:s=>runtime.configPolicy(s)};
      if(params.projection==='people'){
        const noteById=runtime.store.db.prepare("SELECT * FROM memory_notes WHERE id=? AND domain='observation' AND status='active'");
        const rows=runtime.store.catalog.list(context).filter(r=>(!scope||r.scope===scope)&&(!personaId||r.personaId===personaId||!r.personaId)&&
          (r.id.startsWith('fact:')||r.id.startsWith('archive:')||r.domain==='observation'));
        json(200,rows.map(r=>({id:r.id,title:r.title,body:r.body,type:r.type,scope:r.scope,owner:r.owner,personaId:r.personaId,
          permission:r.permission,sources:r.sources,note:r.domain==='observation'?noteById.get(r.id.slice(5)):undefined})));return;
      }
      json(200,runtime.store.catalog.page(context,params));return;`]
  ]);
  fs.copyFileSync(path.join(__dirname,'people-dossier.js'),path.join(target,'ui/people-dossier.js'));
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'people-dossier.css'),'utf8'));
};
