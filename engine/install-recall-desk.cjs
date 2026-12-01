const fs = require('node:fs');
const path = require('node:path');

module.exports = function installRecallDesk({target,rewrite}) {
  fs.copyFileSync(path.join(__dirname,'recall-desk.js'),path.join(target,'ui/recall-desk.js'));
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'recall-desk.css'),'utf8'));
  rewrite('src/gui.js',"'memory-overview.js'","'memory-overview.js','recall-desk.js'");
  rewrite('src/gui.js',"if(route==='/api/learning-inbox'){",`if(route==='/api/memory/recall-history'){
        const scope=url.searchParams.get('scope')||'', persona=url.searchParams.get('personaId')||'';
        if(scope)runtime.assertScope(scope);
        const rows=runtime.store.db.prepare("SELECT id,created,scope,personaId,data FROM recall_runs WHERE (?='' OR scope=?) AND (?='' OR personaId=?) ORDER BY created DESC,rowid DESC LIMIT 100").all(scope,scope,persona,persona);
        json(200,rows.map(row=>({...row,data:JSON.parse(row.data)})));return;
      }
      if(route==='/api/learning-inbox'){`);
  rewrite('src/runtime.js','群召回预览需要指定成员QQ号','请填写有效的群成员微信 ID');
  rewrite('src/runtime.js','return {memory:session.memory','return {personaId:p.personaId,memory:session.memory');
  // Only enrich transient previews. Recorded traces retain their existing fields.
  rewrite('src/living-memory.js','this.used+=text.length;this.entries.push(entry);','if(this.preview)entry.previewText=text.trim();this.used+=text.length;this.entries.push(entry);');
  rewrite('src/living-memory.js','if(prefix===\'fact\'){const m=this.store.memory(Number(local));entry.fingerprint',`if(this.preview && prefix==='fact'){
      const offset=line.indexOf(' '+n.title+': ');
      if(offset>=0)entry.previewBody=line.slice(offset+n.title.length+3).trim();
    }
    if(prefix==='fact'){const m=this.store.memory(Number(local));entry.fingerprint`);
  rewrite('src/living-memory.js','{notes:false});this.memory+=extra.text','{notes:false,preview:this.preview});this.memory+=extra.text');
  rewrite('src/cognition.js','budget,{notes=true}={})','budget,{notes=true,preview=false}={})');
  rewrite('src/cognition.js','text+=value;refs.push(ref);','text+=value;refs.push(preview?{...ref,previewText:value.trim(),chars:value.length}:ref);');
  const page='ui/cognition-ui.js', source=fs.readFileSync(path.join(target,page),'utf8');
  const start=source.indexOf("    if(page==='recall'){"),end=source.indexOf("    if(page==='usage'){",start);
  if(start<0||end<0)throw Error('未找到记忆检索调试入口');
  rewrite(page,source.slice(start,end),'');
  rewrite(page,'import {installLearningInbox}',"import {renderRecallDesk} from './recall-desk.js';\nimport {installLearningInbox}");
  rewrite(page,"    if(targetPage==='learning'){",`    if(targetPage==='recall'){
      if(!isCurrent())return false;
      page=targetPage;renderRecallDesk({target:sections.get(page),catalog:getCatalog(),scope,personaId,node,button,api,viewText});return true;
    }
    if(targetPage==='learning'){`);
};
