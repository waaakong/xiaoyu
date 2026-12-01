const names = {codex:'Codex', dsh:'DSH', unknown:'未知引擎'};
const platforms = {wechat:'微信', qq:'QQ', local:'本机自检'};
const time = value => value ? new Date(value).toLocaleString('zh-CN', {hour12:false}) : '未记录';
const number = value => Number.isFinite(value) ? value.toLocaleString('zh-CN') : '未记录';
const elapsed = value => Number.isFinite(value) ? (value / 1000).toFixed(1) + ' 秒' : '未记录';
let section = 'quota', platform = 'all', toolsOpen = false;

function thresholdSheet({edit, api, refresh}, settings) {
  const fields = [{name:'enabled',label:'启用额度提醒',type:'checkbox',value:settings.enabled}];
  const groups = [
    ['Codex 剩余（%）','warningPercent','criticalPercent',settings.warningPercent,settings.criticalPercent],
    ...['CNY','USD'].map(c=>[c==='CNY'?'人民币（¥）':'美元（$）',c+'Warning',c+'Critical',settings.wallets[c].warning,settings.wallets[c].critical]),
  ];
  for (const [label,w,c,warning,critical] of groups) {
    fields.push({name:w,label:label+'提醒',value:warning,required:true},{name:c,label:label+'严重',value:critical,required:true});
  }
  edit('额度提醒',fields,async v=>{
    for (const key of ['warningPercent','criticalPercent']) {
      if(!v[key].trim()) throw Error('请填写 Codex 百分比阈值。');
    }
    await api('engines/quota-settings',{
      enabled:v.enabled,warningPercent:Number(v.warningPercent),criticalPercent:Number(v.criticalPercent),
      wallets:Object.fromEntries(['CNY','USD'].map(c=>[c,{warning:v[c+'Warning'],critical:v[c+'Critical']}])),
    });
    await refresh();
  },'余额提醒按充值余额计算。','保存提醒');
  const body=document.getElementById('editorFields');
  const matrix=document.createElement('div');
  matrix.className='ed-thresholds';
  for (const label of ['额度来源','提醒','严重']) {
    const cell=document.createElement('small');cell.textContent=label;matrix.append(cell);
  }
  for (const [title,w,c] of groups) {
    const text=document.createElement('span');text.textContent=title;matrix.append(text);
    for (const name of [w,c]) {
      const input=document.getElementById('edit-'+name), label=input.parentElement;
      input.setAttribute('aria-label',label.textContent);
      input.inputMode='decimal';
      label.firstChild.remove();
      matrix.append(label);
    }
  }
  body.append(matrix);
}

function quotaCard(node, id, snapshot, online) {
  const card=node('article','ed-quota-card');
  card.append(node('h3','',id==='codex'?'Codex · 窗口额度':'DSH · 账号钱包'));
  const read=snapshot?.status==='ready'||snapshot?.status==='stale';
  const entries=read && (id==='codex'?snapshot.windows:snapshot.wallets);
  if (!entries?.length) {
    const explanations={unsupported:'当前模型不支持此额度查询。','signed-out':'登录引擎账号后可读取额度。'};
    card.append(node('p','ed-note',snapshot?.reason || snapshot?.error || explanations[snapshot?.status] ||
      (online?'尚未取得读数，可刷新额度。':'连接引擎后可读取额度。')));
    return card;
  }
  for (const item of entries) {
    const row=node('div','ed-reading');
    if (id==='codex') {
      const remaining=Number.isFinite(item.usedPercent)?100-item.usedPercent:null;
      row.append(node('span','',item.name+(item.windowDurationMins?' · '+item.windowDurationMins+' 分钟':'')),
        node('strong','',remaining===null?'未报告':number(remaining)+'% 剩余'));
      if (remaining!==null) {
        const meter=node('progress');meter.max=100;meter.value=remaining;
        meter.setAttribute('aria-label',item.name+'剩余额度');row.append(meter);
      }
      row.append(node('small','',item.resetsAt?'重置于 '+time(item.resetsAt*1000):'重置时间未报告'));
    } else {
      row.append(node('span','',item.kind==='bonus'?'赠送余额':'充值余额'),
        node('strong','',(item.balanceDisplay??'未知')+' '+item.currency));
    }
    card.append(row);
  }
  const historical=!online || snapshot.status==='stale';
  card.append(node('small','ed-note',(historical?'历史读数 · ':'读取于 ')+time(snapshot.lastSuccessAt)));
  if (snapshot.error || snapshot.reason) card.append(node('small','ed-note',snapshot.error||snapshot.reason));
  return card;
}

function dshTools({node,button,edit,api,reload,refresh,notice}, data, selected) {
  const dsh=data.dsh, health=dsh.health;
  const tools=node('details','ed-tools');
  tools.open=toolsOpen;
  tools.ontoggle=()=>{if(tools.isConnected) toolsOpen=tools.open;};
  tools.append(node('summary','','DSH 接入与自检'));
  const configure=()=>edit('DSH 本机连接',[
    {name:'executable',label:'DSH 程序位置',value:dsh.executable||data.detectedDsh},
    {name:'url',label:'DSH 桥接地址',value:dsh.url},
    {name:'model',label:'默认模型',type:'select',options:[['','未选择'],...dsh.models.map(m=>[m.id,m.name])],value:dsh.model??''},
  ],async values=>{
    await api('engines/save',{...values,model:values.model||null});
    await api('engines/connect',{engine:'dsh'});await reload();await refresh();
  });
  const setup=node('div','ed-controls');
  setup.append(button('配置 DSH',configure,'secondary'),
    button('导入 DSH 桥接插件',async()=>{const result=await api('engines/import',{});notice(result.imported?'已导入，请重新打开 DSH 并检测连接。':'导入未完成。');},'quiet'),
    button('打开 DSH',()=>api('engines/open',{}),'quiet'));
  const download=node('a','quiet','官方下载');download.href='https://www.deepseek.com/harness/';download.target='_blank';download.rel='noreferrer';setup.append(download);
  tools.append(node('p','ed-note','首次接入时先保存程序位置，退出 DSH 后导入桥接插件，再打开 DSH 检测连接。'),setup);
  const metrics=node('dl','ed-capabilities');
  for(const [label,value] of [
    ['模型目录',dsh.models.length+' 个'],['图片理解',selected?(selected.inputModalities?.includes('image')?'支持':'模型未声明支持'):'待选模型'],
    ['原生联网',dsh.connected?(health?.nativeWeb?'宿主已提供':'宿主未提供'):'待连接'],['按需记忆',health?.memoryBroker?'已连接':'待核验'],
    ['桥接版本',health?.bridgeVersion??'未报告'],['进行中任务',health?.activeJobs??'未报告'],['最近连接核验',time(dsh.lastSuccessAt)],
  ]) metrics.append(node('dt','',label),node('dd','',String(value)));
  tools.append(metrics);
  for(const message of [dsh.error,dsh.providerErrors?.length?'未读取的提供方：'+dsh.providerErrors.join('、'):'',
    health?.lastFailure?'最近未完成：'+time(health.lastFailure.at)+' · '+(health.lastFailure.code||'未报告错误码'):'',
    health?.lastFormatWarning?'附加记忆未写入，回复正文已保留 · '+time(health.lastFormatWarning.at):''])
    if(message) tools.append(node('p','ed-note',message));
  const result=node('p','ed-note');result.setAttribute('role','status');
  const diagnostic=data.diagnostic;
  if(diagnostic) result.textContent=diagnostic.status==='running'?'自检运行中':diagnostic.status+' · '+elapsed(diagnostic.durationMs)+(diagnostic.error?' · '+diagnostic.error:'');
  const start=button('文字自检',async()=>{
    start.disabled=true;cancel.disabled=false;result.textContent='正在等待 DSH…';
    try {const r=await api('engines/test',{engine:'dsh'});result.textContent=r.reply+' · '+elapsed(r.durationMs);}
    catch(error){result.textContent='自检未完成：'+error.message;}
    finally {start.disabled=!dsh.connected;cancel.disabled=true;}
  },'secondary');
  const cancel=button('取消自检',async()=>{await api('engines/test-cancel',{});await refresh();},'quiet');
  start.disabled=!dsh.connected||diagnostic?.status==='running';cancel.disabled=diagnostic?.status!=='running';
  const test=node('div','ed-controls');test.append(start,cancel,node('small','ed-note','消耗所选模型额度'));
  tools.append(test,result);return tools;
}

function usageView(node, data) {
  const view=node('section','ed-pane');
  const bar=node('div','ed-bar'),filter=node('select');
  filter.setAttribute('aria-label','调用来源');
  for (const [id,label] of Object.entries({all:'全部来源',wechat:'微信',local:'本机自检',...(data.groups.some(g=>g.platform==='qq')?{qq:'QQ 历史记录'}:{})})) {
    const option=node('option','',label);option.value=id;filter.append(option);
  }
  filter.value=platform;
  if (!filter.value) filter.value=platform='all';
  bar.append(node('h2','','调用记录'),filter);
  const content=node('div');
  view.append(bar,node('p','ed-note','每个平台取最近 '+number(data.limitPerPlatform)+' 条，本次汇总 '+number(data.sampled)+' 条。'),content);
  function paint() {
    platform=filter.value;
    const match=row=>platform==='all'||row.platform===platform;
    const groups=data.groups.filter(match),rows=data.recent.filter(match);
    content.replaceChildren();
    if (!groups.length) {content.append(node('p','ed-note','此范围暂无调用记录。'));return;}
    for (const g of groups) {
      const line=node('article','ed-group');
      line.append(node('strong','',platforms[g.platform]+' · '+(names[g.engine]??g.engine)+'　'+number(g.calls)+' 次'),
        node('p','ed-note','已记录用量 '+g.knownUsage+' / '+g.calls+'　·　失败 '+g.failed+'　取消 '+g.cancelled),
        node('p','ed-note',g.knownUsage?'输入 '+number(g.inputTokens)+'　缓存 '+number(g.cachedInputTokens)+'　输出 '+number(g.outputTokens):'Token 用量未记录'),
        node('p','ed-note','耗时中位数 '+elapsed(g.p50Ms)+'　P95 '+elapsed(g.p95Ms)+'　·　'+g.latencySamples+' 条耗时'));
      content.append(line);
    }
    if (!rows.length) {content.append(node('p','ed-note','最近的明细中没有此来源的记录。'));return;}
    const wrap=node('div','engine-table-wrap');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','最近调用明细');
    const table=node('table','engine-table'),head=node('thead'),tr=node('tr'),body=node('tbody');
    for (const label of ['时间 / 来源','引擎 / 模型','输入 / 输出','结果 / 耗时']) tr.append(node('th','',label));
    head.append(tr);
    const statuses={completed:'已完成',success:'成功',failed:'失败',error:'异常',cancelled:'已取消',unknown:'未知'};
    for (const row of rows) {
      const line=node('tr'),status=node('td','',(statuses[row.status]??row.status)+' / '+elapsed(row.totalMs));
      if (row.errorCode) status.append(node('small','engine-stage',row.errorCode));
      for (const [key,label] of [['generationMs','模型'],['deliveryMs','投递']])
        if (Number.isFinite(row.timing?.[key])) status.append(node('small','engine-stage',label+' '+elapsed(row.timing[key])));
      for (const value of [row.created+' / '+platforms[row.platform],(names[row.engine]??row.engine)+' / '+(row.model??'未记录'),number(row.inputTokens)+' / '+number(row.outputTokens)]) line.append(node('td','',value));
      line.append(status);body.append(line);
    }
    table.append(head,body);wrap.append(table);content.append(wrap);
  }
  filter.onchange=paint;paint();return view;
}

export async function renderEngineDashboard(ctx) {
  const {container,api,node,button,edit,getSettings,reload,refresh}=ctx;
  const e=await api('engines'),current=getSettings().config.defaults?.engine??'codex';
  const heading=node('div','ed-bar ed-title');
  heading.append(container.querySelector('h1'),container.querySelector('.actions'));
  container.append(heading);
  const engines=node('div','ed-engines');
  const actions=operation=>async value=>{await operation(value);await reload();await refresh();};
  const changeDefault=()=>edit('微信默认引擎',[{name:'engine',label:'用于后续新消息',type:'select',options:[['codex','Codex'],['dsh','DSH']],value:current}],
    actions(v=>api('defaults',{engine:v.engine,model:null})),'单独为聊天指定的引擎继续生效。','保存默认引擎');
  for (const id of ['codex','dsh']) {
    const info=e[id],row=node('article','ed-engine'),mark=node('span','ed-mark',id==='codex'?'☾':'◐');
    mark.setAttribute('aria-hidden','true');
    const copy=node('div','ed-copy'),name=node('div','ed-name'),state=node('span','ed-status',info.connected?'已连接':'未连接');
    state.dataset.online=String(!!info.connected);
    name.append(node('h2','',names[id]),state);
    if (current===id) name.append(node('span','ed-default','微信默认'));
    const selected=id==='dsh'?info.models.find(m=>m.id===info.model):null;
    copy.append(name,node('p','ed-note',id==='dsh'?(selected?.name??(info.model?'模型待核验':'未选默认模型')):'跟随聊天模型设置'));
    const controls=node('div','ed-controls');
    controls.append(button(id==='codex'?(info.connected?'重新检测':'连接 Codex'):'检测 DSH',actions(()=>api('engines/connect',{engine:id})),id===current?'ed-primary':'secondary'));
    row.append(mark,copy,controls);engines.append(row);
    if(id==='dsh')engines.append(dshTools(ctx,e,selected));
  }
  heading.insertBefore(button('切换默认引擎',changeDefault,'quiet'),heading.lastElementChild);
  container.append(engines);
  const nav=node('div','ed-tabs'),quota=node('section','ed-pane'),usage=usageView(node,e.dashboard);
  nav.setAttribute('role','group');nav.setAttribute('aria-label','引擎数据视图');
  const views={quota,usage};
  function select(key) {
    section=key;
    for(const [id,view] of Object.entries(views)) {
      view.hidden=id!==key;nav.querySelector('[data-view="'+id+'"]').setAttribute('aria-pressed',String(id===key));
    }
  }
  for(const [key,label] of [['quota','额度与预警'],['usage','调用记录']]) {
    const b=button(label,()=>select(key),'quiet');b.dataset.view=key;nav.append(b);
  }
  const bar=node('div','ed-bar');bar.append(node('h2','','账号额度'),button('刷新额度',async()=>{await api('engines/quota',{});await refresh();},'quiet'),button('设置提醒',()=>thresholdSheet(ctx,e.quota.settings),'quiet'));
  const readings=node('div','ed-readings');
  for (const id of ['codex','dsh']) readings.append(quotaCard(node,id,e.quota.snapshots.find(s=>s.engine===id),e[id].connected));
  quota.append(bar,readings);
  const alerts=node('section','ed-alerts');alerts.append(node('h3','','最近额度提醒'));
  if (!e.quota.alerts.length) alerts.append(node('p','ed-note','暂无额度提醒。'));
  for(const a of e.quota.alerts.slice(0,5)) alerts.append(node('p','ed-note',time(a.at)+'　'+a.message));
  quota.append(alerts);container.append(nav,quota,usage);select(section);
}
