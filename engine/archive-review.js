// Check the version displayed in the reader in the same transaction as the decision.
export function reviewArchiveSnapshot(archive,body){
  if(body.expectedRevision===undefined)return archive.review(body);
  const db=archive.db;
  db.exec('SAVEPOINT archive_snapshot');
  try{
    const lookup=db.prepare('SELECT * FROM memory_archive WHERE id=?');
    const item=lookup.get(body.id);
    if(!item||item.revision!==body.expectedRevision||item.status!==body.expectedStatus||
      !['pending','active'].includes(item.status)||!archive.valid(item))
      throw Error('档案或原文已更新，请刷新后重新审阅。');
    if(body.action!=='forget'&&item.status!=='pending')throw Error('此候选已处理。');
    if(body.action==='approve'&&item.replaces){
      const old=lookup.get(item.replaces);
      if(!old||old.status!=='active'||old.revision!==body.expectedPreviousRevision||
        old.scope!==item.scope||old.owner!==item.owner||old.personaId!==item.personaId||!archive.valid(old))
        throw Error('此前的有效档案已经变化，请重新核对。');
    }
    const result=archive.review(body);
    db.exec('RELEASE archive_snapshot');
    return result;
  }catch(error){
    db.exec('ROLLBACK TO archive_snapshot; RELEASE archive_snapshot');
    throw error;
  }
}
