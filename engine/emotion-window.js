import {createSelfModelUI} from './self-model-ui.js';

const styles={subtle:'细腻表达',explicit:'明显表达',off:'只记录，不影响回复'};
const editions={default:'原版',campus:'校园版'};
const stickers={'平静':'13','平静偏愉':'13','开心':'01','兴奋':'14','低落':'32','沮丧':'32','委屈':'03','累了':'08','担心':'40','烦躁':'02','有点恼火':'02','恼火':'75'};
const axes={calm:'平静',interest:'兴趣',worry:'担忧',low:'低落',energy:'精力',anger:'脾气',hurt:'委屈'};
const services={xiaoyu:'观测台运行时',codex:'Codex',dsh:'DSH',wechat:'微信',plugins:'AstrBot 插件'};
const kinds={recovered:'连接恢复',disconnected:'连接中断',failed:'任务未完成','process-started':'程序启动','process-stopped':'程序退出'};
const zone='Asia/Shanghai';
const day=new Intl.DateTimeFormat('zh-CN',{timeZone:zone,year:'numeric',month:'long',day:'numeric'});
const clock=new Intl.DateTimeFormat('zh-CN',{timeZone:zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
const stamp=at=>at?day.format(at)+' '+clock.format(at):'尚未采样';
const score=n=>Number.isFinite(n)?n.toFixed(2):'—';
function json(value,fallback) {
  if(typeof value!=='string')return value??fallback;
  try{return JSON.parse(value)??fallback;}catch{return fallback;}
}

export function installCompanion({api,node,button,edit,notice,showPage,getCatalog}) {
  const selfUI=createSelfModelUI({api,node,button,notice,getCatalog});
  const section=node('section','page companion-page');section.id='companion';section.hidden=true;
  document.querySelector('main').append(section);
  const entry=button('状态与情绪',()=>showPage('companion',ctx=>switchView('mood',ctx)));
  entry.dataset.page='companion';entry.dataset.title='状态与情绪';document.querySelector('nav').append(entry);
  const header=node('header','mood-heading'),nav=node('div','mood-nav');
  const moodTab=button('聊天心情',()=>switchView('mood'),'quiet'),systemTab=button('运行状态',()=>switchView('system'),'quiet');
  nav.setAttribute('role','group');nav.setAttribute('aria-label','状态视图');
  nav.append(moodTab,systemTab);header.append(node('h1','','状态与情绪'),nav);
  const filters=node('div','mood-filters'),body=node('div','mood-content'),system=node('div','mood-system');
  section.append(header,filters,body,system);
  const diagnostics=node('div');
  system.append(diagnostics);
  let mode='mood',scope='',persona='',seq=0,busy=false,filterSignature='',moodSignature='',renderedPair='';
  let selfPane=null,selfRequest=0;
  const contacts=()=>getCatalog().contacts.items;
  const allowed=()=>contacts().filter(c=>c.policy.enabled);
  const personName=id=>getCatalog().personas.find(p=>p.id===id)?.name||id;
  const edition=id=>(editions[id]||id)+' · '+personName(id);
  const chatName=id=>contacts().find(c=>c.scope===id)?.name||id;
  const selector=(caption,items,current,change)=>{
    const field=node('label'),select=node('select');select.setAttribute('aria-label',caption);
    for(const [id,text] of items){const opt=node('option','',text);opt.value=id;select.append(opt);}
    select.value=current;select.onchange=()=>change(select.value);field.append(node('span','',caption),select);return field;
  };

  function updateFilters(states) {
    const scopes=new Set([...allowed().map(c=>c.scope),...states.map(s=>s.scope)]);
    if(!scopes.has(scope)){scope=states.find(s=>scopes.has(s.scope))?.scope||scopes.values().next().value||'';persona='';}
    const contact=contacts().find(c=>c.scope===scope);
    const ids=new Set([...(contact?.policy.enabled?getCatalog().personas.map(p=>p.id):[]),...states.filter(s=>s.scope===scope).map(s=>s.personaId)]);
    if(!ids.has(persona))persona=ids.has(contact?.policy.personaId)?contact.policy.personaId:ids.values().next().value||'';
    const chatOptions=[...scopes].map(id=>[id,chatName(id)]);
    const personOptions=[...ids].map(id=>[id,edition(id)+(id===contact?.policy.personaId?' · 当前绑定':'')]);
    const signature=JSON.stringify([scope,persona,chatOptions,personOptions]);
    if(signature===filterSignature)return;
    filterSignature=signature;filters.replaceChildren();
    if(!scope)return;
    filters.append(selector('聊天',chatOptions,scope,id=>{scope=id;persona='';selectPair(states);}),
      selector('人格',personOptions,persona,id=>{persona=id;selectPair(states);}));
  }
  function selectPair(states){
    body.replaceChildren(node('p','mood-note','正在读取心情记录…'));moodSignature='';updateFilters(states);void load();
  }

  function settings(state) {
    const target={scope,personaId:persona};
    edit('情绪设置 · '+chatName(scope)+' · '+(editions[persona]||persona),[
      {name:'enabled',label:'感知本聊天的情绪线索',type:'checkbox',value:state.enabled},
      {name:'expressionStyle',label:'表达方式',type:'select',options:Object.entries(styles),value:state.expressionStyle}
    ],async values=>{await api('emotions/save',{...target,...values});await load();},'设置仅用于此聊天中的这份人格。','保存设置');
  }
  function timeline(rows) {
    const list=node('section','mood-timeline');
    const heading=node('div','mood-section-head');
    heading.append(node('h2','','心情时间线'),button('刷新',()=>load(),'quiet'));
    list.append(heading);
    let lastDate='';
    for(const row of rows){
      const date=day.format(row.created);
      if(date!==lastDate){list.append(node('h3','mood-date',date));lastDate=date;}
      const item=node('details','mood-event');item.dataset.row=row.id??String(row.created);
      const summary=node('summary'),type=row.source==='review'?'模型复核':row.source==='user'?'对话线索':'其他记录';
      summary.append(node('time','',clock.format(row.created)),node('span','mood-source',type),node('strong','',row.reason||'未记录原因'));
      item.append(summary);
      const before=json(row.beforeState,{}),after=json(row.afterState,{}),ids=json(row.sourceIds,[]);
      item.append(node('p','','效价 '+score(before.valence)+' → '+score(after.valence)+'　·　唤醒 '+score(before.arousal)+' → '+score(after.arousal)),
        node('p','','置信度 '+(Number.isFinite(row.confidence)?Math.round(row.confidence*100)+'%':'—')+'　·　来源消息 '+(ids.length?ids.join('、'):'无编号')));
      list.append(item);
    }
    if(!rows.length)list.append(node('p','mood-note','暂无变化记录'));
    return list;
  }
  function draw(state,rows) {
    const key=JSON.stringify([scope,persona]),writable=allowed().some(c=>c.scope===scope)&&!!getCatalog().contacts.account;
    const signature=JSON.stringify([key,state?.enabled,state?.expressionStyle,state?.label,state?.lastCue,state?.lastTurn,
      score(state?.valence),score(state?.arousal),Object.values(state?.axes||{}).map(score),rows,writable]);
    if(signature===moodSignature)return;
    const openRows=renderedPair===key?new Set(Array.from(body.querySelectorAll('details[open]'),d=>d.dataset.row)):new Set();
    renderedPair=key;moodSignature=signature;
    const card=node('article','mood-hero'),visual=node('div','mood-portrait'),copy=node('div','mood-copy');
    const hasRecord=!!state&&(rows.length>0||!!state.lastTurn||state.lastCue&&state.lastCue!=='不明显');
    if(hasRecord&&stickers[state.label]){
      const img=node('img');img.src='/mood-'+stickers[state.label]+'.webp';img.alt='';visual.append(img);
    }else{visual.classList.add('mood-idle');visual.setAttribute('aria-hidden','true');}
    copy.append(node('h2','',hasRecord?state.label:'尚无心情记录'));
    if(state){
      copy.append(node('small','mood-style',state.enabled?styles[state.expressionStyle]:'情绪感知已关闭'));
      if(rows.length)copy.append(node('p','mood-reason','最近变化 · '+(rows[0].reason||'未记录原因')));
      else copy.append(node('p','mood-reason',hasRecord?'最近语气线索 · '+state.lastCue:'此聊天与人格产生新的对话线索后，会在这里显示。'));
      const bar=node('div','mood-actions');
      if(writable){
        bar.append(button('情绪设置',()=>settings(state),'quiet'));
        if(hasRecord)bar.append(button('恢复平静',async()=>{
          if(!confirm('将'+chatName(scope)+'的'+edition(persona)+'恢复平静？'))return;
          await api('emotions/save',{scope,personaId:persona,reset:true});await load();
        },'quiet'));
      }
      copy.append(bar);
    }else{
      copy.append(node('p','mood-reason','接入并授权微信聊天后，可以查看伊蕾希娅在这段对话中的心情。'));
      copy.append(button(getCatalog().contacts.account?'查看聊天授权':'前往微信接入',()=>document.querySelector('#primaryNavigation [data-page="'+(getCatalog().contacts.account?'chats':'wechatConnection')+'"]')?.click(),'quiet'));
    }
    card.append(visual,copy);body.replaceChildren(card);
    if(hasRecord){
      const details=node('details','mood-measures');details.dataset.row='measures';
      details.append(node('summary','','情绪指标'),node('p','','效价 '+score(state.valence)+'　·　唤醒 '+score(state.arousal)));
      const nums=node('div','mood-axes');
      for(const [k,name] of Object.entries(axes))if(Number.isFinite(state.axes?.[k]))nums.append(node('span','',name+' '+Math.round(state.axes[k]*100)+'%'));
      details.append(nums);body.append(details);
    }
    body.append(timeline(rows));
    for(const item of body.querySelectorAll('details'))item.open=openRows.has(item.dataset.row);
  }

  function panel(title){const p=node('section','mood-panel');p.append(node('h2','',title));return p;}
  function systemOverview(sense,emotion){
    const overview=panel('程序与连接'),tools=node('div','mood-actions');
    tools.append(button('刷新',async()=>{
      await load();
      if(selfPane?.parentElement.open)await refreshSelf(selfPane);
    },'quiet'),button(sense.enabled?'暂停状态感知':'开启状态感知',async()=>{await api('awareness/save',{enabled:!sense.enabled});await load();},'quiet'));
    overview.append(tools);
    for(const [id,name] of Object.entries(services)){
      const s=sense.services[id],proc=sense.enabled&&!sense.processStale&&sense.processes?.supported?sense.processes[id]:undefined;
      const row=node('div','mood-service');
      row.append(node('strong','',name),node('span','',s?.connected?'已连接':'未连接'),node('span','',s?.busy?'正在处理任务':'无已报告任务'));
      const extra=[id==='xiaoyu' && s?.source==='小鱼运行时'?'本机运行时':s?.source];
      if(id!=='plugins')extra.push(typeof proc==='boolean'?(proc?'进程运行中':'未检测到进程'):'进程采样未知或已过期');
      row.append(node('small','',extra.filter(Boolean).join(' · ')));overview.append(row);
    }
    const m=sense.computer,pc=panel('本机电脑'),size=n=>Number.isFinite(n)?(n/1024**3).toFixed(1)+' GB':'未知';
    pc.append(node('p','',m?'CPU '+(Number.isFinite(m.cpuPercent)?m.cpuPercent.toFixed(1)+'%':'等待采样')+' · 内存 '+size(m.memoryUsed)+' / '+size(m.memoryTotal)+' · 开机 '+(m.uptimeSeconds/3600).toFixed(1)+' 小时':'状态感知已暂停'),node('small','','进程采样 '+stamp(sense.processAt)+(sense.processStale?' · 已过期或待采样':'')));
    const events=panel('程序事件');
    if(sense.events.length)events.append(button('清空程序事件',async()=>{
      if(!confirm('清空本机记录的程序事件？'))return;
      await api('awareness/save',{enabled:sense.enabled,clearEvents:true});await load();
    },'quiet'));
    for(const e of sense.events.slice(0,30))events.append(node('p','',stamp(e.at)+'　'+(services[e.service]||e.service)+' · '+(kinds[e.kind]||e.kind)+(e.platform?' · '+e.platform:'')));
    if(!sense.events.length)events.append(node('p','mood-note','暂无程序事件'));
    if(sense.storageError)events.append(node('p','mood-note','事件暂时无法保存。'));
    const fixed=node('details','mood-panel');fixed.append(node('summary','','全聊天固定记忆'));
    fixed.append(node('p','mood-note','本平台的人格与新聊天共用。'));
    for(const r of emotion.fixedMemories)fixed.append(node('p','',r.text));
    if(!emotion.fixedMemories.length)fixed.append(node('p','mood-note','尚未设置'));
    if(emotion.resetAt)fixed.append(node('p','mood-note','旧记忆遗忘边界 · '+stamp(emotion.resetAt)));
    return [overview,pc,events,fixed];
  }

  async function refreshSelf(pane){
    const request=++selfRequest,host=node('div');
    try{await selfUI.render(host,()=>refreshSelf(pane));if(pane===selfPane&&request===selfRequest)pane.replaceChildren(host);}
    catch(error){if(pane===selfPane&&request===selfRequest)pane.replaceChildren(node('p','mood-note',error.message),button('重新读取',()=>refreshSelf(pane),'quiet'));}
  }
  async function load({isCurrent=()=>true}={}) {
    const request=++seq,valid=()=>request===seq&&isCurrent();
    busy=true;
    try{
      const emotion=await api('emotions');
      if(!valid())return false;
      if(mode==='system'){
        const sense=await api('awareness');
        if(!valid())return false;
        if(!selfPane){
          const self=node('details','mood-panel mood-self');
          selfPane=node('div');
          self.append(node('summary','','自我状态与能力'),selfPane);
          self.ontoggle=()=>{if(self.open)void refreshSelf(selfPane);};
          system.append(self);
        }
        const fixedOpen=diagnostics.querySelector('details')?.open;
        const panels=systemOverview(sense,emotion);panels.at(-1).open=!!fixedOpen;
        diagnostics.replaceChildren(...panels);
      }else{
        updateFilters(emotion.states);
        if(!scope||!persona){draw(null,[]);return true;}
        const query='?scope='+encodeURIComponent(scope)+'&personaId='+encodeURIComponent(persona);
        const [records,history]=await Promise.all([api('emotions'+query),api('life/emotion-history'+query)]);
        if(!valid())return false;
        draw(records.states[0],history);
      }
      return true;
    }catch(error){
      if(valid()){
        const dest=mode==='system'?diagnostics:body;
        dest.replaceChildren(node('p','mood-note','读取失败 · '+error.message),button('重试',()=>load(),'quiet'));
        moodSignature='';
      }
      return valid();
    }finally{if(request===seq)busy=false;}
  }
  function switchView(next,ctx){
    mode=next;const mood=next==='mood';
    moodTab.setAttribute('aria-pressed',String(mood));systemTab.setAttribute('aria-pressed',String(!mood));
    filters.hidden=!mood;body.hidden=!mood;system.hidden=mood;
    return load(ctx);
  }
  const timer=setInterval(()=>{
    if(!section.hidden&&!document.hidden&&!busy&&!section.contains(document.activeElement)&&!document.querySelector('dialog[open]'))void load();
  },5000);
  window.addEventListener('beforeunload',()=>clearInterval(timer));
  return {load};
}
