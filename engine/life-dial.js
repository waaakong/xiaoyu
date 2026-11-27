const pad = value => String(value).padStart(2,'0');
const hourText = hour => pad(hour)+':00';

function clockFor(zone) {
  const formatter = new Intl.DateTimeFormat('en-GB',{timeZone:zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
  return at => formatter.format(at);
}

function activeAt(hour, start, end) {
  return start===end || (start<end ? hour>=start && hour<end : hour>=start || hour<end);
}

// Search real instants so a skipped or repeated local hour follows the configured zone.
export function nextRhythmChange(now, clock, start, end) {
  if (start===end) return null;
  const awake = at => activeAt(Number(clock(at).slice(0,2)),start,end);
  const minute = 60000, base = Math.floor(now/minute)*minute, current = awake(base);
  for (let offset=15;offset<=48*60;offset+=15) {
    if (awake(base+offset*minute)===current) continue;
    for (let i=offset-14;i<=offset;i++) if (awake(base+i*minute)!==current) return base+i*minute;
  }
  return null;
}

export function installLifeDial({life, node, button, edit, notice, viewText, getCatalog, api, refresh, label}) {
  let paintClock = () => {};
  const account = () => getCatalog().contacts.account;
  const contacts = () => getCatalog().contacts.items.filter(c=>c.policy.enabled);
  const contactName = scope => contacts().find(c=>c.scope===scope)?.name || scope || '未选择';
  function reviewOptions() {
    return contacts().map(c=>{
      const id=c.policy.personaId, name=getCatalog().personas.find(p=>p.id===id)?.name || id;
      const edition={default:'原版',campus:'校园版'}[id];
      return [c.scope,c.name+' · '+(edition ? edition+' '+name : name||'未绑定人格')];
    });
  }

  function openSheet(title, fields, save, hint, submit) {
    edit(title,fields,async values=>{
      try { await save(values); }
      catch(error) {
        document.getElementById('editorHint').textContent=error.message;
        throw error;
      }
    },hint,submit);
    const dialog=document.getElementById('editor'), submitButton=document.getElementById('editorSave');
    dialog.classList.add('rhythm-sheet');
    dialog.addEventListener('close',()=>{dialog.classList.remove('rhythm-sheet');submitButton.disabled=false;},{once:true});
    return submitButton;
  }

  function configure(group,c) {
    if(group==='schedule')return openSchedule(c,!!account());
    const check=(name,label)=>({name,label,type:'checkbox',value:c[name]});
    const num=(name,label,min,max)=>({name,label,type:'number',value:c[name],min,max,required:true});
    const groups={
      random:['本地行为',[check('randomEnabled','允许随机本地行为'),num('randomMinutes','间隔（分钟）',30,10080),num('randomJitterMinutes','随机浮动（分钟）',0,120),num('idleMinutes','至少空闲（分钟）',1,10080),num('randomDailyLimit','24 小时行为上限',1,10)],'达到排期后，还要满足活跃时段、空闲时长和次数限制。'],
      review:['模型复核',[check('reviewEnabled','允许后台调用模型复核心情'),num('reviewEvery','复核间隔（对话轮数）',1,100),num('reviewDailyLimit','24 小时调用上限',1,50),num('reviewTokenLimit','24 小时 token 预算',100,100000)],'复核会消耗模型额度，结果保存在本机。'],
      notify:['聊天通知',[check('notifyEnabled','允许将状态通知发到聊天'),{name:'notifyScope',label:'接收聊天',type:'select',options:[['','不选择'],...contacts().map(v=>[v.scope,v.name+' · '+v.peer])],value:c.notifyScope},num('notifyDailyLimit','24 小时通知上限',1,30)],'仅向所选已授权聊天发送状态通知，遵守免打扰时段。']
    };
    const [title,fields,hint]=groups[group];
    const canSave=!!account();
    const saveButton=openSheet(title,fields,async values=>{
      if(group==='notify' && values.notifyEnabled && !values.notifyScope) throw Error('请选择已授权的接收聊天');
      for(const f of fields) if(f.type==='number') values[f.name]=Number(values[f.name]);
      await api('life/settings',values);
      await refresh('life');
      notice(title+'已保存');
    },canSave?hint:'在「微信接入」核验账号后，可保存此微信空间的设置。','保存设置');
    saveButton.disabled=!canSave;
  }

  function openSchedule(c,canSave) {
    const hours=Array.from({length:24},(_,h)=>[String(h),hourText(h)]);
    const saveButton=openSheet('编辑作息',[
      {name:'enabled',label:'启用生活节律',type:'checkbox',value:c.enabled},
      {name:'awakeStart',label:'活跃开始',type:'select',options:hours,value:String(c.awakeStart)},
      {name:'awakeEnd',label:'活跃结束',type:'select',options:hours,value:String(c.awakeEnd)},
      {name:'timeZone',label:'作息时区',value:c.timeZone,required:true}
    ],async ({enabled,awakeStart,awakeEnd,timeZone})=>{
      await api('life/settings',{enabled,awakeStart:Number(awakeStart),awakeEnd:Number(awakeEnd),timeZone:timeZone.trim()});
      await refresh('life');notice('作息已保存');
    },canSave?'按所选时区执行。':'核验微信账号后可保存。','保存作息');
    saveButton.disabled=!canSave;
    const dialog=document.getElementById('editor'),fields=document.getElementById('editorFields');
    dialog.classList.add('schedule-editor');
    const field=name=>document.getElementById('edit-'+name);
    const enabled=field('enabled'),start=field('awakeStart'),end=field('awakeEnd'),zone=field('timeZone');
    enabled.setAttribute('role','switch');
    const toggle=enabled.closest('label');toggle.classList.add('schedule-switch');
    const range=node('div','schedule-range');
    range.append(start.closest('label'),end.closest('label'));
    const summary=node('div','schedule-summary'),duration=node('strong'),dayType=node('span');
    summary.setAttribute('role','status');summary.append(duration,dayType);
    const strip=node('div','schedule-strip'),early=node('i'),late=node('i');
    strip.setAttribute('aria-hidden','true');strip.append(early,late);
    const ticks=node('div','schedule-ticks');
    ticks.setAttribute('aria-hidden','true');
    for(const hour of ['00','06','12','18','24'])ticks.append(node('span','',hour));
    const preview=node('div','schedule-preview');preview.append(summary,strip,ticks);
    const zoneField=zone.closest('label');zoneField.classList.add('schedule-zone');
    const zones=node('datalist');zones.id='schedule-zones';
    for(const id of new Set([c.timeZone,'Asia/Shanghai','UTC',...(Intl.supportedValuesOf?.('timeZone')||[])])){
      const option=node('option');option.value=id;zones.append(option);
    }
    zone.setAttribute('list',zones.id);zone.spellcheck=false;
    zone.oninput=()=>zone.setCustomValidity('');
    zone.onchange=()=>{
      try {new Intl.DateTimeFormat('zh-CN',{timeZone:zone.value.trim()});zone.setCustomValidity('');}
      catch {zone.setCustomValidity('请填写有效时区，例如 Asia/Shanghai。');}
    };
    fields.replaceChildren(toggle,range,preview,zoneField,zones);
    function segment(el,left,right){
      el.style.left=(left/24*100)+'%';
      el.style.width=((right-left)/24*100)+'%';
    }
    function update(){
      const a=Number(start.value),b=Number(end.value),span=(b-a+24)%24||24;
      duration.textContent='活跃 '+span+' 小时';
      dayType.textContent=!enabled.checked?'节律已暂停':a===b?'全天活跃':b<a?'次日结束':'当日结束';
      preview.classList.toggle('paused',!enabled.checked);
      segment(early,a===b?0:a,a>=b?24:b);
      segment(late,0,a>b?b:0);
    }
    for(const input of [start,end,enabled])input.addEventListener('change',update);
    update();
    let connect;
    if(!canSave){
      connect=node('button','quiet schedule-connect','前往微信接入');connect.type='button';
      connect.onclick=()=>{
        document.getElementById('closeEditor').click();
        if(!dialog.open)document.querySelector('#primaryNavigation [data-page="wechatConnection"]')?.click();
      };
      saveButton.before(connect);
    }
    dialog.addEventListener('close',()=>{dialog.classList.remove('schedule-editor');connect?.remove();},{once:true});
  }

  function manualReview() {
    const options=reviewOptions();
    openSheet('手动复核心情',[{name:'scope',label:'聊天与绑定人格',type:'select',options,required:true,value:options[0]?.[0]}],async ({scope})=>{
      const contact=contacts().find(c=>c.scope===scope);
      if(!contact?.policy.personaId) throw Error('聊天授权或人格已变化，请重新打开。');
      const result=await api('life/review',{scope,personaId:contact.policy.personaId});
      notice('心情复核'+(result.status==='completed'?'完成':'未完成'));
      await refresh('life');
    },'调用一次当前聊天的模型，使用该人格有来源的近期对话。','调用模型复核');
  }

  function render(d) {
    const c=d.settings, clock=clockFor(c.timeZone);
    const date=new Intl.DateTimeFormat('zh-CN',{timeZone:c.timeZone,month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const oldOpen=life.querySelector('.rhythm-log')?.open;
    const title=node('header','rhythm-head');
    title.append(node('h1','','生活节律'),button('刷新',()=>refresh('life'),'quiet'));
    const hero=node('article','rhythm-hero'),dial=node('div','rhythm-dial');
    dial.setAttribute('aria-hidden','true');
    dial.style.setProperty('--arc-start',(c.awakeStart*15)+'deg');
    dial.style.setProperty('--arc-span',(((c.awakeEnd-c.awakeStart+24)%24)||24)*15+'deg');
    const hand=node('div','rhythm-hand');
    hand.append(node('i','rhythm-moon'));
    dial.append(node('i','rhythm-ticks'),node('i','rhythm-orbit'),hand);
    for(const [i,h] of ['00','06','12','18'].entries())dial.append(node('span','rhythm-mark m'+i,h));
    const time=node('time','rhythm-time');dial.append(time);
    const info=node('div','rhythm-info'),phase=node('h2'),zone=node('div','rhythm-zone');
    const schedule=c.awakeStart===c.awakeEnd?'全天活跃':hourText(c.awakeStart)+' — '+hourText(c.awakeEnd)+(c.awakeEnd<c.awakeStart?'（跨午夜）':'');
    const localTime=node('span');
    zone.append(localTime,node('span','',c.timeZone));
    if(c.enabled && Number.isFinite(d.rhythm?.energy))zone.append(node('span','', ' · 设定精力 '+Math.round(d.rhythm.energy*100)+'%'));
    info.append(zone,phase,node('p','rhythm-schedule','设定时段　'+schedule),button('编辑作息',()=>configure('schedule',c),'primary'));
    hero.append(dial,info);
    let transition=0,lastMinute='';
    paintClock=()=>{
      const now=Date.now(),wall=clock(now);
      if(lastMinute===wall && transition>now)return;
      lastMinute=wall;
      const [hour,minute]=wall.split(':').map(Number);
      time.textContent=wall;
      localTime.textContent='当地时间 '+wall;
      hand.style.transform='rotate('+((hour+minute/60)*15)+'deg)';
      if(!transition || now>=transition)transition=nextRhythmChange(now,clock,c.awakeStart,c.awakeEnd)??Infinity;
      const active=activeAt(hour,c.awakeStart,c.awakeEnd);
      phase.textContent=!c.enabled?'生活节律已暂停':transition===Infinity?'全天活跃':(active?'活跃至 ':'休息至 ')+clock(transition);
    };
    paintClock();
    const policies=node('div','rhythm-policies');
    function policy(key,name,on,detail) {
      const row=node('section','rhythm-policy');
      const caption=node('div','rhythm-policy-label'),state=node('span','rhythm-state',on?(c.enabled?'开启':'随节律暂停'):'关闭');
      if(on&&c.enabled)state.classList.add('is-on');
      caption.append(node('h3','',name),state);
      const control=button('设置',()=>configure(key,c),'quiet');control.setAttribute('aria-label',name+'设置');
      row.append(caption,node('p','',detail),control);policies.append(row);
    }
    const due=d.nextRandom? (d.nextRandom>Date.now()?'最早可尝试 '+date.format(d.nextRandom):'已到排期，等待运行条件'):'等待排期';
    policy('random','本地行为',c.randomEnabled,c.randomEnabled&&c.enabled?due:'空闲 '+c.idleMinutes+' 分钟后可尝试 · 24 小时最多 '+c.randomDailyLimit+' 次');
    policy('review','模型复核',c.reviewEnabled,'24 小时最多 '+c.reviewDailyLimit+' 次 · '+c.reviewTokenLimit.toLocaleString()+' token');
    policy('notify','聊天通知',c.notifyEnabled,c.notifyScope?'接收聊天　'+contactName(c.notifyScope):'尚未指定接收聊天');
    const links=node('div','rhythm-tools'),review=button('手动复核心情',manualReview,'quiet');
    const message=!c.enabled?'节律已暂停':!contacts().length?'手动复核需要已授权聊天':'';
    review.disabled=!!message;
    links.append(review);
    if(message)links.append(node('small','',message));
    links.append(button('心情与时间线',()=>document.querySelector('[data-page="companion"]').click(),'quiet'));
    const events=node('section','rhythm-events');
    events.append(node('h2','','近期事件'));
    for(const e of d.events.slice(0,35)){
      const row=node('div','rhythm-event');
      row.append(node('time','',date.format(e.updated)),node('span','',e.service+' · '+label(e.kind)+' · '+label(e.reason)+(e.count>1?'（合并 '+e.count+' 次）':'')));
      events.append(row);
    }
    if(!d.events.length)events.append(node('p','rhythm-empty','暂无事件'));
    const jobs=node('details','rhythm-log');jobs.open=!!oldOpen;
    jobs.append(node('summary','','后台任务与用量（'+d.jobs.length+'）'));
    for(const j of d.jobs){
      const row=node('div','rhythm-event');
      row.append(node('time','',date.format(j.created)),node('span','',label(j.kind)+' · '+label(j.status)),button('详情',()=>viewText('后台任务记录',JSON.stringify(j,null,2)),'quiet'));
      jobs.append(row);
    }
    if(!d.jobs.length)jobs.append(node('p','rhythm-empty','暂无后台任务'));
    life.replaceChildren(title,hero,policies,links,events,jobs);
  }
  return {render,tick:()=>paintClock()};
}
