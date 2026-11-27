const fs=require('node:fs');
const path=require('node:path');

module.exports=function installMemoryLibrary(target){
  const ui=path.join(target,'ui');
  function patch(file,changes){
    let source=fs.readFileSync(file,'utf8');
    for(const [from,to] of changes){
      if(!source.includes(from))throw Error('记忆库接入点已变化：'+from.slice(0,60));
      source=source.replace(from,()=>to);
    }
    fs.writeFileSync(file,source);
  }
  patch(path.join(ui,'cognition-ui.js'),[
    ["import {renderMemoryCatalog} from './memory-catalog-ui.js';","import {installMemoryLibrary} from './memory-library.js';"],
    ["  function table(headers,rows)",`  const library=installMemoryLibrary({target:sections.get('memories'),node,button,api,viewText,getCatalog,openMap,
    setRange:(chat,person)=>{scope=chat;personaId=person;}
  });
  function table(headers,rows)`],
    ["    if(page==='memories'){renderMemoryCatalog({target,catalog:data.catalog,node,button,api,viewText,notice});}",''],
    ["const n=++seq;try{const result=await api('cognition?",`const n=++seq;try{
    if(targetPage==='memories'){
      await library(scope,personaId);
      if(n!==seq||!isCurrent())return false;
      page=targetPage;return true;
    }
    const result=await api('cognition?`]
  ]);
  patch(path.join(ui,'memory-star-map.js'),[
    ["query=until=runId='';cursor=0;search.value=date.value='';","query=range.query||'';until=runId='';cursor=0;search.value=query;date.value='';"],
    ['for(const type of enabledTypes)enabled.add(type);\n      syncTypes();dirty=true;',
      'enabled.clear();for(const type of enabledTypes)if(!range.type||type===range.type)enabled.add(type);\n      syncTypes();dirty=true;']
  ]);
  patch(path.join(target,'src/memory-catalog.js'),[
    ["(!query||(n.title+' '+n.body+", "(!query||(n.id+' '+(n.owner||'')+' '+n.title+' '+n.body+"]
  ]);
  patch(path.join(target,'src/gui.js'),[["'star-map-canvas.js','memory-overview.js'","'star-map-canvas.js','memory-overview.js','memory-library.js'"]]);
  fs.copyFileSync(path.join(__dirname,'memory-library.js'),path.join(ui,'memory-library.js'));
  fs.appendFileSync(path.join(ui,'vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'memory-library.css'),'utf8'));
};
