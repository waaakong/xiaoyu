const fs=require('node:fs');
const path=require('node:path');

module.exports=function installArchiveDesk({target,rewrite}){
  fs.copyFileSync(path.join(__dirname,'archive-desk.js'),path.join(target,'ui/memory-archive-ui.js'));
  fs.copyFileSync(path.join(__dirname,'archive-review.js'),path.join(target,'src/archive-review.js'));
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'archive-desk.css'),'utf8'));
  const page='ui/cognition-ui.js';
  rewrite(page,'import {renderArchive}', 'import {installArchiveDesk}');
  rewrite(page,'  const inbox=installLearningInbox',`  const archives=installArchiveDesk({target:sections.get('archive'),api,node,button,edit,viewText,notice,getCatalog,
    reload:()=>load({targetPage:'archive'}),setRange:(s,p)=>{scope=s;personaId=p;}});
  const inbox=installLearningInbox`);
  rewrite(page,"    if(page==='archive'){renderArchive({target,data,scope,personaId,api,node,button,edit,viewText,notice,reload:load});}",'');
  rewrite(page,"    if(targetPage==='learning'){",`    if(targetPage==='archive'){
      const result=await api(archives.route(scope,personaId));
      if(n!==seq||!isCurrent())return false;
      page=targetPage;archives.render(result,scope,personaId);return true;
    }
    if(targetPage==='learning'){`);
  rewrite('src/gui.js','import {readLearningInbox',"import {reviewArchiveSnapshot} from './archive-review.js';\nimport {readLearningInbox");
  rewrite('src/gui.js',"if(route==='/api/memory-archive/versions'){",`if(route==='/api/memory-archive/desk'){
        const p=url.searchParams,scope=p.get('scope')||'';
        if(scope)runtime.assertScope(scope);
        const archive=runtime.store.archive.dashboard({scope,personaId:p.get('personaId')||'',reviewStatus:p.get('status')==='active'?'active':'pending',pageIndex:Number(p.get('page'))});
        json(200,{archive,budget:runtime.memoryConsolidation.budget()});return;
      }
      if(route==='/api/memory-archive/versions'){`);
  rewrite('src/gui.js','json(200,a.review(body))','json(200,reviewArchiveSnapshot(a,body))');
  rewrite('src/memory-archive.js','rows=this.rows({...filter,pending:true});return',`rows=this.rows({...filter,pending:true});
    const selected=filter.reviewStatus?rows.filter(row=>row.status===filter.reviewStatus):rows;
    const size=filter.reviewStatus?15:200;
    const pages=Math.max(1,Math.ceil(selected.length/size));
    const page=Math.max(0,Math.min(pages-1,Number.isInteger(filter.pageIndex)?filter.pageIndex:0));
    return`);
  rewrite('src/memory-archive.js','items:rows.slice(0,200).map','page,pages,items:selected.slice(page*size,(page+1)*size).map');
};
