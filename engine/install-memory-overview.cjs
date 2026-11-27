const fs=require('node:fs');
const path=require('node:path');

module.exports=function installMemoryOverview(target){
  const ui=path.join(target,'ui');
  const outputs=new Map();
  function update(file,changes){
    let text=fs.readFileSync(path.join(ui,file),'utf8');
    for(const [before,after] of changes){
      if(!text.includes(before))throw Error('记忆总览接入点已变化：'+file+' '+before.slice(0,60));
      text=text.replace(before,()=>after);
    }
    outputs.set(file,text);
  }
  const cognition=fs.readFileSync(path.join(ui,'cognition-ui.js'),'utf8');
  const start=cognition.indexOf("    if(page==='cognition'){metrics(target)");
  const end=cognition.indexOf("    if(page==='memories')",start);
  if(start<0||end<0)throw Error('记忆总览页面结构已变化');

  update('cognition-ui.js',[
    ['import {renderMemoryCatalog}',"import {renderMemoryOverview} from './memory-overview.js';\nimport {renderMemoryCatalog}"],
    ['getCatalog,showPage})','getCatalog,showPage,openMap})'],
    [cognition.slice(start,end),''],
    ["target.replaceChildren();const heading=",`target.replaceChildren();
    if(page==='cognition'){
      const changeRange=async(nextScope,nextPersona)=>{
        const previous=[scope,personaId];
        scope=nextScope;personaId=nextPersona;
        target.inert=true;
        try{if(!await load() && !target.hidden){[scope,personaId]=previous;render();}}
        finally{target.inert=false;}
        if(!target.hidden){
          const field=target.querySelector('select[aria-label="'+(previous[0]!==nextScope?'聊天范围':'观察人格')+'"]');
          (field?.closest('label')?.querySelector('[role=combobox]')||field)?.focus({preventScroll:true});
        }
      };
      renderMemoryOverview({target,data,scope,personaId,catalog:getCatalog(),node,button,api,viewText,changeRange,openMap,reload:load});
      return;
    }
    const heading=`]
  ]);
  update('app.js',[
    ['const cognitionUi=installCognition({','const cognitionUi=installCognition({openMap:range=>memoryMap.open(range),'],
    ['\ninstallMemoryStarMap({','\nconst memoryMap=installMemoryStarMap({']
  ]);
  update('memory-star-map.js',[
    ['import {createStarCanvas,starTypes}',"import {personaLabel} from './memory-overview.js';\nimport {createStarCanvas,starTypes}"],
    ['c.personas.map(p=>[p.id,p.name])','c.personas.map(p=>[p.id,personaLabel(p)])'],
    ['async function open(){await styled;catalogue();',`async function open(range){
    await styled;
    if(range){
      clearTimeout(debounce);
      scope=range.scope;personaId=range.personaId;
      query=until=runId='';cursor=0;search.value=date.value='';
      recallButton.textContent='最近一次召回';
      for(const type of enabledTypes)enabled.add(type);
      syncTypes();dirty=true;
    }
    catalogue();`]
  ]);
  for(const [file,text] of outputs)fs.writeFileSync(path.join(ui,file),text);
  fs.copyFileSync(path.join(__dirname,'memory-overview.js'),path.join(ui,'memory-overview.js'));
  fs.appendFileSync(path.join(ui,'vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'memory-overview.css'),'utf8'));
};
