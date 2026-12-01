import {shelfFilter,shelfNames} from './note-shelf.js';

const kinds={fact:'事实',preference:'偏好',event:'事件',commitment:'约定',relationship:'关系表达',media:'媒体记忆'};
const states={pending:'待审核',active:'有效',superseded:'已替代',queued:'排队中',paused:'已暂停',running:'整理中',completed:'已完成',invalid:'来源失效'};
function sourceTime(value){
  if(!value)return '未记录';
  const iso=String(value).replace(' ','T');
  const date=new Date(/Z$|[+-]\d\d:\d\d$/.test(iso)?iso:iso+'Z');
  return Number.isFinite(+date)?date.toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'未记录';
}

export function installArchiveDesk({target,api,node,button,edit,viewText,notice,getCatalog,reload,setRange}){
  let status='pending',page=0,toolsOpen=false;
  const route=(scope,personaId)=>'memory-archive/desk?'+new URLSearchParams({scope,personaId,status,page});

  function render({archive,budget},scope,personaId){
    page=archive.page;
    const names=shelfNames(getCatalog());
    const chat=id=>names.chat(id)===id?(id.split(':').at(-1)||id):names.chat(id);
    const range=(scope?chat(scope):'本平台全部聊天')+' · '+(personaId?names.person(personaId):'全部人格');
    const sheet=title=>{
      viewText(title,'');
      const box=node('div','ad-sheet');
      document.getElementById('editorFields').replaceChildren(box);
      return box;
    };
    const heading=node('div','ad-heading');
    heading.append(node('h1','','记忆整理'),button('刷新',reload,'quiet'));
    async function change(s,p,tab,index){
      const before={status,page};
      status=tab;page=index;setRange(s,p);target.inert=true;
      try{
        if(!await reload()&&heading.isConnected){
          status=before.status;page=before.page;setRange(scope,personaId);render({archive,budget},scope,personaId);
        }
      }finally{target.inert=false;}
    }
    const tabs=node('div','ad-tabs');
    tabs.setAttribute('role','group');tabs.setAttribute('aria-label','档案状态');
    for(const [id,label] of [['pending','待审核'],['active','有效档案']]){
      const tab=button(label+' · '+archive.counts[id],()=>change(scope,personaId,id,0),'quiet');
      tab.setAttribute('aria-pressed',String(status===id));tabs.append(tab);
    }
    const filters=node('div','ad-filters');
    filters.append(shelfFilter(node,'聊天',names.chats,scope,v=>change(v,personaId,status,0)),
      shelfFilter(node,'人格',names.people,personaId,v=>change(scope,v,status,0)));
    const toolbar=node('div','ad-toolbar');toolbar.append(tabs,filters);
    const list=node('div','ad-list');
    for(const item of archive.items){
      const row=button('',()=>inspect(item),'ad-row');
      row.append(node('strong','',item.title));
      const meta=node('small','ad-meta');
      if(item.replaces&&status==='pending')meta.append(node('span','ad-update','将更新旧档案'));
      meta.append(node('span','',kinds[item.kind]||item.kind),node('span','',item.sources.length+' 条原文'),
        node('span','',chat(item.scope)+' · '+names.person(item.personaId)));
      row.append(meta);list.append(row);
    }
    if(!archive.items.length)list.append(node('p','ad-empty',status==='pending'?'当前范围没有待审核记忆。':'当前范围没有有效档案。'));
    if(archive.pages>1){
      const nav=node('div','ad-pager');
      const previous=button('上一页',()=>change(scope,personaId,status,page-1),'quiet');
      const next=button('下一页',()=>change(scope,personaId,status,page+1),'quiet');
      previous.disabled=page===0;next.disabled=page>=archive.pages-1;
      nav.append(previous,node('small','',String(page+1)+' / '+archive.pages),next);list.append(nav);
    }

    const tools=node('details','ad-tools');tools.open=toolsOpen;
    tools.ontoggle=()=>{if(tools.isConnected)toolsOpen=tools.open;};
    tools.append(node('summary','','历史整理与设置'));
    const queue=node('section','ad-queue');
    queue.append(node('h2','','整理历史记忆'),node('p','ad-scan','扫描范围 · '+range),
      node('p','ad-muted','执行任务时会调用各聊天绑定的模型。今日已用 '+budget.calls+' / '+budget.maxCalls+' 次，预估用量 '+budget.tokens+' / '+budget.maxTokens+' Token。'));
    queue.append(button('开始整理',async()=>{
      if(!confirm('扫描「'+range+'」的重要原文并加入整理队列？执行任务时将调用模型并消耗 Token。'))return;
      const r=await api('memory-archive/queue',{scope,personaId,confirm:true});
      await reload();notice('已检查 '+r.scanned+' 条原文，选中 '+r.selected+' 条，新增 '+r.queued+' 个任务。');
    },'secondary'));
    tools.append(queue,node('h3','','整理任务'));
    if(!archive.jobs.length)tools.append(node('p','ad-muted','当前范围没有整理任务。'));
    for(const job of archive.jobs){
      const row=node('div','ad-job'),info=node('div');
      info.append(node('strong','',(states[job.status]||job.status)+' · '+chat(job.scope)),node('small','',
        [names.person(job.personaId),job.reason,'已尝试 '+job.attempts+' 次','预估 '+job.estimate+' Token'].filter(Boolean).join(' · ')));
      row.append(info);
      if(!['completed','invalid'].includes(job.status))row.append(button(job.status==='paused'?'恢复':'暂停',async()=>{
        await api('memory-archive/task',{id:job.id,action:job.status==='paused'?'resume':'pause'});await reload();
      },'quiet'));
      tools.append(row);
    }
    const maintenance=node('details','ad-maint');
    maintenance.append(node('summary','','召回诊断与语义设置'),node('p','ad-muted',
      (archive.semantic.configured?(archive.semantic.error||'本地语义已配置 · 已索引 '+archive.semantic.indexed+' 项'):'本地语义未开启，当前使用关键词和事件检索。')+' · 媒体理解 '+archive.media+' 条'));
    const controls=node('div','ad-controls');
    const diagnostic=button('诊断档案匹配',()=>edit('记忆候选诊断',[
      {name:'query',label:'原问题',required:true},...(scope.includes(':group:')?[{name:'memberId',label:'群成员微信 ID（可选）'}]:[])
    ],async v=>{viewText('检索与过滤诊断',JSON.stringify(await api('memory-archive/explain',{scope,personaId,...v}),null,2));},range,'查看诊断'),'quiet');
    const index=button('为当前范围建立索引',async()=>{
      const r=await api('memory-archive/index',{scope,personaId});await reload();notice('已更新 '+r.indexed+' 项本地索引。');
    },'quiet');
    diagnostic.disabled=index.disabled=!scope||!personaId;
    if(diagnostic.disabled)maintenance.append(node('p','ad-muted','选择聊天和人格后可以诊断匹配、建立索引。'));
    controls.append(diagnostic,button('语义设置',configure,'quiet'),index);
    maintenance.append(controls);tools.append(maintenance);
    target.replaceChildren(heading,toolbar,list,tools);

    function configure(){
      const s=archive.settings;
      edit('档案召回与本地语义',[
        {name:'enabled',label:'启用档案召回',type:'checkbox',value:s.enabled},
        {name:'diaryRecall',label:'允许按需召回本聊天本人格日记',type:'checkbox',value:s.diaryRecall},
        {name:'embeddingEnabled',label:'启用本地语义检索',type:'checkbox',value:s.embeddingEnabled},
        {name:'embeddingProvider',label:'语义引擎',type:'select',options:[['local','内置离线模型'],['service','本机嵌入服务']],value:s.embeddingProvider??'service'},
        {name:'embeddingUrl',label:'本机服务地址',value:s.embeddingUrl},
        {name:'embeddingModel',label:'本机服务模型名称',value:s.embeddingModel}
      ],async v=>{await api('memory-archive/settings',v);await reload();},'更换模型会清理旧向量。');
      const provider=document.getElementById('edit-embeddingProvider');
      const showService=()=>{for(const id of ['embeddingUrl','embeddingModel'])document.getElementById('edit-'+id).closest('label').hidden=provider.value!=='service';};
      provider.addEventListener('change',showService);showService();
    }

    async function inspect(item){
      const box=sheet(item.status==='pending'?'审阅记忆':'有效档案');
      const open=()=>box.isConnected&&document.getElementById('editor').open;
      box.textContent='正在读取原文和版本…';
      let versions;
      try{versions=await api('memory-archive/versions?id='+encodeURIComponent(item.id));}
      catch(e){if(open())box.textContent=e.message;return;}
      if(!open())return;
      const record=versions.find(v=>v.id===item.id);
      if(!record||record.status!==item.status||record.revision!==item.revision){
        box.textContent='档案或原文已变化，请关闭并刷新。';return;
      }
      const pending=record.status==='pending',update=pending&&!!record.replaces;
      const previous=versions.find(v=>v.id===record.replaces);
      const impact=node('div','ad-impact');
      impact.append(node('strong','',kinds[record.kind]||record.kind),node('span','',chat(record.scope)+' · '+names.person(record.personaId)));
      const content=node('div','ad-scroll');content.tabIndex=0;content.setAttribute('aria-label','记忆对照与来源');
      const compare=node('div',update?'ad-compare paired':'ad-compare');
      function passage(label,record,highlight){
        const part=node('section',highlight?'ad-candidate':'');
        part.append(node('small','',label));
        if(record)part.append(node('h3','',record.title),node('p','',record.text));
        else part.append(node('p','','旧档案已失效或无法读取。'));
        return part;
      }
      if(update)compare.append(passage('此前档案 · '+(previous?(states[previous.status]||previous.status):'无法核对'),previous,false));
      compare.append(passage(pending?(update?'候选更新':'待审核记忆'):'有效记忆',record,pending));
      content.append(compare,node('h3','ad-evidence-title','原文证据 · '+record.sources.length));
      for(const s of record.sources){
        const quote=node('blockquote');
        quote.append(node('small','','原文 #'+s.messageId),node('p','',s.quote));content.append(quote);
      }
      content.append(node('p','ad-muted',[
        record.authority==='declaration'?'本人原话':'归纳记录','成员 '+record.owner,
        '来源时间 '+sourceTime(record.sourceAt),'事件日期 '+(record.occurredAt||'未明确')
      ].join(' · ')));
      const history=node('details','ad-versions');
      history.append(node('summary','','版本历史 · '+versions.length));
      for(const v of versions){
        history.append(passage((states[v.status]||v.status)+' · 来源 '+v.sources.map(s=>'#'+s.messageId).join('、'),v,false));
      }
      content.append(history);
      const more=node('details','ad-more');more.append(node('summary','','更多操作'));
      const bar=node('div','ad-decisions'),message=node('span','ad-muted');
      message.setAttribute('role','status');bar.append(message);
      const unavailable=update&&previous?.status!=='active';
      if(unavailable)message.textContent='旧档案已变化，无法批准此更新。';
      else if(update)message.textContent='批准后，候选内容将替代此前的有效档案。';
      let saving=false;
      async function decide(action){
        if(saving)return;
        if(action==='approve'&&!confirm(update?'确认用候选更新替代对照中的有效档案？':'确认此记忆与原文一致，批准在本聊天和人格中使用？'))return;
        if(action==='forget'&&!confirm('忘记此档案及同源衍生记忆？聊天原文保留，这些来源会停止召回，相关旧摘要也会清除。'))return;
        saving=true;bar.inert=more.inert=true;
        try{
          await api('memory-archive/review',{id:record.id,action,expectedRevision:record.revision,expectedStatus:record.status,expectedPreviousRevision:previous?.revision});
          if(open())document.getElementById('editor').close();
          if(heading.isConnected&&!target.hidden)await reload();
          notice(({approve:update?'档案已更新':'记忆已批准',reject:'候选已拒绝',forget:'档案已忘记'})[action]);
        }catch(e){message.textContent=e.message;}
        finally{saving=false;bar.inert=more.inert=false;}
      }
      more.append(button('忘记此档案',()=>decide('forget'),'quiet danger'));content.append(more);
      if(pending){
        const approve=button(update?'批准更新':'批准',()=>decide('approve'),'primary');approve.disabled=unavailable;
        bar.append(button('拒绝',()=>decide('reject'),'quiet'),approve);
      }
      box.replaceChildren(impact,content,bar);
    }
  }
  return {route,render};
}
