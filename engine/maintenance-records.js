import fs from 'node:fs';
import path from 'node:path';

export function checkSpace(runtime, expected) {
  if (expected !== runtime.account || expected !== runtime.manager.config.account)
    throw Error('微信空间已切换，请刷新备份台后重试');
}

function latestBackup(runtime) {
  const row = runtime.store.db.prepare("SELECT target,created FROM cognition_audit WHERE action='backup.create' ORDER BY id DESC LIMIT 1").get();
  if (!row) return null;
  const {target:name,created} = row;
  if (!/^wechat-cognition-\d+-[a-f0-9]{8}\.sqlite$/.test(name)) return {created,status:'unknown'};
  const file = path.join(runtime.dataDir,'backups',name);
  try {
    const stat = fs.lstatSync(file);
    return {created,name,file,status:stat.isFile() && stat.size > 0 ? 'present' : 'unknown'};
  } catch (error) {
    return {created,name,file,status:error.code === 'ENOENT' ? 'missing' : 'unknown'};
  }
}

function allowed(c, note) {
  return c.sourceAllowed(note.sourceId,note.scope) && c.validSources('note',note.id,note.scope);
}

export function archivedNote(runtime, id) {
  const note = runtime.store.db.prepare("SELECT * FROM memory_notes WHERE id=? AND status='archived'").get(id);
  if (!note || !allowed(runtime.store.cognition,note)) throw Error('这条归档笔记已失效，请刷新列表');
  return note;
}

export function readMaintenance(runtime) {
  const {db,cognition} = runtime.store;
  const notes = db.prepare("SELECT id,scope,personaId,title,updated,sourceId FROM memory_notes WHERE status='archived' ORDER BY updated DESC,rowid DESC LIMIT 100").all()
    .filter(note=>allowed(cognition,note));
  const audit = db.prepare('SELECT action,target,created FROM cognition_audit ORDER BY id DESC LIMIT 20').all();
  const scopes = db.prepare("SELECT DISTINCT scope FROM memory_notes UNION SELECT scope FROM persona_deltas UNION SELECT scope FROM memories").all()
    .map(row=>row.scope).filter(scope=>scope?.startsWith('wechat:'+runtime.account+':') && !scope.includes(':member:'));
  const lastIndex = db.prepare("SELECT details FROM cognition_audit WHERE action='index.maintain' ORDER BY id DESC LIMIT 1").get();
  let round = null;
  if (lastIndex) {
    try {
      const values = JSON.parse(lastIndex.details);
      if (['indexed','repaired','merged','remaining'].every(key=>Number.isSafeInteger(values?.[key]))) round = values;
    } catch {}
  }
  return {account:runtime.account,backup:latestBackup(runtime),notes,audit,scopes,round};
}

// Project only records with explicit ownership. Global dashboards also contain shared settings and nested recall data.
export function exportSelection(runtime, scope, personaId) {
  if (!scope && !personaId) throw Error('请选择聊天或角色');
  if (scope) runtime.assertScope(scope);
  const {db,cognition} = runtime.store;
  const filter = "WHERE (?='' OR scope=?) AND (?='' OR personaId=?)";
  const args = [scope,scope,personaId,personaId];
  const notes = db.prepare('SELECT id,scope,personaId,kind,domain,title,text,status,sourceId,created,updated FROM memory_notes '+filter+" AND status IN ('active','archived') ORDER BY updated DESC").all(...args)
    .filter(note=>allowed(cognition,note));
  const deltas = db.prepare('SELECT id,scope,personaId,text,sourceId,status,created FROM persona_deltas '+filter+' ORDER BY created DESC').all(...args)
    .filter(row=>cognition.sourceAllowed(row.sourceId,row.scope) && cognition.validSources('delta',row.id,row.scope));
  const result = {schema:1,exportedAt:new Date().toISOString(),scope,personaId,notes,deltas};
  if (!personaId) result.facts = db.prepare('SELECT id,scope,key,value,updated FROM memories WHERE scope=? ORDER BY updated DESC').all(scope);
  return result;
}
