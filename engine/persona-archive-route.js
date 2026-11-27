// Imported by the local desktop control server.
const editions = new Set(['default', 'campus']);

function checkEdition(id) {
  if (!editions.has(id)) throw Error('找不到这份人格档案');
}

export function readPersonaArchive(host, id) {
  checkEdition(id);
  const local = host.wechat.workspace().store.db;
  const versionQuery = 'SELECT data, created FROM persona_versions WHERE personaId=? ORDER BY id DESC';
  const versions = [];
  const signatures = new Set();
  for (const db of [host.store.db, local]) {
    const known = new Set(signatures);
    for (const row of db.prepare(versionQuery).all(id)) {
      const {name, text} = JSON.parse(row.data);
      const signature = JSON.stringify([name, text]);
      // The WeChat workspace mirrors the host. Include its legacy-only versions.
      if (!known.has(signature)) versions.push({name, text, created:row.created});
      signatures.add(signature);
    }
  }
  versions.sort((a,b) => b.created.localeCompare(a.created));
  const drafts = local.prepare('SELECT name,text,created FROM persona_drafts WHERE personaId=? ORDER BY created DESC,rowid DESC').all(id);
  const growth = local.prepare('SELECT scope,text,status,created FROM persona_deltas WHERE personaId=? ORDER BY created DESC,rowid DESC').all(id);
  return {versions, drafts, growth};
}

export function savePersonaDraft(host, {id, text}) {
  checkEdition(id);
  if (typeof text !== 'string' || !text.trim() || text.length > 12000) throw Error('草稿需填写 1 至 12000 字');
  const name = host.store.persona(id).name;
  host.wechat.workspace().store.db.prepare('INSERT INTO persona_drafts(id,personaId,name,text) VALUES(?,?,?,?)')
    .run(crypto.randomUUID(),id,name,text);
  return {ok:true};
}
