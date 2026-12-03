const labels = {
  'backup.create':'创建数据库备份','index.maintain':'执行索引维护','note.archive':'归档笔记','note.restore':'恢复笔记',
  'note.forget':'遗忘笔记','note.save':'保存笔记','note.create':'创建笔记','note.update':'更新笔记',
  'persona.propose':'提交人格候选','persona.approve':'批准人格候选','persona.reject':'拒绝人格候选',
  'persona.revoke':'撤销人格候选','learning.finished':'完成学习','learning.settings':'修改学习设置'
};
function el(tag,cls,text) {
  const item=document.createElement(tag);
  if(cls)item.className=cls;
  if(text!=null)item.textContent=text;
  return item;
}
function time(value) {
  if(!value)return '时间未记录';
  const date=new Date(value.includes('T')?value:value.replace(' ','T')+'Z');
  return Number.isNaN(date.getTime())?value:date.toLocaleString('zh-CN',{hour12:false});
}
export function installMaintenanceDesk({target,api,getCatalog,notice,reload}) {
  let previousAccount, scope='', personaId='', shown=5;
  const action=(text,fn,cls='')=>{
    const b=el('button',cls||'bk-secondary',text);
    b.type='button';
    b.onclick=async()=>{
      b.disabled=true;
      try {await fn();} catch(e){notice(e.message,true);} finally {b.disabled=false;}
    };
    return b;
  };
  return function render(data) {
    const {account,backup,notes,audit}=data;
    if(account!==previousAccount){scope='';personaId='';shown=5;previousAccount=account;}
    const catalog=getCatalog() || {};
    const contacts=new Map((catalog.contacts?.items || []).map(c=>[c.scope,c.name || c.peer]));
    for(const value of data.scopes)if(!contacts.has(value)) contacts.set(value,value.split(':').slice(3).join(':'));
    const personas=new Map((catalog.personas||[]).map(p=>[p.id,p.name]));
    const chatName=s=>contacts.get(s)||s||'空间笔记';
    target.querySelector('dialog[open]')?.close();
    target.innerHTML=`<header class="bk-head"><div><h2>空间备份台</h2><p class="bk-space"></p></div><div class="bk-refresh"></div></header>
      <article class="bk-vault"><div class="bk-emblem" aria-hidden="true"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor"><circle cx="32" cy="32" r="27" stroke-dasharray="2 5"/><circle cx="32" cy="32" r="22"/><ellipse cx="32" cy="24" rx="10" ry="4"/><path d="M22 24v15c0 5 20 5 20 0V24m-20 8c0 5 20 5 20 0"/></svg></div><div class="bk-vault-copy"><h3>数据库备份</h3><p>保存当前微信空间的完整 SQLite 数据库。</p></div><div class="bk-create"></div><div class="bk-file" aria-live="polite"></div></article>
      <div class="bk-grid"><article class="bk-card bk-export"><h3>资料导出</h3><div class="bk-filters"></div><p class="bk-range"></p></article>
      <article class="bk-card bk-index"><h3>索引维护</h3><p>每轮最多处理 100 条新消息、检查 100 条记忆，并合并符合条件的重复项。</p><div class="bk-counts" aria-live="polite"></div></article></div>
      <article class="bk-card bk-archive"><h3>已归档笔记</h3><div class="bk-notes"></div></article>
      <details class="bk-card bk-log"><summary>最近操作</summary><div></div></details>
      <dialog class="bk-dialog" aria-labelledby="bk-note-title"><h2 id="bk-note-title"></h2><p class="bk-meta"></p><div class="bk-body"></div><footer></footer></dialog>`;
    const q=s=>target.querySelector(s);
    const put=(sel,...nodes)=>q(sel).append(...nodes);
    const params=(obj)=>new URLSearchParams(obj).toString();
    q('.bk-space').textContent=account?'微信空间 · '+account:'微信空间待核验 · 请先在「微信接入」核验账号';
    put('.bk-refresh',action('刷新',reload));
    const request={maintenanceAccount:account};
    const create=action('创建数据库备份',async()=>{
      await api('cognition/backup',request); await reload(); notice('数据库备份已创建');
    },'bk-primary');
    create.disabled=!account;
    put('.bk-create',create);
    const status={present:'文件存在',missing:'文件已移走或删除',unknown:'文件状态待确认'};
    const file=q('.bk-file');
    file.append(el('strong','',backup?'最近备份 · '+status[backup.status]:'暂无本机备份记录'));
    if(backup){
      file.append(el('time','',time(backup.created)));
      if(backup.file){
        const p=el('code','',backup.file);
        file.append(p,action('复制路径',async()=>{await navigator.clipboard.writeText(backup.file);notice('已复制备份路径');}));
      }
    }

    function select(label,all,items,initial,change){
      const wrap=el('label','',label),input=el('select');
      input.append(new Option(all,''));
      for(const [value,name] of items)input.append(new Option(name||value,value));
      input.value=items.has(initial)?initial:'';
      input.onchange=()=>{change(input.value);describe();};
      wrap.append(input);put('.bk-filters',wrap);
      return input.value;
    }
    scope=select('聊天','全部聊天',contacts,scope,v=>scope=v);
    personaId=select('角色','全部角色',personas,personaId,v=>personaId=v);
    function describe(){
      q('.bk-range').textContent=personaId?'导出所选角色的笔记与人格候选，含归档笔记。':scope?'导出此聊天的笔记、人格候选与聊天事实，含归档笔记。':'导出当前空间的资料快照，含记忆、角色、用量及审核记录。';
    }
    describe();
    put('.bk-export',action('导出 JSON',async()=>{
      const filtered=!!(scope||personaId);
      const result=await api(filtered?'maintenance/export?'+params({scope,personaId,account}):'cognition?'+params({maintenanceAccount:account}));
      const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
      const a=el('a');a.href=url;a.download='月蚀观测台-'+(filtered?'筛选资料':'空间资料')+'-'+new Date().toISOString().slice(0,10)+'.json';
      a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
    }));
    function counts(){
      const area=q('.bk-counts');area.replaceChildren();
      if(!data.round)return;
      for(const [key,title] of [['indexed','已处理消息'],['repaired','已检查记忆'],['merged','已合并重复项'],['remaining','剩余消息']]){
        area.append(el('span','',title+' '+data.round[key]));
      }
    }
    counts();
    const maintain=action('执行一轮索引维护',async()=>{
      await api('memory/maintain',request);

      await reload();notice('本轮索引维护已完成');
    });
    maintain.disabled=!account;
    put('.bk-index',maintain);
    const dialog=q('dialog');
    async function detail(id){
      const note=await api('maintenance/note?'+params({id,account}));
      if(!dialog.isConnected||target.hidden)return;
      q('#bk-note-title').textContent=note.title || '未命名笔记';
      q('.bk-meta').textContent=[chatName(note.scope),personas.get(note.personaId)||note.personaId,time(note.updated)].filter(Boolean).join(' · ');
      q('.bk-body').textContent=note.text;
      const restore=action('恢复这条笔记',async()=>{
        await api('cognition/note/archive',{id,restore:true,...request});
        dialog.close();await reload();notice('这条笔记已恢复到记忆库');
      },'bk-primary');
      restore.disabled=!account;
      q('footer').replaceChildren(action('关闭',()=>dialog.close()),restore);
      dialog.showModal();
    }
    function list(){
      const container=q('.bk-notes');container.replaceChildren();
      if(!notes.length){container.append(el('p','','暂无归档笔记'));return;}
      for(const note of notes.slice(0,shown)){
        const b=action('',()=>detail(note.id),'bk-row');
        b.append(el('strong','',note.title||'未命名笔记'),el('span','',chatName(note.scope)),el('time','',time(note.updated)));
        container.append(b);
      }
      if(shown<notes.length)container.append(action('查看更多（余 '+(notes.length-shown)+' 条）',()=>{shown+=10;list();}));
    }
    list();
    if(notes.length===100)put('.bk-archive',el('p','','显示最近 100 条归档笔记'));
    const log=q('.bk-log div');
    for(const row of audit){
      const item=el('div','bk-event');
      item.append(el('span','',labels[row.action]||'其他操作 · '+row.action),el('small','',row.target),el('time','',time(row.created)));
      log.append(item);
    }
    if(!audit.length)log.append(el('p','','暂无操作记录'));
  };
}
