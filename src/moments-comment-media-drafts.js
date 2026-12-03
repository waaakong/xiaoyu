import crypto from 'node:crypto';
import {imageInputs} from './media.js';

// Media comments remain local drafts until the distinct upload/comment protocol
// and exact media readback have been validated. Never fall back to a chat send.
export class CommentMediaDrafts {
  constructor(service){this.service=service;this.db=service.db;this.db.exec('CREATE TABLE IF NOT EXISTS moments_comment_media_drafts(commentId TEXT PRIMARY KEY,account TEXT,assetId TEXT,text TEXT,sourceHash TEXT,assetHash TEXT,status TEXT,updated INTEGER)');}
  context(id){const s=this.service,c=this.db.prepare('SELECT * FROM moments_comments WHERE id=?').get(String(id)),p=c&&s.post(c.postId);if(!c||p?.account!==s.account()||!p.ownerVerified||c.direction==='self'||!c.identityVerified)throw Error('当前账号的评论目标未核验');return {c,p,scope:'wechat:'+p.account+':private:moments-'+p.objectId};}
  async prepare({commentId,assetId,text=''}={}){
    const {c,p,scope}=this.context(commentId),s=this.service;
    if(typeof text!=='string'||text.length>80)throw Error('评论文字最多80字');
    if(!s.runtime.media.eligible(scope,'',p.personaId).some(a=>a.id===assetId))throw Error('素材未启用或不允许用于此评论');
    const {bytes,asset}=s.runtime.media.read(assetId),assetHash=crypto.createHash('sha256').update(bytes).digest('hex'),sourceHash=crypto.createHash('sha256').update(JSON.stringify([c.rawHash,c.mediaHash,c.recipient,c.parentCommentId])).digest('hex');
    const images=await imageInputs(bytes);
    const latest=this.context(commentId);if(latest.p.account!==p.account||latest.c.rawHash!==c.rawHash||latest.c.mediaHash!==c.mediaHash)throw Error('账号或评论已变化，未保存草稿');
    this.db.prepare("INSERT INTO moments_comment_media_drafts VALUES(?,?,?,?,?,?,'awaiting-transport',?) ON CONFLICT(commentId) DO UPDATE SET assetId=excluded.assetId,text=excluded.text,sourceHash=excluded.sourceHash,assetHash=excluded.assetHash,status=excluded.status,updated=excluded.updated").run(c.id,p.account,asset.id,text,sourceHash,assetHash,s.now());
    return {commentId:c.id,assetId:asset.id,kind:asset.kind,images,status:'awaiting-transport',submitted:false,reason:'媒体评论上传与真实回执尚未核验，当前仅保存本地预览，不会发送。'};
  }
  send(){const e=Error('当前媒体评论发送未核验，未上传、未提交；文字评论通道保留');e.notSubmitted=true;throw e;}
}
