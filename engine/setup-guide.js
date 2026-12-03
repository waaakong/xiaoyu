function element(tag,text,cls){
  const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;
}
export function installSetupGuide({api,afterSave}){
  const id=name=>document.getElementById(name),dialog=id('wizard'),body=id('wizardBody'),progress=id('wizardSteps');
  const next=id('wizardNext'),back=id('wizardBack'),later=id('skipWizard'),title=dialog.querySelector('h2');
  title.id='guideTitle';dialog.setAttribute('aria-labelledby',title.id);
  const hint=element('p','','guide-error');hint.setAttribute('role','status');body.after(hint);
  const resume=element('button','返回配置向导','guide-resume secondary');resume.hidden=true;
  document.querySelector('#workspace > header').after(resume);
  const stages=['准备连接','选择聊天','确认并启用'];
  const checks=[['environment','本机环境','环境与依赖','dependencies'],['engine','回复引擎','连接引擎','engines'],['wechat','微信账号','核验微信','wechatConnection']];
  const overview=id('overview'),entry=element('button','打开配置向导','secondary guide-entry');
  overview.prepend(entry);entry.onclick=open;
  let data,draft,listMode=false,busy=false,query='',pending=Promise.resolve(),polling=false,revision=0;
  const selected=c=>draft.changes[c.scope]??c.enabled;
  const chosen=()=>data.contacts.filter(selected);
  const ready=()=>Object.values(data.ready).every(Boolean);
  function newDraft(){return {step:0,changes:{},personaId:null,model:null,customModel:false,engine:null};}
  function persist(){
    if(!data.account)return;
    const payload={account:data.account,draft:structuredClone(draft)};
    pending=pending.catch(()=>{}).then(()=>api('setup-guide/draft',payload));
    pending.catch(e=>{if(dialog.open)hint.textContent='草稿未保存：'+e.message;});
  }
  function step(n){draft.step=n;persist();render();title.focus();}
  function button(text,fn){
    const b=element('button',text,'secondary');b.type='button';
    b.onclick=()=>act(fn);return b;
  }
  function message(text){body.append(element('p',text,'guide-copy'));}
  async function act(fn){
    if(busy)return;busy=true;dialog.setAttribute('aria-busy','true');body.inert=true;later.disabled=true;hint.textContent='';
    try{await fn();}catch(e){hint.textContent=e.message;}finally{busy=false;body.inert=false;later.disabled=false;dialog.removeAttribute('aria-busy');}
  }
  function accept(fresh,start=false){
    const changed=!data||data.account!==fresh.account;
    data=fresh;
    if(start||changed){
      draft=fresh.draft||newDraft();listMode=fresh.completed&&!fresh.draft;query='';
    }
    if(!ready())draft.step=0;
    else if(draft.step===0&&!listMode)draft.step=1;
    if(draft.step===2&&!chosen().length)draft.step=1;
  }
  async function refresh(start=false,scan=false){
    const n=++revision;
    await pending.catch(()=>{});
    const fresh=await api('setup-guide'+(scan?'?check=1':''));
    if(n!==revision||!dialog.open)return;
    accept(fresh,start);render();
  }
  function visit(page){
    if(!listMode)persist();
    const entry=document.querySelector('[data-page="'+page+'"]');
    if(!entry)throw Error('此入口暂不可用，请重新打开工作台');
    resume.hidden=false;dialog.close();entry.click();resume.focus();
  }
  async function open(){
    if(dialog.open)return;
    resume.hidden=true;data=null;query='';hint.textContent='';progress.replaceChildren();
    title.textContent='正在检查配置';body.replaceChildren(element('p','正在读取当前微信空间…'));
    next.hidden=false;next.disabled=true;back.hidden=true;dialog.showModal();
    try{await refresh(true,true);}catch(e){hint.textContent=e.message;next.textContent='重新检查';next.disabled=false;next.onclick=()=>act(()=>refresh(true,true));}
  }
  function checklist(){
    for(const [key,label,link,page] of checks){
      const row=element('div',null,'guide-row');
      row.append(element('strong',label),element('span',data.ready[key]?(key==='wechat'?data.account:key==='engine'?data.engine.toUpperCase():'已就绪'):'待准备','guide-state'));
      if(!data.ready[key]||listMode)row.append(button(data.ready[key]?'查看设置':link,()=>visit(page)));
      body.append(row);
    }
  }
  function chatList(){
    message('勾选允许伊蕾希娅回复的聊天。首次使用可以先选一个熟悉的好友。');
    const search=element('input');search.type='search';search.placeholder='搜索好友或群聊';search.setAttribute('aria-label',search.placeholder);search.value=query;
    const count=element('p','','guide-copy'),box=element('div',null,'guide-contacts');
    const update=()=>{const n=chosen().length;count.textContent='已选择 '+n+' 个聊天';next.disabled=!n;};
    function rows(){
      box.replaceChildren();const needle=query.trim().toLowerCase();
      for(const c of data.contacts.filter(c=>(c.name+' '+c.scope).toLowerCase().includes(needle))){
        const label=element('label',null,'guide-contact'),input=element('input');input.type='checkbox';input.checked=selected(c);
        input.onchange=()=>{if(c.enabled===input.checked)delete draft.changes[c.scope];else draft.changes[c.scope]=input.checked;persist();update();};
        label.append(input,element('span',c.name),element('small',c.kind==='group'?'群聊':'好友'));box.append(label);
      }
      if(!box.childElementCount)box.append(element('p',data.contacts.length?'没有匹配的聊天，试试其他名称。':'联系人列表为空，请先同步微信联系人。'));
    }
    search.oninput=()=>{query=search.value;rows();};
    body.append(search,count,box,button('同步联系人',async()=>{
      await api('setup-guide/sync',{account:data.account});await refresh();
      if(!data.contacts.length)hint.textContent='仍未找到联系人，请检查微信连接后再同步。';
    }));
    if(!data.contacts.length)body.append(button('检查微信连接',()=>visit('wechatConnection')));
    rows();update();
  }
  function selectField(host,label,rows,value,change){
    const field=element('label',label,'guide-field'),select=element('select');
    for(const [v,text] of rows)select.add(new Option(text,v));
    select.value=value;select.onchange=()=>{change(select.value);persist();render(true);};field.append(select);host.append(field);
  }
  function review(expanded){
    const users=chosen(),persona=draft.personaId||data.defaults.personaId;
    const model=draft.customModel&&draft.engine===data.engine?draft.model:data.model;
    const names=items=>items.map(c=>c.name).join('、')||'无';
    const personaName=data.personas.find(p=>p.id===persona)?.name||persona;
    for(const [label,value] of [['微信账号',data.account],['回复角色',personaName],['回复模型',data.engine.toUpperCase()+' · '+(data.models.find(m=>m.id===model)?.name||model||'当前默认模型')],['允许回复',names(users)],['本次新增',names(users.filter(c=>!c.enabled))],['本次停用',names(data.contacts.filter(c=>c.enabled&&!selected(c)))]]){
      const row=element('div',null,'guide-row');row.append(element('strong',label),element('span',value));body.append(row);
    }
    const more=element('details');more.open=expanded;more.append(element('summary','调整角色和模型'));
    selectField(more,'默认角色',data.personas.map(p=>[p.id,p.name]),persona,v=>draft.personaId=v);
    const models=data.models.map(m=>[m.id,m.name]);if(model&&!models.some(([v])=>v===model))models.unshift([model,model]);
    if(data.engine!=='dsh')models.unshift(['','沿用引擎默认模型']);
    selectField(more,'默认模型',models,model||'',v=>{draft.customModel=true;draft.engine=data.engine;draft.model=v||null;});
    body.append(more);next.textContent='保存并启用这 '+users.length+' 个聊天';
    next.onclick=()=>act(async()=>{
      await pending.catch(()=>{});
      try{
        await api('setup-guide/finish',{account:data.account,before:data.contacts.filter(c=>c.enabled).map(c=>c.scope).sort(),
          selected:users.map(c=>c.scope),defaults:data.defaults,engine:data.engine,model,personaId:persona});
      }catch(e){await refresh();throw e;}
      listMode=true;draft=newDraft();await refresh(true);hint.textContent='配置已保存。';await afterSave();
    });
  }
  function render(expanded=false){
    title.tabIndex=-1;title.textContent=listMode?'配置清单':stages[draft.step];
    dialog.querySelector('.eyebrow').textContent=listMode?'微信陪伴空间':'配置向导';
    later.textContent=listMode?'关闭':'稍后继续';body.replaceChildren();progress.replaceChildren();
    progress.hidden=listMode;next.hidden=false;next.disabled=false;back.hidden=listMode||draft.step===0;
    back.onclick=()=>act(()=>step(draft.step-1));next.textContent='下一步';next.onclick=()=>act(()=>step(draft.step+1));
    if(!listMode)for(const [i,name] of stages.entries()){const item=element('span',(i+1)+' '+name,i===draft.step?'current':i<draft.step?'done':'');if(i===draft.step)item.setAttribute('aria-current','step');progress.append(item);}
    if(listMode){
      message(ready()?'已完成配置 · 已授权 '+chosen().length+' 个聊天':'配置已保存，连接状态需要检查。');
      checklist();body.append(button('调整聊天授权',()=>{listMode=false;step(ready()?1:0);}));
      if(ready()){
        message('本机试答会使用模型额度，回复仅显示在这里。');
        body.append(button('测试本机回复',async()=>{const r=await api('setup-guide/trial',{account:data.account});hint.textContent=r.reply;}));
      }
      next.textContent='完成';next.onclick=()=>dialog.close();return;
    }
    if(draft.step===0){
      message('准备好以下三项后，就可以选择允许回复的聊天。');checklist();
      const missing=checks.find(([key])=>!data.ready[key]);next.textContent=missing?missing[2]:'选择聊天';
      next.onclick=()=>act(()=>missing?visit(missing[3]):step(1));
      body.append(button('重新检查',()=>refresh(false,true)));
    }else if(draft.step===1)chatList();else review(expanded);
  }
  later.onclick=()=>dialog.close();id('showWizard').onclick=open;resume.onclick=open;
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  dialog.addEventListener('close',()=>{if(!dialog.open)revision++;});
  let lastSignal;
  return async function observe(state){
    if(!dialog.open||!data||busy||polling)return;
    const {wechat,codex,engines}=state.connections;
    const signal=JSON.stringify([wechat.accountId,wechat.connected,wechat.accountVerified,codex.connected,
      engines.defaultEngine,engines.dsh.connected,engines.dsh.model,state.dependencies?.summary?.missingRequired]);
    if(data.account===wechat.accountId&&lastSignal===signal)return;
    const seen=revision;lastSignal=signal;
    polling=true;try{
      const fresh=await api('setup-guide');
      if(dialog.open&&data&&revision===seen&&!busy&&(fresh.account!==data.account||JSON.stringify(fresh.ready)!==JSON.stringify(data.ready))){
        accept(fresh);render();
      }
    }catch{lastSignal=null;}finally{polling=false;}
  };
}
