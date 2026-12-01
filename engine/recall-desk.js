import {shelfNames,shelfFilter} from './note-shelf.js';

const kinds={memory:'长期记忆',summary:'聊天摘要',episode:'历史原文',archive:'记忆档案',note:'笔记',shared:'共享事实',
  'persona-delta':'已批准的表达偏好','event-link':'关联事件','continuity-fact':'跨聊事实','continuity-note':'跨聊笔记','continuity-archive':'跨聊档案'};
const count=(n,unit)=>Number.isFinite(n)?n+unit:'未记录';
const kind=e=>kinds[e.kind]||e.kind||'召回条目';

export function renderRecallDesk({target,catalog,scope,personaId,node,button,api,viewText}){
  const names=shelfNames(catalog),contacts=catalog.contacts.items;
  const chatName=id=>contacts.find(c=>c.scope===id)?.name||id?.split(':').at(-1)||'聊天未标注';
  const chatLabel=c=>c.name&&c.name!==c.peer&&contacts.some(other=>other.scope!==c.scope&&other.name===c.name)
    ?c.name+' · '+c.peer:c.name||c.peer;
  const heading=node('div','rd-heading');
  heading.append(node('h1','','记忆检索调试'));
  const form=node('form','rd-form');
  const chat=node('select');chat.name='scope';chat.required=true;chat.setAttribute('aria-label','检索聊天');
  for(const c of contacts){const option=node('option','',chatLabel(c));option.value=c.scope;chat.append(option);}
  if(contacts.some(c=>c.scope===scope))chat.value=scope;
  const selectLabel=node('label','rd-field','检索聊天');selectLabel.append(chat);
  const persona=node('span','rd-person');
  const range=node('div','rd-range');range.append(selectLabel,persona);
  const memberLabel=node('label','rd-field','群成员微信 ID');
  const member=node('input');member.name='memberId';member.maxLength=160;member.autocomplete='off';member.placeholder='输入本次检索的成员 ID';memberLabel.append(member);
  const queryLabel=node('label','rd-field','检索问题');
  const query=node('input');query.name='query';query.maxLength=500;query.required=true;query.placeholder='例如：上次约在哪里观测月食？';queryLabel.append(query);
  const run=node('button','primary','开始检索');run.type='submit';
  const ask=node('div','rd-ask');ask.append(queryLabel,run);
  const status=node('p','rd-status');status.setAttribute('role','status');
  const results=node('section','rd-result');results.hidden=true;
  form.append(range,memberLabel,ask,status);
  const history=node('details','rd-history');
  history.append(node('summary','','历史召回记录'));
  const filters=node('div','rd-history-filters'),log=node('div','rd-log');
  history.append(filters,log);
  target.replaceChildren(heading,form,results,history);

  let revision=0,historyRevision=0,historyLoaded=false,busy=false;
  function reset(){
    revision++;busy=false;run.textContent='开始检索';
    run.disabled=!chat.value||!query.value.trim()||(!memberLabel.hidden&&!member.value.trim());
    results.hidden=true;results.replaceChildren();
    status.classList.remove('rd-announcement');
    status.textContent=contacts.length?'':'暂无可选聊天，请先在「聊天与授权」添加联系人或群聊。';
  }
  function rangeChanged(){
    const contact=contacts.find(c=>c.scope===chat.value);
    persona.textContent=contact?'绑定人格 · '+names.person(contact.policy?.personaId):'';
    const group=contact?.kind==='group';
    memberLabel.hidden=!group;member.required=group;member.disabled=!group;member.value='';
    reset();
  }
  chat.onchange=rangeChanged;query.oninput=reset;member.oninput=reset;rangeChanged();

  function dialog(title){
    viewText(title,'');const box=node('div','rd-dialog');
    document.getElementById('editorFields').replaceChildren(box);return box;
  }
  function rawButton(value){
    return button('原始 JSON',()=>{
      const box=dialog('原始诊断数据');
      box.append(node('pre','rd-raw',JSON.stringify(value,null,2)));
    },'quiet');
  }
  function details(entry){
    const box=dialog('来源与检索依据');
    box.append(node('h3','',kind(entry)),node('p','',entry.reason||'此记录未提供检索依据。'));
    if(entry.previewText)box.append(node('blockquote','',entry.previewText));
    const ids=Array.isArray(entry.sources)?entry.sources:[];
    box.append(node('h3','','来源编号'),node('p','',ids.length?ids.map(id=>'#'+id).join('、'):
      entry.kind==='episode'&&entry.id!=null?'原文 #'+entry.id:'此条目未提供关联原文编号。'),rawButton(entry));
  }
  function entryRow(entry){
    const row=node('article','rd-entry'),top=node('div','rd-entry-head');
    top.append(node('strong','',kind(entry)),button('来源与依据',()=>details(entry),'quiet'));
    row.append(top);
    const body=entry.previewBody||entry.previewText;
    if(body)row.append(node('p','rd-excerpt',body));
    else if(entry.id!=null)row.append(node('p','rd-ref',String(entry.id)));
    const info=[entry.reason,Number.isFinite(entry.chars)?count(entry.chars,' 字符'):''].filter(Boolean);
    if(info.length)row.append(node('small','',info.join(' · ')));
    return row;
  }
  function showResult(result){
    const entries=result.entries||[],head=node('div','rd-result-head'),title=node('div');
    title.append(node('h2','','本次命中 '+entries.length+' 条'),node('small','',chatName(chat.value)+' · '+names.person(result.personaId)+(memberLabel.hidden?'':' · 成员 '+member.value.trim())));
    head.append(title,node('span','rd-budget',result.chars+' / '+result.budget+' 字符'));
    results.replaceChildren(head);
    for(const e of entries)results.append(entryRow(e));
    if(!entries.length)results.append(node('p','rd-empty','当前聊天范围内，没有条目进入本次检索结果。'));
    const diagnostic=node('details','rd-diagnostics');diagnostic.append(node('summary','','检索诊断'));
    const archive=result.archive;
    if(archive){
      diagnostic.append(node('p','','记忆档案匹配 '+count(archive.matching,' 条')+' · 有效档案 '+count(archive.active,' 条')));
      const notes=[[archive.pending,'待审核'],[archive.sourceInvalid,'来源失效'],[archive.otherMembers,'其他成员']]
        .filter(([n])=>n>0).map(([n,label])=>label+' '+n+' 条');
      if(notes.length)diagnostic.append(node('p','','档案统计 · '+notes.join(' · ')));
      if(archive.semanticWarning)diagnostic.append(node('p','',archive.semanticWarning));
    }
    diagnostic.append(rawButton(result));results.append(diagnostic);results.hidden=false;
  }
  form.onsubmit=async event=>{
    event.preventDefault();if(busy||run.disabled||!form.reportValidity())return;
    const id=++revision;busy=true;run.disabled=true;run.textContent='检索中…';
    status.classList.remove('rd-announcement');status.textContent='';results.hidden=true;
    try{
      const payload={scope:chat.value,query:query.value.trim()};
      if(!memberLabel.hidden)payload.memberId=member.value.trim();
      const result=await api('memory/preview',payload);
      if(id!==revision||!form.isConnected)return;
      showResult(result);status.classList.add('rd-announcement');status.textContent='检索完成 · '+result.entries.length+' 条';
    }catch(e){if(id===revision)status.textContent=e.message;}
    finally{if(id===revision){busy=false;run.disabled=false;run.textContent='开始检索';}}
  };
  let historyScope=scope||'',historyPerson=personaId||'';
  async function loadHistory(){
    const id=++historyRevision;
    log.textContent='读取中…';
    try{
      const rows=await api('memory/recall-history?'+new URLSearchParams({scope:historyScope,personaId:historyPerson}));
      if(id!==historyRevision||!history.isConnected)return;
      log.replaceChildren();historyLoaded=true;
      if(!rows.length)log.append(node('p','rd-empty','当前范围还没有运行记录。临时检索不会写入这里。'));
      for(const row of rows){
        const record=row.data||{},entries=Array.isArray(record.entries)?record.entries:[];
        const item=button('',()=>{
          const box=dialog('历史召回详情');
          box.append(node('p','',chatName(row.scope)+' · '+names.person(row.personaId)+' · '+row.created));
          for(const e of entries)box.append(entryRow(e));
          if(!entries.length)box.append(node('p','','此记录没有条目明细。'));
          box.append(rawButton(row));
        },'rd-log-row');
        item.append(node('strong','',chatName(row.scope)+' · '+names.person(row.personaId)),
          node('small','',row.created+' · '+count(record.items??record.entries?.length,' 条')+' · '+count(record.chars,'')+' / '+count(record.budget,' 字符')));
        log.append(item);
      }
    }catch(e){if(id===historyRevision){historyLoaded=false;log.textContent=e.message;}}
  }
  filters.append(shelfFilter(node,'聊天',names.chats,historyScope,v=>{historyScope=v;loadHistory();}),
    shelfFilter(node,'人格',names.people,historyPerson,v=>{historyPerson=v;loadHistory();}),button('刷新记录',loadHistory,'quiet'));
  history.ontoggle=()=>{if(history.open&&!historyLoaded)loadHistory();};
}
