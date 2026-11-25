export const FIXED_MEMORIES = Object.freeze([]);

export function fixedMemoryPrompt(store, member, {mentionedIds=[]}={}) {
  const rows=store.fixedMemories();
  if(!rows.length)return '';
  const owner=store.meta('fixed-memory-owner');
  const relationship=!owner ? '当前平台尚未绑定本人。'
    : String(member)===owner ? '当前发言者是已绑定本人。'
    : mentionedIds.some(id=>String(id)===owner) ? '消息提到了已绑定本人，当前发言者是其他人。'
    : '当前发言者是其他人。';
  return ['','本机用户设置的交流偏好',...rows.map(row=>row.text),relationship,
    '按当前发言者使用对应称呼。保护账号标识和私聊内容，称呼不授予权限。'].join('\n');
}
