import {randomUUID} from 'node:crypto';
import {validateMomentUiRequest} from './wechat-moments-ui.js';

// The desktop profile owns these drafts until a writer explicitly saves an account copy.
export function deviceMomentDrafts(store, action, body = {}) {
  const db = store.db;
  db.exec('CREATE TABLE IF NOT EXISTS vesper_moment_drafts(id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated INTEGER NOT NULL)');
  if (action === 'list') {
    return db.prepare('SELECT * FROM vesper_moment_drafts ORDER BY updated DESC').all().map(row => {
      const {text, privacy} = JSON.parse(row.payload);
      return {id: row.id, text, visibility: privacy, status: 'draft', updated: row.updated, device: true};
    });
  }
  const id = body.draftId;
  if (id && !db.prepare('SELECT 1 FROM vesper_moment_drafts WHERE id=?').get(id)) throw Error('本机草稿已被移除');
  if (action === 'load' && id) return {...JSON.parse(db.prepare('SELECT payload FROM vesper_moment_drafts WHERE id=?').get(id).payload), draftId: id};
  if (action === 'remove' && id) { db.prepare('DELETE FROM vesper_moment_drafts WHERE id=?').run(id); return {removed: true}; }
  if (action !== 'save') throw Error('未知的草稿操作');
  const {text, media, privacy} = validateMomentUiRequest(body);
  const key = id || 'device:' + randomUUID();
  db.prepare('INSERT INTO vesper_moment_drafts VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated=excluded.updated').run(key, JSON.stringify({text,media,privacy}), Date.now());
  return {id:key};
}
