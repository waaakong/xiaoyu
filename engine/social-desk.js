function createSocialDesk({section,node,button,scheduledPanel,api,edit,notice,viewText,getCatalog,reload,
  globalEditor,candidate,test,compose,labels,openChat}) {
  const dialog=node('dialog','social-sheet');
  dialog.setAttribute('aria-labelledby','social-sheet-title');
  section.append(dialog);
  let sheet=null;
  const time=at=>at ? new Date(at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}) : '尚未计划';
  const statuses={delivered:'已送达',silent:'保持安静',preview:'仅本机预览',failed:'失败',cancelled:'已取消',unknown:'投递未知',completed:'已完成',expired:'已过期',interrupted:'已中断',running:'执行中',pending:'待执行',generating:'正在生成',submitting:'正在投递','preview-generating':'正在生成候选'};
  function local(label,action,cls='quiet'){
    const b=node('button',cls,label);b.type='button';b.onclick=action;return b;
  }
  function navigate(id){
    dialog.close();
    document.querySelector('#primaryNavigation [data-page="'+id+'"]')?.click();
  }
  function fold(title,...children){
    const d=node('details','social-fold');
    d.append(node('summary','',title),...children);
    return d;
  }
  return function render(state,social,scheduled){
    const contacts=getCatalog().contacts.items;
    const allowed=contacts.filter(c=>c.policy.enabled);
    const byScope=new Map(contacts.map(c=>[c.scope,c]));
    const states=new Map(state.states.map(item=>[item.scope,item]));
    const names=scope=>byScope.get(scope)?.name || scope;
    const pending=scheduled.tasks.filter(t=>t.status==='pending').sort((a,b)=>a.due-b.due);
    const taskById=new Map(scheduled.tasks.map(t=>[t.id,t]));
    const recent=[
      ...state.jobs.map(j=>({when:j.started,scope:j.scope,label:'主动陪伴',detail:j.detail,status:j.status,tokens:j.tokens})),
      ...scheduled.runs.map(r=>({when:r.started,scope:taskById.get(r.taskId)?.scope||r.scope,label:'定时任务',detail:r.detail,status:r.status}))
    ].sort((a,b)=>b.when-a.when);
    const activity=items=>{
      const list=node('div','social-log');
      for(const row of items){
        const line=node('div','social-event');
        line.append(node('time','',time(row.when)),node('span','',row.label+' · '+(names(row.scope)||'聊天')),node('strong','',statuses[row.status]||row.status));
        const notes=[row.detail,Number.isFinite(row.tokens)?row.tokens+' token':''].filter(Boolean);
        if(notes.length)line.append(node('small','footnote',notes.join(' · ')));
        list.append(line);
      }
      if(!items.length)list.append(node('p','footnote','暂无运行记录。'));
      return list;
    };
    const caps=[['quote','引用回复'],['poke','拍一拍'],['forward','合并转发']];
    const supported=caps.filter(([id])=>social.send?.[id]);
    const schedulePanel=()=>scheduledPanel({state:scheduled,api,node,button,edit,notice,viewText,getCatalog,reload});
    function chatDetail(c){
      const item=states.get(c.scope),p=c.policy.proactive||{};
      const body=node('div','social-detail');
      const companion=node('section'),schedule=node('section');
      const gate=!state.running?'服务未启动':!state.settings.enabled?'总开关关闭':!p.enabled?'聊天开关关闭':item?(labels[item.blockedBy]||item.blockedBy||'满足触发条件'):'等待互动记录';
      companion.append(node('h3','','主动陪伴'),node('strong','',gate));
      if(item){
        companion.append(node('p','footnote','最近互动 '+time(item.state?.activity)+' · 下次检查 '+time(item.state?.due)),
          node('p','footnote','今日发送 '+item.counts.sent+'/'+item.policy.dailyLimit+' 次 · 生成 '+item.counts.generations+'/'+item.policy.generationLimit+' 次 · 已用 '+item.counts.tokens+'/'+item.policy.tokenLimit+' token · 未回复 '+(item.state?.unanswered||0)+' 次'));
      }
      companion.append(local('打开聊天设置',()=>{dialog.close();openChat(c.scope);}));
      if(state.running){
        const result=node('p','footnote');
        result.setAttribute('role','status');
        companion.append(button('只检查条件',async()=>{
          try {
            const r=await api('proactive/preview',{scope:c.scope});
            result.textContent=labels[r.blockedBy]||r.blockedBy||'当前满足触发条件。';
          } catch(error) {result.textContent=error.message;}
        },'quiet'),
          button('生成候选 · 使用模型额度',()=>candidate(c.scope),'quiet'),
          result,fold('发送测试',button('一次实发测试',()=>test(c.scope),'quiet')));
      }
      const native=schedulePanel();
      const own=native.querySelector('[data-chat-scope="'+CSS.escape(c.scope)+'"]');
      schedule.append(node('h3','','此聊天的定时任务'));
      if(own)schedule.append(own);
      for(const card of native.querySelectorAll('[data-task-scope="'+CSS.escape(c.scope)+'"]'))schedule.append(card);
      if(!scheduled.tasks.some(j=>j.scope===c.scope))schedule.append(node('p','footnote','此聊天暂无定时任务。'));
      body.append(companion,schedule,fold('最近记录',activity(recent.filter(r=>r.scope===c.scope))));
      return body;
    }
    function showSheet(type,scope){
      sheet={type,scope};
      let title,content;
      if(type==='chat'){
        const c=allowed.find(c=>c.scope===scope);
        if(!c){dialog.close();return;}
        title=c.name;content=chatDetail(c);
      }else if(type==='schedule'){
        title='定时任务管理';content=schedulePanel();
      }else{title='最近活动';content=activity(recent);}
      const head=node('div','social-sheet-head'),h=node('h2','',title);
      h.id='social-sheet-title';
      head.append(h,local('关闭',()=>dialog.close()));dialog.replaceChildren(head,content);
      if(!dialog.open)dialog.showModal();
    }
    const title=node('div','social-head');
    title.append(node('h1','','社交与主动陪伴'),button('刷新',()=>reload(),'quiet'));
    const lead=node('div','social-lead');
    function card(name,status,desc){
      const c=node('article','social-card');c.append(node('h2','',name),node('strong','social-state',status),node('p','',desc));lead.append(c);return c;
    }
    const active=state.states.filter(item=>byScope.get(item.scope)?.policy.enabled && item.policy.enabled);
    const relevant=active.find(i=>!i.blockedBy)||active[0];
    const companion=card('主动陪伴',!state.running?'服务未启动':state.settings.enabled?'总开关已开启':'总开关关闭',
      !state.running?'接入微信后可查看运行规则。':state.settings.enabled&&relevant?names(relevant.scope)+' · '+(labels[relevant.blockedBy]||relevant.blockedBy||'满足触发条件'):
      '免打扰 '+state.settings.dndStart+':00—'+state.settings.dndEnd+':00（北京时间）');
    if(!state.running)companion.append(local('前往微信接入',()=>navigate('wechatConnection'),'social-primary'));
    else{
      companion.append(button('陪伴规则与免打扰',()=>globalEditor(state.settings),'quiet'));
      if(state.settings.enabled)companion.append(button('暂停主动陪伴',async()=>{await api('proactive/save',{enabled:false});await reload();},'quiet'));
    }
    const next=pending[0];
    const sched=card('定时任务',scheduled.settings.enabled?'总开关已开启':'总开关关闭',
      next?'最近排期 '+time(next.due)+' · '+(next.title||names(next.scope)):'暂无待执行的定时任务。');
    sched.append(local('管理定时任务',()=>showSheet('schedule')));
    const log=node('section','social-block'),lh=node('div','social-block-head');
    lh.append(node('h2','','最近活动'));
    if(recent.length>3)lh.append(local('查看全部',()=>showSheet('log')));
    log.append(lh,activity(recent.slice(0,3)));
    const chats=node('section','social-block');chats.append(node('h2','','按聊天查看'));
    if(allowed.length){
      const list=node('div','social-chat-list');
      for(const c of allowed){
        const b=local(c.name,()=>showSheet('chat',c.scope),'social-chat');
        b.append(node('small','',c.kind==='group'?'群聊 ›':'好友 ›'));list.append(b);
      }
      chats.append(list);
    }else{
      chats.append(node('p','footnote','暂无已授权聊天。'));
      if(state.running||contacts.length)chats.append(local('前往聊天与授权',()=>navigate('chats')));
    }
    const capRows=node('div','social-capabilities');
    for(const [id,name] of caps)capRows.append(node('p','',name+'　·　接收'+(social.receive?.[id]?'已接入':'未接入')+'　·　'+(social.send?.[id]?'支持原生发送，仍需客户端验收':'原生发送尚未核验')));
    if(social.reason)capRows.append(node('small','footnote',social.reason));
    const commands={quote:'/引用 消息编号 回复文字',poke:'/拍一拍（当前发送者）',forward:'/转发 编号1,编号2（当前聊天）'};
    if(supported.length)capRows.append(node('p','footnote','可用聊天命令：'+supported.map(([id])=>commands[id]).join('　')));
    if(supported.length&&allowed.length)capRows.append(button('预览社交动作',()=>compose(supported),'secondary'));
    const capabilities=fold('社交动作与通道能力',capRows);
    // Keep the open native dialog in the document during a data refresh.
    for(const child of [...section.children])if(child!==dialog)child.remove();
    section.prepend(title,lead,log,chats,capabilities);
    if(dialog.open && sheet)showSheet(sheet.type,sheet.scope);
  };
}
