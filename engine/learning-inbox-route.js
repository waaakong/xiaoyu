import {createHash} from 'node:crypto';

function effectiveSettings(runtime){
  const pairs=new Map();
  const key=r=>JSON.stringify([r.scope,r.personaId]);
  for(const row of runtime.learningQueue.settings()){
    pairs.set(key(row),{scope:row.scope,personaId:row.personaId,enabled:!!row.enabled,diary:!!row.diary&&!runtime.notebook.wasPlanDeleted(row.scope,row.personaId)});
  }
  for(const plan of runtime.notebook.settings()){
    const record=pairs.get(key(plan))||{scope:plan.scope,personaId:plan.personaId,enabled:false};
    record.diary=!!plan.enabled;pairs.set(key(plan),record);
  }
  return [...pairs.values()];
}

export function readLearningInbox(runtime,params){
  const db=runtime.store.db,scope=params.get('scope')||'',person=params.get('personaId')||'';
  if(scope)runtime.assertScope(scope);
  const condition="(?='' OR scope=?) AND (?='' OR personaId=?)",range=[scope,scope,person,person];
  const candidates=db.prepare(`SELECT id,scope,personaId,text,status,created,
    (sourceId IS NOT NULL)+(SELECT count(*) FROM cognition_sources s
       WHERE s.ownerKind='delta' AND s.ownerId=d.id AND s.messageId IS NOT d.sourceId) AS sourceCount
    FROM persona_deltas d WHERE `+condition+' ORDER BY created DESC,rowid DESC').all(...range);
  const drafts=db.prepare("SELECT id,personaId,name,created,substr(text,1,160) AS excerpt FROM persona_drafts WHERE (?='' OR personaId=?) ORDER BY created DESC,rowid DESC").all(person,person);
  const jobs=db.prepare('SELECT id,scope,personaId,kind,status,estimate,error,created FROM learning_jobs WHERE '+condition+' ORDER BY created DESC,rowid DESC LIMIT 100').all(...range);
  return {candidates,drafts,jobs,settings:effectiveSettings(runtime),activeId:runtime.learningQueue.active?.id};
}

export function readCandidate(runtime,id){
  const {store}=runtime,c=store.cognition;
  const row=store.db.prepare('SELECT * FROM persona_deltas WHERE id=?').get(id);
  if(!row)throw Error('候选已移除，请刷新。');
  const refs=store.db.prepare("SELECT messageId FROM cognition_sources WHERE ownerKind='delta' AND ownerId=? ORDER BY messageId").all(id);
  const ids=[...new Set([row.sourceId,...refs.map(r=>r.messageId)].filter(i=>i!=null))];
  const valid=c.sourceAllowed(row.sourceId,row.scope)&&c.validSources('delta',id,row.scope);
  const base=store.persona(row.personaId);
  let reason='';
  if(!valid)reason='关联原文已失效。';
  else if(row.status==='pending'&&(!base||createHash('sha256').update(base.text).digest('hex')!==row.baseHash))reason='基础卡已更新，请重新提交建议。';
  const sources=valid?ids.map(id=>{const m=store.source(id);return {id,created:m.created,text:m.text};}):[];
  return {...row,sources,sourceCount:ids.length,reason};
}

function draftPair(runtime,host,id){
  const draft=runtime.store.db.prepare('SELECT id,text,personaId FROM persona_drafts WHERE id=?').get(id);
  const base=draft&&host.store.persona(draft.personaId);
  if(!base)throw Error('草稿或人格已移除，请刷新。');
  return {draft,base};
}
export function compareDraft(runtime,host,id){
  const {draft,base}=draftPair(runtime,host,id);
  return {text:draft.text,current:base.text,personaId:base.id};
}
export function applyDraft(runtime,host,{id,expected}){
  const {draft,base}=draftPair(runtime,host,id);
  if(base.text!==expected)throw Error('基础卡刚刚更新，请关闭后重新对照。');
  if(base.text!==draft.text)host.savePersona({...base,text:draft.text});
  return {ok:true};
}

export function saveLearningSettings(runtime,{scope,personaId,enabled,diary,expected}){
  runtime.assertScope(scope);
  if(!runtime.store.persona(personaId)||typeof enabled!=='boolean'||typeof diary!=='boolean')throw Error('请选择聊天和人格。');
  const db=runtime.store.db;
  let cancelJob;
  db.exec('SAVEPOINT inbox_settings');
  try{
    const old=effectiveSettings(runtime).find(s=>s.scope===scope&&s.personaId===personaId)||{enabled:false,diary:false};
    if(!expected||old.enabled!==expected.enabled||old.diary!==expected.diary)throw Error('设置已发生变化，请刷新后重试。');
    if(enabled!==old.enabled||diary!==old.diary){
      if(diary!==old.diary)runtime.notebook.configure({scope,personaId,enabled:diary});
      const cursor=db.prepare('SELECT coalesce(max(id),0) n FROM messages WHERE scope=?').get(scope).n;
      db.prepare(`INSERT INTO learning_settings(scope,personaId,enabled,diary,afterId,diaryAfterId) VALUES(?,?,?,?,?,?)
        ON CONFLICT(scope,personaId) DO UPDATE SET enabled=excluded.enabled,diary=excluded.diary,
        afterId=CASE WHEN learning_settings.enabled!=excluded.enabled THEN excluded.afterId ELSE learning_settings.afterId END,
        diaryAfterId=CASE WHEN learning_settings.diary!=excluded.diary THEN excluded.diaryAfterId ELSE learning_settings.diaryAfterId END`).run(scope,personaId,+enabled,+diary,cursor,cursor);
      runtime.store.cognition.audit('learning.settings',scope,{personaId,enabled,diary});
      const active=runtime.learningQueue.active;
      if(!enabled&&old.enabled&&active?.scope===scope&&db.prepare('SELECT personaId FROM learning_jobs WHERE id=?').get(active.id)?.personaId===personaId)cancelJob=active;
    }
    db.exec('RELEASE inbox_settings');
  }catch(e){db.exec('ROLLBACK TO inbox_settings; RELEASE inbox_settings');throw e;}
  cancelJob?.controller.abort();
  return {ok:true};
}
