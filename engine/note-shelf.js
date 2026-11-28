import {personaLabel} from './memory-overview.js';
import {lunarDateButton,localDay} from './lunar-date.js';
import {notebookControls,notebookLabels,notebookPlanFields,notebookPlanValues} from './notebook-controls.js';

const shift=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
function names(c){
  const people=c.personas.map(p=>[p.id,personaLabel(p)]);
  const chats=c.contacts.items.map(x=>[x.scope,x.name+' · '+x.peer]);
  return {people,chats,person:id=>people.find(p=>p[0]===id)?.[1]||id||'人格未标注',chat:id=>c.contacts.items.find(x=>x.scope===id)?.name||id};
}
function picker(node,title,items,value,change){
  const label=node('label'),select=node('select');select.setAttribute('aria-label',title);
  for(const [id,name] of [['','全部'],...items]){const o=node('option','',name);o.value=id;select.append(o);}
  select.value=value;select.onchange=()=>change(select.value);label.append(node('span','',title),select);return label;
}
async function history({api,viewText,node},id,sources){
  const versions=await api('cognition/note/versions?id='+encodeURIComponent(id));
  viewText('来源与版本','');const box=node('div','mo-detail');
  box.append(node('h3','','聊天原文'));
  if(!sources.length)box.append(node('p','','未关联聊天原文。'));
  for(const id of sources){
    const d=node('details'),s=node('summary','','原文 #'+id),body=node('p','mo-body');d.append(s,body);
    let loaded=false;
    d.ontoggle=async()=>{if(!d.open||loaded)return;loaded=true;body.textContent='读取中…';
      try{const r=await api('source?id='+encodeURIComponent(id));body.textContent=r?.text||'原文已移除或无法读取。';}
      catch(e){loaded=false;body.textContent=e.message;}
    };box.append(d);
  }
  box.append(node('h3','','保存版本'));
  if(!versions.length)box.append(node('p','','暂无历史版本。'));
  for(const v of versions){const d=node('details');d.append(node('summary','','保存于 '+v.created),node('p','mo-body',JSON.parse(v.data).text));box.append(d);}
  document.getElementById('editorFields').replaceChildren(box);
}
export function renderNotesDesk(ctx){
  const {target,node,button,notes,getCatalog,noteEditor,scope,personaId,changeRange,reload,openDiary,api,viewText}=ctx;
  const n=names(getCatalog());target.replaceChildren();
  const h=node('header','ns-head');h.append(node('h1','','角色笔记'),button('手写笔记',()=>noteEditor(null,'notebook'),'primary'));
  const f=node('div','ns-tools');
  async function filter(chat,person){target.inert=true;try{if(!await changeRange(chat,person))renderNotesDesk(ctx);}finally{target.inert=false;}}
  f.append(picker(node,'聊天',n.chats,scope,v=>filter(v,personaId)),picker(node,'人格',n.people,personaId,v=>filter(scope,v)),button('刷新',reload,'quiet'));
  target.append(h,f);
  function detail(note){
    viewText(note.title,'');const box=node('div','mo-detail'),bar=node('div','ns-actions');
    box.append(node('small','',n.chat(note.scope)+' · '+n.person(note.personaId)),node('p','mo-body',note.text));
    async function mutate(route){await api(route,{id:note.id});document.getElementById('editor').close();await reload();}
    bar.append(button('编辑',()=>noteEditor(note,'notebook'),'quiet'),button('来源与版本',()=>history(ctx,note.id,note.sources),'quiet'),
      button('归档',()=>mutate('cognition/note/archive'),'quiet'),button('遗忘',()=>{if(confirm('遗忘这条手记及其正文版本？'))return mutate('cognition/note/delete');},'quiet danger'));
    box.append(bar);document.getElementById('editorFields').replaceChildren(box);
  }
  for(const [linked,label] of [[false,'手记'],[true,'按日归档']]){
    const rows=notes.filter(r=>!!r.date===linked);
    if(linked&&!rows.length)continue;
    const section=node('section','ns-list');section.append(node('h2','',label+' · '+rows.length));
    if(!rows.length)section.append(node('p','ns-empty','当前范围还没有手记。'));
    for(const r of rows){
      const row=button('',()=>r.date?openDiary(r):detail(r),'ns-row');
      row.append(node('small','',n.chat(r.scope)+' · '+n.person(r.personaId)),node('strong','',r.title),node('span','ns-excerpt',r.text));
      if(r.date)row.append(node('small','ns-link','打开日记 ›'));section.append(row);
    }
    target.append(section);
  }
  const links=node('div','ns-actions');links.append(button('前往角色日记',()=>openDiary({scope,personaId}),'quiet'),button('当前范围的星图',()=>ctx.openMap({scope,personaId}),'quiet'));target.append(links);
}

export function installDiaryReader(ctx){
  const {target,api,node,button,edit,notice,viewText,getCatalog,refresh}=ctx;
  let date='',scope='',personaId='',expanded=false;
  const select=ref=>{date=ref.date||'';scope=ref.scope||'';personaId=ref.personaId||'';expanded=false;};
  const route=()=>date?'notebook?date='+encodeURIComponent(date):'notebook';
  async function goto(value){if(!value)return;const old=date;date=value;if(!await refresh()&&date===value)date=old;}
  function render(data){
    const c=getCatalog(),n=names(c),authorized=c.contacts.items.filter(x=>x.policy.enabled).map(x=>[x.scope,x.name+' · '+x.peer]);
    const matches=e=>(!scope||e.scope===scope)&&(!personaId||e.personaId===personaId);
    date||=data.entries.find(matches)?.date||localDay();
    target.replaceChildren();
    const header=node('header','ns-head');header.append(node('h1','','角色日记'),button('刷新',refresh,'quiet'));target.append(header);
    const f=node('div','ns-tools'),dateField=node('div','ns-date-field');
    dateField.append(node('span','','北京时间'),lunarDateButton({node,api,title:'选择日记日期',value:date,choose:goto,range:()=>({scope,personaId})}));
    const chatList=new Map(n.chats);for(const e of [...data.entries,...data.settings])if(!chatList.has(e.scope))chatList.set(e.scope,e.scope);
    if(scope&&!chatList.has(scope))chatList.set(scope,scope);
    f.append(dateField,picker(node,'聊天',chatList,scope,v=>{scope=v;render(data);}),picker(node,'人格',n.people,personaId,v=>{personaId=v;render(data);}));target.append(f);
    const strip=node('div','ns-days');strip.setAttribute('aria-label','选择日记日期');
    for(const offset of [-2,-1,0,1,2]){
      const key=shift(date,offset),d=button(key.slice(5).replace('-','/'),()=>goto(key),'quiet');d.setAttribute('aria-label',key);d.setAttribute('aria-pressed',String(!offset));strip.append(d);
    }
    target.append(strip);
    const entries=data.entries.filter(e=>e.date===date&&matches(e));
    if(!entries.length)target.append(node('p','ns-empty',date+' · 当前范围没有日记。'));
    for(const e of entries){
      const article=node('article','ns-reading');article.append(node('small','',n.chat(e.scope)+' · '+n.person(e.personaId)+(e.edited?' · 人工编辑':'')),node('h2','',e.title),node('p','ns-prose',e.text));
      const bar=node('div','ns-actions');
      bar.append(button('编辑正文',()=>edit('编辑日记',[{name:'text',label:'正文',type:'textarea',rows:10,max:4000,value:e.text,required:true}],async v=>{await api('notebook/edit',{scope:e.scope,personaId:e.personaId,date:e.date,text:v.text});await refresh();},'手动保存后，自动整理会保留这篇正文。'),'quiet'),
        button('来源与版本',()=>history(ctx,e.noteId,e.sources||[]),'quiet'),
        button('导出文本',()=>{const url=URL.createObjectURL(new Blob([e.title+'\n\n'+e.text],{type:'text/plain;charset=utf-8'}));const a=node('a');a.href=url;a.download=e.date+'-日记.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);},'quiet'),
        button('遗忘',async()=>{if(confirm('遗忘这篇日记及正文版本？聊天原文会保留。')){await api('cognition/note/delete',{id:e.noteId});await refresh();}},'quiet danger'));
      article.append(bar);target.append(article);
    }
    const management=node('details','ns-manage');management.open=expanded;management.ontoggle=()=>{if(management.isConnected)expanded=management.open;};
    management.append(node('summary','','整理与计划'));
    const base=[{name:'scope',label:'聊天',type:'select',options:authorized,value:scope,required:true},{name:'personaId',label:'人格',type:'select',options:n.people,value:personaId,required:true}];
    const actions=node('div','ns-actions');
    actions.append(button('从聊天生成日记（调用模型）',()=>{edit('从聊天生成日记',[...base,{name:'date',label:'北京时间日期',type:'date',value:date,required:true},{name:'force',label:'重新生成并保存新版本（可能覆盖手动正文）',type:'checkbox',value:false}],async v=>{
      const r=await api('notebook/write',v);notice(r.message||({existing:'已复用现有日记',completed:'日记已保存',empty:'当天没有可用来源'}[r.status]||r.status));date=v.date;scope=v.scope;personaId=v.personaId;await refresh();
    },'使用所选人格当天的聊天来源。','生成日记');
      styleEditorDate(node,api,'date',false);
    },'secondary'),
      button('新建日记计划',()=>edit('新建日记计划',[...base,...notebookPlanFields()],async v=>{if(data.settings.some(s=>s.scope===v.scope&&s.personaId===v.personaId))throw Error('计划已存在，请编辑已有计划');await api('notebook/settings',notebookPlanValues(v));await refresh();},'新计划默认关闭。'),'quiet'));
    management.append(actions);
    const scoped={...data,settings:data.settings.filter(matches),entries, tasks:data.tasks.filter(matches),missing:data.missing.filter(matches)};
    notebookControls({target:management,data:scoped,api,node,button,edit,notice,refresh,chats:()=>n.chats,personas:()=>n.people,filterScope:scope,filterPersona:personaId});
    management.append(node('h3','','整理任务与用量'));
    for(const j of data.jobs.filter(matches).slice(0,15))management.append(node('p','',j.date+' · '+(notebookLabels[j.status]||j.status)+' · '+j.estimate+' token'+(j.error?' · '+j.error:'')));
    target.append(management);
  }
  return {select,route,render};
}

export function styleEditorDate(node,api,name,optional){
  const input=document.getElementById('edit-'+name);
  if(!input)return;
  input.hidden=true;
  input.after(lunarDateButton({node,api,value:input.value,optional,title:'选择日期',choose:v=>{
    input.value=v;input.dispatchEvent(new Event('input',{bubbles:true}));
  },range:()=>({scope:document.getElementById('edit-scope')?.value||'',personaId:document.getElementById('edit-personaId')?.value||''})}));
}
