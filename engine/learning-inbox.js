import {shelfFilter,shelfNames} from './note-shelf.js';

const statuses={pending:'待审核',approved:'已批准',rejected:'已拒绝',revoked:'已撤回',completed:'已完成',failed:'失败',interrupted:'已中断',cancelled:'已取消',running:'运行中'};

// Pair equal lines by occurrence, then keep the longest sequence in reading order.
// Insertions, removals and moved passages stay visible without a quadratic diff table.
function compareLines(before,after){
  const split=text=>text?text.split(/\r?\n/):[];
  const left=split(before),right=split(after),positions=new Map();
  right.forEach((line,index)=>{
    if(!positions.has(line))positions.set(line,{indices:[],next:0});
    positions.get(line).indices.push(index);
  });
  const tails=[];
  left.forEach((line,index)=>{
    const bucket=positions.get(line);
    if(!bucket||bucket.next===bucket.indices.length)return;
    const match=bucket.indices[bucket.next++];
    let low=0,high=tails.length;
    while(low<high){
      const mid=(low+high)>>>1;
      if(tails[mid].right<match)low=mid+1;else high=mid;
    }
    const pair={left:index,right:match,previous:tails[low-1]};
    tails[low]=pair;
  });
  const unchanged=[new Set(),new Set()];
  for(let pair=tails.at(-1);pair;pair=pair.previous){
    unchanged[0].add(pair.left);unchanged[1].add(pair.right);
  }
  return [left,right].map((lines,side)=>lines.map((text,i)=>({text,changed:!unchanged[side].has(i)})));
}
export function installLearningInbox({target,node,button,getCatalog,edit,viewText,notice,api,reload}){
  let scope='',person='',tab='pending',toolsOpen=false;
  const route=()=> 'learning-inbox?'+new URLSearchParams({scope,personaId:person});
  const el=id=>document.getElementById(id);
  function sheet(title){
    viewText(title,'');
    const box=node('div','li-sheet');
    el('editorFields').replaceChildren(box);return box;
  }
  function render(data){
    const catalog=getCatalog(),names=shelfNames(catalog);
    const chatLabel=scope=>{
      const name=names.chat(scope);
      if(name&&name!==scope)return name;
      const peer=String(scope||'').split(':').at(-1);
      return peer?(scope.includes(':group:')?'群聊':'聊天')+' · '+peer:'聊天未标注';
    };
    const belongs=r=>chatLabel(r.scope)+' · '+names.person(r.personaId);
    const head=node('header','li-head'),draftButton=button('人格草稿 · '+data.drafts.length,showDrafts,'secondary');
    head.append(node('h1','','学习与审核'),draftButton);
    const filters=node('div','li-filters');
    async function change(chat,id){
      const before=[scope,person];scope=chat;person=id;target.inert=true;
      try{if(!await reload()){[scope,person]=before;render(data);}}finally{target.inert=false;}
    }
    filters.append(shelfFilter(node,'聊天',names.chats,scope,v=>change(v,person)),shelfFilter(node,'人格',names.people,person,v=>change(scope,v)),button('刷新',reload,'quiet'));
    const tabs=node('div','li-tabs'),rows=node('div','li-rows');
    tabs.setAttribute('role','group');tabs.setAttribute('aria-label','审核状态');
    const pending=data.candidates.filter(c=>c.status==='pending');
    const handled=data.candidates.filter(c=>c.status!=='pending');
    const switcher=[];
    for(const [id,label,items] of [['pending','待审核',pending],['handled','已处理',handled]]){
      const b=button(label+' · '+items.length,()=>{tab=id;draw();},'quiet');
      tabs.append(b);switcher.push([id,b]);
    }
    function draw(){
      for(const [id,b] of switcher)b.setAttribute('aria-pressed',String(id===tab));
      const items=tab==='pending'?pending:handled;rows.replaceChildren();
      if(!items.length)rows.append(node('p','li-empty',tab==='pending'?'当前范围没有待审核建议。':'当前范围还没有审核记录。'));
      for(const c of items){
        const b=button('',()=>inspect(c),'li-row');b.dataset.status=c.status;
        const meta=node('small','li-row-meta');
        meta.append(node('span','li-source-count',c.sourceCount?c.sourceCount+' 条原文':'手动提交'),node('span','li-owner',belongs(c)));
        if(c.status!=='pending')meta.append(node('span','li-status',statuses[c.status]||c.status));
        b.append(node('strong','',c.text),meta);
        rows.append(b);
      }
    }
    const tools=node('details','li-tools');tools.open=toolsOpen;tools.ontoggle=()=>{if(tools.isConnected)toolsOpen=tools.open;};
    tools.append(node('summary','','自动整理与任务'));
    const actions=node('div','li-actions');actions.append(button('自动整理设置',()=>configure(false),'secondary'),button('生成候选 · 调用模型',()=>configure(true),'quiet'));
    tools.append(actions);
    const scoped=data.settings.filter(s=>(!scope||s.scope===scope)&&(!person||s.personaId===person));
    for(const s of scoped)tools.append(node('p','li-small',belongs(s)+' · 候选'+(s.enabled?'开启':'关闭')+' · 日记'+(s.diary?'开启':'关闭')));
    tools.append(node('h3','','任务记录'));
    if(!data.jobs.length)tools.append(node('p','li-small','当前范围还没有任务。'));
    for(const j of data.jobs){
      const item=node('div','li-job');
      item.append(node('strong','',(j.kind==='diary'?'日记整理':'成长候选')+' · '+(statuses[j.status]||j.status)),node('small','',belongs(j)+' · '+j.created+' · 预计 '+(j.estimate??'—')+' token'));
      if(j.error)item.append(node('span','',j.error));
      if(j.id===data.activeId)item.append(button('取消此任务',async()=>{await api('learning-inbox/cancel',{id:j.id});await reload();},'quiet'));
      tools.append(item);
    }
    const toolbar=node('div','li-toolbar');toolbar.append(tabs,filters);
    target.replaceChildren(head,toolbar,rows,tools);draw();

    async function inspect(c){
      const box=sheet('审核建议');box.textContent='读取原文…';
      let d;
      try{d=await api('learning-inbox/candidate?id='+encodeURIComponent(c.id));}
      catch(e){box.textContent=e.message;return;}
      if(!box.isConnected||!el('editor').open)return;
      box.classList.add('li-reader');
      const summary=node('div','li-summary');
      const scopeLine=node('div','li-impact');
      scopeLine.append(node('strong','','仅此聊天'),node('span','',belongs(d)),node('small','li-status',statuses[d.status]||d.status));
      summary.append(scopeLine,node('p','li-proposal',d.text));
      const sources=node('section','li-scroll');sources.tabIndex=0;sources.setAttribute('aria-label','关联原文');
      sources.append(node('h3','','关联原文 · '+d.sourceCount));
      for(const m of d.sources){
        const quote=node('blockquote');quote.append(node('small','','#'+m.id+' · '+m.created),node('p','',m.text));sources.append(quote);
      }
      if(!d.sourceCount)sources.append(node('p','li-small','手动提交，未关联聊天原文。'));
      const bar=node('div','li-actions');
      const message=node('span','li-decision-note',d.reason||(d.status==='pending'?'批准后用作该聊天的人格表达偏好。':''));
      message.setAttribute('role','status');bar.append(message);
      for(const [op,label] of d.status==='pending'?[['reject','拒绝'],['approve','批准']]:d.status==='approved'?[['revoke','撤回批准']]:[]){
        const b=button(label,async()=>{
          bar.inert=true;
          try{await api('cognition/review',{id:d.id,action:op});if(box.isConnected&&el('editor').open)el('editor').close();await reload();}
          catch(e){message.textContent=e.message;}
          finally{bar.inert=false;}
        },op==='approve'?'primary':'secondary');
        if(op==='approve'&&d.reason)b.disabled=true;bar.append(b);
      }
      box.replaceChildren(summary,sources);
      if(message.textContent||bar.childElementCount>1)box.append(bar);
    }

    function showDrafts(){
      const box=sheet('人格草稿');box.append(node('p','li-small','草稿归属于人格。应用后，使用该人格的聊天将采用新的基础卡。'));
      if(!data.drafts.length)box.append(node('p','','当前人格范围没有草稿。'));
      for(const d of data.drafts){
        const b=button('',()=>compare(d),'li-row');b.append(node('strong','',d.excerpt),node('small','',names.person(d.personaId)+' · '+d.created));box.append(b);
      }
    }
    async function compare(d){
      const box=sheet('对照基础卡');box.textContent='读取中…';
      let pair;
      try{pair=await api('learning-inbox/draft?id='+encodeURIComponent(d.id));}
      catch(e){box.textContent=e.message;return;}
      if(!box.isConnected||!el('editor').open)return;
      const both=node('div','li-compare');
      const diff=compareLines(pair.current,pair.text);
      for(const [side,lines] of diff.entries()){
        const panel=node('section'),caption=node('h3','',side?'草稿正文':'当前基础卡');
        const count=lines.filter(line=>line.changed).length;
        if(count)caption.append(node('small','',side?'新增 '+count+' 行':'移除 '+count+' 行'));
        panel.append(caption);
        for(const line of lines){
          const p=node('p',line.changed?'li-change':'',line.text||'\u00a0');
          if(line.changed)p.dataset.sign=side?'+':'−';
          panel.append(p);
        }
        if(!lines.length)panel.append(node('p','li-small','尚未填写'));
        both.append(panel);
      }
      const apply=button('应用到基础卡',async()=>{
        if(!confirm('用这份草稿替换「'+names.person(d.personaId)+'」的基础卡？已有版本会保留。'))return;
        apply.disabled=true;
        try{await api('learning-inbox/apply',{id:d.id,expected:pair.current});if(box.isConnected&&el('editor').open)el('editor').close();await reload();notice('已应用人格草稿。');}
        finally{apply.disabled=false;}
      },'secondary');
      apply.disabled=pair.text===pair.current;
      const bar=node('div','li-actions');bar.append(button('返回草稿',showDrafts,'quiet'),apply);
      const impact=node('div','li-impact');
      impact.append(node('strong','','所有使用此人格的聊天'),node('span','',names.person(d.personaId)));
      if(apply.disabled)impact.append(node('small','','两份正文相同'));
      box.classList.add('li-reader');both.classList.add('li-scroll');both.tabIndex=0;both.setAttribute('aria-label','基础卡和草稿正文对照');
      box.replaceChildren(impact,both,bar);
    }

    function configure(generate){
      const fields=[{name:'scope',label:'聊天',type:'select',options:names.chats,value:scope||names.chats[0]?.[0],required:true},
        {name:'personaId',label:'人格',type:'select',options:names.people,value:person||catalog.contacts.items.find(c=>c.scope===(scope||names.chats[0]?.[0]))?.policy.personaId||'default',required:true}];
      let expected;
      if(!generate)fields.push({name:'enabled',label:'自动生成成长候选',type:'checkbox'},{name:'diary',label:'启用该聊天的人格日记计划',type:'checkbox'});
      edit(generate?'生成成长候选':'自动整理设置',fields,async v=>{
        if(generate)await api('cognition/learning/run',{...v,kind:'learning'});
        else await api('learning-inbox/settings',{...v,expected});
        await reload();notice(generate?'整理已完成。':'自动整理设置已保存。');
      },generate?'将调用所选聊天的模型；生成的建议仍需审核。':'日记开关与「角色日记」中的同一计划同步。',generate?'调用模型生成':'保存设置');
      if(generate)return;
      const loadValues=()=>{
        const s=data.settings.find(s=>s.scope===el('edit-scope').value&&s.personaId===el('edit-personaId').value);
        expected={enabled:!!s?.enabled,diary:!!s?.diary};el('edit-enabled').checked=expected.enabled;el('edit-diary').checked=expected.diary;
      };
      el('edit-scope').addEventListener('change',loadValues);el('edit-personaId').addEventListener('change',loadValues);loadValues();
    }
  }
  return {render,route};
}
