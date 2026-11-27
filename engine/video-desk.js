const platforms=[['bilibili','B站'],['douyin','抖音']];
const taskStates={paused:'已暂停','waiting-chat':'等待前台聊天结束',understanding:'正在理解本批内容','needs-login':'等待登录或验证','budget-limited':'预算不足'};
const day=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'long',day:'numeric'});
const time=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const duration=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');

export function installVideoDesk({video,node,button,edit,notice,viewText,api,refresh,label,stamp,getCatalog,people,settings,share}) {
  let data,mode='browse',busy=false,owner,formKey='',taskKey='',journalKey='',historyKey='';
  const reload=()=>refresh('video');
  const actions=()=>node('div','vd-actions');
  function fold(title,cls=''){
    const d=node('details',cls);d.append(node('summary','',title));return d;
  }
  function modal(title,fields,save,hint,submit){
    edit(title,fields,async values=>{
      try {await save(values);}
      catch(error){document.getElementById('editorHint').textContent=error.message;throw error;}
    },hint,submit);
    document.getElementById('editorFields').firstElementChild?.classList.add('video-sheet-field');
  }
  const head=node('header','vd-head');head.append(node('h1','','视频浏览'),button('刷新',reload,'quiet'));
  const modes=node('div','vd-modes');modes.setAttribute('role','group');modes.setAttribute('aria-label','浏览方式');
  const task=node('div'),compose=node('div'),hero=node('section','vd-hero');
  hero.append(task,modes,compose);
  const budget=node('section','vd-budget');budget.setAttribute('aria-label','两种模式共用的 24 小时预算');
  const prefs=fold('浏览设置与权限','vd-fold'),settingsBar=actions(),environment=node('p','vd-note');
  prefs.append(environment,settingsBar);
  const log=node('section','vd-journal'),logHead=node('div','vd-head'),works=node('div');
  logHead.append(node('h2','','观看手记'),button('观看日报',()=>modal('观看日报',[
    {name:'date',label:'记录日期',type:'date',value:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()),required:true}
  ],async v=>{const r=await api('video/report?date='+encodeURIComponent(v.date));viewText('观看日报',r.text);},'汇总本地观看记录。','查看日报'),'quiet'));
  log.append(logHead,works);
  const history=fold('运行记录与兴趣','vd-fold'),historyBody=node('div');history.append(historyBody);
  video.append(head,hero,budget,prefs,log,history);
  const state=s=>taskStates[s]||label(s);
  const mutate=async(route,body)=>{await api(route,body);await reload();};
  for(const [key,title] of [['browse','连续浏览'],['sample','短时采样']]){
    const b=button(title,()=>{if(mode!==key){mode=key;paintForm();}},'quiet');
    b.dataset.mode=key;modes.append(b);
  }
  const drafts={};
  function paintForm(){
    for(const b of modes.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    const c=data.settings, continuous=mode==='browse',hasActive=!!(data.active||data.browse?.active);
    const key=JSON.stringify([owner,mode,hasActive,c.platform,c.scope,c.keywords,c.personaId,people(),getCatalog().contacts.items.filter(v=>v.policy.enabled).map(v=>[v.scope,v.name,v.policy.personaId]),data.browser.available]);
    if(key===formKey)return;
    formKey=key;compose.replaceChildren();modes.hidden=hasActive;
    if(hasActive)return;
    const f=node('form','vd-form'),draft=drafts[mode]??={};
    function field(name,title,type,value,options,attrs={}){
      const l=node('label'),e=node(type==='select'?'select':'input');
      l.append(node('span','',title),e);e.name=name;
      if(options)for(const [id,name] of options){const o=node('option','',name);o.value=id;e.append(o);}
      if(type!=='select')e.type=type;
      Object.assign(e,attrs);e.value=draft[name]??value;
      if(options&&e.selectedIndex<0)e.selectedIndex=0;
      e.oninput=e.onchange=()=>{draft[name]=e.value;};return l;
    }
    const fields=node('div','vd-fields');
    fields.append(field('platform','平台','select',c.platform,platforms));
    if(continuous)fields.append(field('minutes','实际播放（分钟）','number',10,null,{required:true,min:1,max:30}));
    else fields.append(field('url','公开作品链接','url','',null,{maxLength:2048,placeholder:'留空按主题查找'}));
    fields.append(field('query','主题','text',c.keywords,null,{maxLength:continuous?150:300,placeholder:continuous?'留空看推荐':'兴趣关键词'}));
    f.append(fields);
    if(continuous){
      const options=fold('聊天与人格','vd-context'),list=node('div','vd-fields');
      const chats=getCatalog().contacts.items.filter(v=>v.policy.enabled);
      const contact=field('scope','关联聊天','select',c.scope,[['','本机任务'],...chats.map(v=>[v.scope,v.name+' · '+v.peer])]);
      const profile=field('personaId','观察人格','select',c.personaId,people());
      const sync=()=>{const chat=chats.find(v=>v.scope===contact.querySelector('select').value),p=profile.querySelector('select');p.disabled=!!chat;if(chat)p.value=chat.policy.personaId;else p.value=draft.personaId||c.personaId;};
      contact.querySelector('select').addEventListener('change',sync);sync();
      list.append(contact,profile);options.append(list);f.append(options);
    }
    const go=node('button','primary',continuous?'开始连续浏览':'开始采样');go.type='submit';
    const bar=actions();bar.append(go,node('small','vd-note',!owner?'在微信接入页核验账号后可启动。':!data.browser.available?'专用 Edge 尚未就绪。':'使用专用 Edge，内容分析计入模型预算。'));
    go.disabled=busy||!owner||!data.browser.available;
    if(!owner)bar.append(button('前往微信接入',()=>document.querySelector('#primaryNavigation [data-page=wechatConnection]')?.click(),'quiet'));
    f.append(bar);f.onsubmit=async event=>{
      event.preventDefault();if(go.disabled||busy)return;
      busy=true;go.disabled=true;
      const v=Object.fromEntries(new FormData(f));
      try{
        if(continuous){const personaId=f.elements.personaId.value;await mutate('video/browse/start',{...v,personaId,minutes:Number(v.minutes),notify:false});}
        else await mutate('video/start',v);
      }catch(e){notice(e.message,true);}
      finally{busy=false;formKey='';paintForm();}
    };
    compose.append(f);
  }
  function paintTask(){
    const j=data.browse?.active,a=data.active;
    const key=JSON.stringify([j,a,data.cooldowns]);
    if(key===taskKey)return;taskKey=key;task.replaceChildren();
    for(const [platform,until] of Object.entries(data.cooldowns||{}))if(until>Date.now())task.append(node('p','vd-note',label(platform)+'暂停至 '+stamp(until)+'，请在专用 Edge 检查。'));
    if(!j&&!a)return;
    task.append(node('small','vd-accent',(j?'连续浏览':'短时采样')+' · '+label((j||a).platform)),node('h2','',j?(j.current?.title||j.current?.url||state(j.status)):label(a.stage)));
    const bar=actions();
    if(j){
      const p=node('progress');p.max=j.targetSeconds;p.value=j.watchedSeconds;p.setAttribute('aria-label','累计实际播放');task.append(p,node('p','vd-note',state(j.status)+' · 实际播放 '+duration(j.watchedSeconds)+' / '+duration(j.targetSeconds)+' · 已看 '+j.clips+' 条 · 已分析 '+j.analysed+' 条'));
      const paused=j.status==='paused';
      bar.append(button(paused?'继续':'暂停',()=>mutate('video/browse/'+(paused?'resume':'pause'),paused?{id:j.id}:{}),'quiet'),button('停止连续浏览',()=>mutate('video/browse/stop',{}),'quiet danger'));
    }else bar.append(node('span','vd-note','开始于 '+stamp(a.started)),button('停止采样',()=>mutate('video/cancel',{}),'quiet danger'));
    task.append(bar);
  }
  function paintBudget(){
    const b=data.budget;
    const metrics=[['时长占额',(b.seconds/60).toFixed(1)+' / '+Math.round(b.limits.seconds/60)+' 分钟'],['模型调用',b.calls+' / '+b.limits.calls+' 次'],['token 占额',b.tokens.toLocaleString()+' / '+b.limits.tokens.toLocaleString()]];
    budget.replaceChildren(node('h2','','24 小时共用预算'));
    for(const [title,value] of metrics){const m=node('div');m.append(node('small','',title),node('strong','',value));budget.append(m);}
    if(b.unknownUsage)budget.append(node('small','vd-unknown',b.unknownUsage+' 次未报告用量，按估算占额'));
  }

  for(const [key,title] of [['browse','浏览与采样'],['budget','预算与缓存'],['auto','定时与分享']])settingsBar.append(button(title,()=>settings(data.settings,key,modal),'quiet'));
  settingsBar.append(button('聊天发起权限',()=>{
    const c=data.browse.settings;
    modal('聊天发起权限',[{name:'chatEnabled',label:'允许主人从已授权聊天发起',type:'checkbox',value:c.chatEnabled},
      {name:'chatUsers',label:'额外允许的成员账号',value:c.chatUsers.join('，'),max:2000}],v=>mutate('video/browse/settings',{chatEnabled:v.chatEnabled,chatUsers:v.chatUsers.split(/[，,\s]+/u).filter(Boolean)}),'多个账号以逗号分隔。群聊中仍需提及角色或使用唤醒词。','保存权限');
  },'quiet'),button('打开专用 Edge',()=>modal('打开专用 Edge',[{name:'platform',label:'平台',type:'select',options:platforms,value:data.settings.platform}],v=>mutate('video/open',v),'使用当前平台的专用浏览器资料。','打开浏览器'),'quiet'));

  async function frame(item,index){
    const r=await api('video/frame?itemId='+encodeURIComponent(item.id)+'&index='+index);
    const img=node('img');img.alt='第 '+(index+1)+' 张采样画面';img.src='data:'+r.mime+';base64,'+r.base64;return img;
  }
  const thumbnails=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries)if(isIntersecting){
      thumbnails.unobserve(target);
      frame({id:target.dataset.id},0).then(img=>{if(target.isConnected)target.append(img);}).catch(()=>{target.remove();});
    }
  });
  function work(i){
    const row=node('article','vd-work'),info=node('div','vd-work-info'),o=i.observation||{};
    if(o.frames?.length){
      const thumb=node('div','vd-thumb');thumb.dataset.id=i.id;row.append(thumb);thumbnails.observe(thumb);
    }
    const source=o.scope==='subtitles-only'?(o.transcript&&!o.captions?'仅转写':o.transcript?'字幕与转写':'仅字幕'):({playing:'播放中', 'metadata-only':'仅作品信息'}[o.scope]||label(o.scope)||'未记录观察依据');
    const at=Number.isFinite(i.created)?time.format(i.created):'时间未知';
    info.append(node('small','vd-accent',at+' · '+label(i.platform)+' · '+source),node('h3','',i.title||'未命名作品'),node('p','',i.summary||i.uncertainty||'尚无观察结论'));
    const more=fold('观察详情','vd-evidence');more.dataset.item=i.id;
    more.append(node('p','vd-note',[label(i.status),'实际播放 '+(o.watchedSeconds||0)+' 秒',o.notice,o.subtitleNotice,i.uncertainty].filter(Boolean).join(' · ')));
    if(typeof o.captions==='string'&&o.captions)more.append(node('p','','字幕 · '+o.captions));
    if(o.transcript)more.append(node('p','','本地转写 · '+o.transcript));
    const bar=actions(),url=node('a','','原作品');url.href=i.url;url.target='_blank';url.rel='noopener noreferrer';bar.append(url);
    if(o.frames?.length){
      const gallery=node('div','vd-gallery');more.append(gallery);
      const show=button('查看采样画面',async()=>{
        if(show.disabled)return;show.disabled=true;
        try{const images=await Promise.all(o.frames.map((_,index)=>frame(i,index)));gallery.replaceChildren(...images);show.hidden=true;}
        catch(e){gallery.textContent=e.message;}finally{show.disabled=false;}
      },'quiet');bar.append(show);
    }
    if(i.status==='analysed'){
      for(const [like,name] of [[true,'喜欢'],[false,'没兴趣']])bar.append(button(name,async()=>{await mutate('video/feedback',{itemId:i.id,like});notice('已保存兴趣反馈');},'quiet'));
      bar.append(button('分享前审核',()=>share(i),'quiet'));
    }
    more.append(bar);info.append(more);row.append(info);return row;
  }
  const entries=new Map();
  function journal(){
    const key=JSON.stringify(data.items);
    if(key===journalKey)return;
    journalKey=key;
    const next=[],used=new Set();
    let last='';
    for(const i of [...data.items].sort((a,b)=>b.created-a.created)){
      const date=Number.isFinite(i.created)?day.format(i.created):'日期未知';
      if(date!==last){next.push(node('h3','vd-day',date));last=date;}
      const signature=JSON.stringify(i);
      let entry=entries.get(i.id);
      if(entry?.signature!==signature){
        const row=work(i);
        if(entry){
          row.querySelector('details').open=entry.row.querySelector('details').open;
          const oldThumb=entry.row.querySelector('.vd-thumb');if(oldThumb)thumbnails.unobserve(oldThumb);
        }
        entry={signature,row};entries.set(i.id,entry);
      }
      used.add(i.id);next.push(entry.row);
    }
    for(const [id,entry] of entries)if(!used.has(id)){
      const thumb=entry.row.querySelector('.vd-thumb');if(thumb)thumbnails.unobserve(thumb);
      entries.delete(id);
    }
    if(!next.length)next.push(node('p','vd-note','暂无观看记录'));
    const keep=new Set(next);
    for(const child of [...works.children])if(!keep.has(child))child.remove();
    next.forEach((child,n)=>{if(works.children[n]!==child)works.insertBefore(child,works.children[n]||null);});
  }
  function records(){
    const list=data.browse?.jobs||[],key=JSON.stringify([list,data.jobs,data.interests,!!data.active,!!data.browse?.active]);
    if(key===historyKey)return;
    historyKey=key;historyBody.replaceChildren();
    const ids=new Set(list.map(j=>j.id));
    for(const j of list){
      const row=node('div','vd-record');row.append(node('strong','',label(j.platform)+' · 连续浏览 · '+state(j.status)),node('p','vd-note',stamp(j.created)+' · '+duration(j.watchedSeconds)+' / '+duration(j.targetSeconds)));
      if(j.report||j.reason)row.append(node('p','',j.report||j.reason));
      if(!data.active&&!data.browse?.active&&['needs-login','paused','failed'].includes(j.status))row.append(button('恢复此任务',()=>mutate('video/browse/resume',{id:j.id}),'quiet'));
      historyBody.append(row);
    }
    for(const j of data.jobs.filter(j=>!ids.has(j.id)))historyBody.append(node('p','vd-note',stamp(j.created)+' · '+label(j.platform)+' · '+state(j.status)+(j.reason?' · '+label(j.reason):'')));
    if(!list.length&&!data.jobs.length)historyBody.append(node('p','vd-note','暂无运行记录'));
    if(data.interests.length){historyBody.append(node('h3','','人格观看兴趣'));for(const i of data.interests)historyBody.append(node('p','vd-note',i.topic+' · '+i.score.toFixed(1)+' · '+i.basis));}
  }
  return function render(d){
    const nextOwner=getCatalog().contacts.account||'';
    if(owner!==nextOwner){for(const k of Object.keys(drafts))delete drafts[k];journalKey=historyKey=formKey=taskKey='';owner=nextOwner;}
    data=d;if(!d.browse)mode='sample';
    paintTask();paintForm();paintBudget();journal();records();
    environment.textContent='专用 Edge '+(d.browser.available?'已检测到':'未检测到')+' · 定时浏览'+(d.settings.autoEnabled?'已开启':'关闭')+' · 自动分享'+(d.settings.autoShare?'已开启':'关闭')+(d.settings.autoEnabled?' · 下次安排 '+stamp(d.nextAuto):'');
  };
}
