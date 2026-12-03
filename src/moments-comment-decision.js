const clean=v=>String(v??'').replace(/\s+/g,' ').trim();
export function commentAudience(c,{account,parent,personaName='',aliases=[]}){
 const names=[...new Set(['小鱼',personaName,...aliases].filter(Boolean))];
 const mentioned=names.some(n=>c.content.includes(n));
 const directQuestion=mentioned&&/[?？]|请|你觉得|怎么看|帮我|回答|告诉/u.test(c.content);
 if(c.recipient&&parent?.authorId&&c.recipient!==parent.authorId)return {action:'skip',reason:'回复对象与原评论不一致',mentioned};
 if(c.parentCommentId&&!parent)return {action:'skip',reason:'原评论缺失，无法确认回复对象',mentioned};
 const target=c.recipient||parent?.authorId;
 if(target&&target!==account&&!directQuestion)return {action:'skip',reason:'好友之间的对话，未明确向小鱼提问',mentioned,target};
 if(/^(?:嗯+[嗯啊呢]?|哦+|好[的呀啊]?|谢谢[啦呀]?|哈哈+|[👍❤❤️😂🤣]+)[!！。~～\s]*$/u.test(c.content))return {action:'skip',reason:'简短结束语或表情，无需继续接话',mentioned,target};
 return {action:'judge',reason:target===account?'直接回复角色':target?'回复他人但可能向角色提问':'直接评论动态，结合语境判断',mentioned,target:target??null};
}
export function parseCommentDecision(value){
 const text=clean(value);let m=text.match(/^\[RESPOND\]\s*(.+)$/u);
 if(m&&m[1].length<=80&&!/\[(?:SILENT|RESPOND)\]/u.test(m[1]))return {action:'reply',text:m[1],reason:'结合原帖及评论链，需要接话'};
 m=text.match(/^\[SILENT\]\s*(.{0,160})$/u);
 return {action:'skip',text:null,reason:m?m[1]||'语境判断无需回复':'判断格式不明确，默认不回复'};
}
