const fs=require('fs');
const path=require('path');

module.exports=function installNoteShelf(target){
  function patch(name,changes){
    const file=path.join(target,name);let s=fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
    for(const [from,to] of changes){if(!s.includes(from))throw Error('手记接入点已变化：'+from.slice(0,65));s=s.replace(from,()=>to);}
    fs.writeFileSync(file,s);
  }
  patch('src/notebook.js',[
    ["const note=this.store.cognition.notes({scope,personaId}).find(n=>n.id===row.noteId);return note?{...row,text:note.text,title:note.title}:null;",
     `const note=this.db.prepare("SELECT * FROM memory_notes WHERE id=? AND scope=? AND personaId=? AND status='active'").get(row.noteId,scope,personaId);
    if(!note||!this.store.cognition.sourceAllowed(note.sourceId,scope)||!this.store.cognition.validSources('note',note.id,scope))return null;
    const sources=this.db.prepare("SELECT messageId FROM cognition_sources WHERE ownerKind='note' AND ownerId=?").all(note.id).map(s=>s.messageId);
    return {...row,text:note.text,title:note.title,sources:[...new Set([note.sourceId,...sources].filter(id=>id!=null))]};`],
    ['dashboard(){return {...this.queue.dashboard()', 'dashboard(date){return {...this.queue.dashboard()'],
    ["this.db.prepare('SELECT * FROM notebook_entries ORDER BY date DESC LIMIT 500').all()", "(date?this.db.prepare('SELECT * FROM notebook_entries WHERE date=? ORDER BY scope,personaId').all(date):this.db.prepare('SELECT * FROM notebook_entries ORDER BY date DESC LIMIT 500').all())"],
    ["const old=this.store.cognition.notes({scope,personaId}).find(n=>n.id===entry.noteId);this.store.cognition.saveNote(", "const old=this.db.prepare('SELECT * FROM memory_notes WHERE id=?').get(entry.noteId);this.saveManualNote("],
    [";this.db.prepare('UPDATE notebook_entries SET edited=1 WHERE id=?').run(entry.id);return this.entry", ";return this.entry"],
    ["  edit({scope,personaId,date,text})",`  saveManualNote(body){
    const c=this.store.cognition;
    this.db.exec('SAVEPOINT edit_manual_note');
    try{
      const linked=body.id&&this.db.prepare('SELECT id FROM notebook_entries WHERE noteId=?').get(body.id);
      const previous=body.id&&this.db.prepare("SELECT sourceId FROM memory_notes WHERE id=? AND domain='notebook'").get(body.id);
      if(linked||(previous&&Number(previous.sourceId)===Number(body.sourceId))){
        const sources=this.db.prepare("SELECT messageId FROM cognition_sources WHERE ownerKind='note' AND ownerId=?").all(body.id);
        body={...body,sourceIds:[...new Set([...sources.map(s=>s.messageId),...(body.sourceIds||[])])]};
      }
      const saved=c.saveNote(body);
      if(linked)this.db.prepare('UPDATE notebook_entries SET edited=1 WHERE noteId=?').run(body.id);
      this.db.exec('RELEASE edit_manual_note');return saved;
    }catch(error){this.db.exec('ROLLBACK TO edit_manual_note; RELEASE edit_manual_note');throw error;}
  }
  edit({scope,personaId,date,text})`],
    ["if(existing?.edited&&automatic)", "if(existing?.edited&&(automatic||!force))"]
  ]);
  patch('src/gui.js',[
    ["'memory-library.js','people-dossier.js'", "'memory-library.js','people-dossier.js','note-shelf.js','lunar-date.js'"],
    ["if(route==='/api/notebook'){json(200,runtime.notebook.dashboard());return;}",`if(route==='/api/notebook/notes'||route==='/api/knowledge/notes'){
        const scope=url.searchParams.get('scope')||'',personaId=url.searchParams.get('personaId')||'';
        if(scope)runtime.assertScope(scope);
        const link=runtime.store.db.prepare('SELECT date FROM notebook_entries WHERE noteId=? AND scope=? AND personaId=?');
        const refs=runtime.store.db.prepare("SELECT messageId FROM cognition_sources WHERE ownerKind='note' AND ownerId=?");
        const domain=route==='/api/knowledge/notes'?'knowledge':'notebook';
        json(200,runtime.store.cognition.notes({scope,personaId,domain}).map(n=>({...n,date:domain==='notebook'?link.get(n.id,n.scope,n.personaId)?.date:undefined,
          sources:[...new Set([n.sourceId,...refs.all(n.id).map(s=>s.messageId)].filter(id=>id!=null))]})));return;
      }
      if(route==='/api/notebook/dates'){
        const month=url.searchParams.get('month'),scope=url.searchParams.get('scope')||'',personaId=url.searchParams.get('personaId')||'';
        if(!/^\\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error('月份无效');
        if(scope)runtime.assertScope(scope);
        const rows=runtime.store.db.prepare("SELECT scope,personaId,date FROM notebook_entries WHERE date BETWEEN ? AND ? AND (?='' OR scope=?) AND (?='' OR personaId=?)").all(month+'-01',month+'-31',scope,scope,personaId,personaId);
        json(200,[...new Set(rows.filter(r=>runtime.notebook.entry(r.scope,r.personaId,r.date)).map(r=>r.date))]);return;
      }
      if(route==='/api/notebook'){json(200,runtime.notebook.dashboard(url.searchParams.get('date')));return;}`],
    ["if(op==='note/save')json(200,c.saveNote(body))","if(op==='note/save')json(200,runtime.notebook.saveManualNote(body))"]
  ]);
  const cu=fs.readFileSync(path.join(target,'ui/cognition-ui.js'),'utf8');
  patch('ui/cognition-ui.js',[
    ["import {installPeopleDossier}", "import {renderNotesDesk} from './note-shelf.js';\nimport {installPeopleDossier}"],
    ["getCatalog,showPage,openMap})","getCatalog,showPage,openMap,openDiary})"],
    [cu.split('\n').find(l=>l.includes("if(page==='notebook'){target.append(")).trim(),''],
    ["domain==='observation'?(note?'编辑观察':'记录观察'):note?", "domain==='notebook'?(note?'编辑手记':'手写笔记'):domain==='observation'?(note?'编辑观察':'记录观察'):note?"],
    ["options:domain==='observation'?", "options:['observation','notebook'].includes(domain)?"],
    ["内容是资料，不改变权限。');}",`内容是资料，不改变权限。');
    if(domain==='notebook'){
      const kind=document.getElementById('edit-kind');
      const toggle=()=>{for(const id of ['edit-scheduledAt','edit-state'])document.getElementById(id).closest('label').hidden=kind.value!=='upcoming';};
      kind.addEventListener('change',toggle);toggle();
    }
  }`],
    ["if(targetPage==='people'){",`if(targetPage==='notebook'){
      const notes=await api('notebook/notes?'+new URLSearchParams({scope,personaId}));
      if(n!==seq||!isCurrent())return false;
      page=targetPage;
      renderNotesDesk({target:sections.get(page),notes,scope,personaId,getCatalog,node,button,edit,noteEditor,api,viewText,openDiary,openMap,
        reload:()=>load(),changeRange:async(chat,person)=>{const old=[scope,personaId];scope=chat;personaId=person;if(!await load()&&seq===n+1){[scope,personaId]=old;return false;}return true;}});
      return true;
    }
    if(targetPage==='people'){`]
  ]);
  const p=fs.readFileSync(path.join(target,'ui/publishing-ui.js'),'utf8').replaceAll('\r\n','\n');
  const diary=p.slice(p.indexOf('  function diary(data)'),p.indexOf('  function draftEditor'));
  if(!diary.startsWith('  function diary(data)'))throw Error('日记渲染入口已变化');
  patch('ui/publishing-ui.js',[
    ["import {notebookControls,notebookPlanFields,notebookPlanValues} from './notebook-controls.js';","import {installDiaryReader} from './note-shelf.js';"],
    ["filterDate='',filterScope='',filterPersona='',",''],
    ["  async function load(id,",`  const reader=installDiaryReader({target:pages.diary,api,node,button,edit,notice,viewText,getCatalog,refresh:()=>refresh('diary')});
  async function load(id,`],
    ["id==='qzone'?'qzone':'notebook'", "id==='qzone'?'qzone':reader.route()"],
    ["else diary(data);","else reader.render(data);"],
    [diary,''],
    [p.slice(p.lastIndexOf('\n}')), "\n  return {openDiary(ref){reader.select(ref);return showPage('diary',ctx=>load('diary',ctx));}};\n}\n"]
  ]);
  patch('ui/app.js',[
    ['installCognition({openMap:', 'installCognition({openDiary:ref=>publishing.openDiary(ref),openMap:'],
    ['\ninstallPublishing({','\nconst publishing=installPublishing({']
  ]);
  fs.copyFileSync(path.join(__dirname,'note-shelf.js'),path.join(target,'ui/note-shelf.js'));
  fs.copyFileSync(path.join(__dirname,'lunar-date.js'),path.join(target,'ui/lunar-date.js'));
  patch('ui/notebook-controls.js',[[' · 已保存 ',' · 当日已保存 ']]);
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'note-shelf.css'),'utf8'));
};
