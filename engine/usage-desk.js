const kinds = {
  chat:'聊天回复', summary:'历史摘要', learning:'人格学习', diary:'角色日记', 'video-browse':'视频浏览', 'video-observation':'视频观察',
  proactive:'主动陪伴', 'proactive-preview':'主动陪伴预览', notebook:'角色手记', 'mood-review':'情绪复核',
  'moments-draft':'朋友圈草稿', 'memory-history':'历史记忆整理', 'self-reflection':'角色反思',
  'continuity-test':'跨聊试答', 'engine-diagnostic':'引擎自检', 'meme-learn':'表情学习', 'meme-background':'后台表情学习',
  'scheduled-parse':'定时任务解析', 'qzone-draft':'空间草稿'
};
const statuses = {
  delivered:'已送达', unknown:'投递结果待确认', failed:'失败', cancelled:'已取消',
  completed:'已完成', silent:'本轮未发送', pending:'待处理', generated:'已生成', interrupted:'已中断'
};
const phases = {queueMs:'队列等待',batchWaitMs:'消息合并等待',speechMs:'语音识别',preparationMs:'回复准备',
  threadMs:'会话准备',firstOutputMs:'距首次输出',generationMs:'生成回复',modelMs:'模型处理',deliveryMs:'投递'};
const format = new Intl.NumberFormat('zh-CN');
const clock = new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const kindOf = value => Object.hasOwn(kinds,value) ? kinds[value] : value || '用途未记录';
const statusOf = value => Object.hasOwn(statuses,value) ? statuses[value] : value || '状态未记录';
const engineOf = value => value === 'codex' ? 'Codex' : value === 'dsh' ? 'DSH' : value || '引擎未记录';
const failed = row => row.status === 'failed';
const duration = value => value == null ? '未记录' : value < 1000 ? value + ' ms' : (value / 1000).toFixed(2) + ' 秒';

function localTime(created) {
  if (!created) return '时间未记录';
  const time = new Date(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(created) ? created.replace(' ','T')+'Z' : created);
  return Number.isFinite(time.getTime()) ? clock.format(time) : created;
}
function modelName(model) {
  if (model?.startsWith('[')) {
    try { const pair=JSON.parse(model); if (Array.isArray(pair) && pair.every(v=>typeof v==='string')) return pair.join(' / '); } catch {}
  }
  return model;
}
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}
function badge(row) {
  const node = el('span','usage-badge',statusOf(row.status));
  node.dataset.tone = failed(row) ? 'error' : row.status === 'unknown' ? 'warn' : 'neutral';
  return node;
}

export function installUsageDesk({target,getCatalog,reload}) {
  let records = [], names = new Map(), page = 0;
  const size = 20, find = id => target.querySelector('#'+id);
  function chat(scope) {
    if (names.has(scope)) return names.get(scope);
    const match = /^wechat:[^:]+:(private|group):(.+)$/.exec(scope);
    if (match) return (match[1] === 'group' ? '群聊 · ' : '好友 · ') + match[2];
    return scope?.startsWith('preview:') ? '工作台预览' : scope?.startsWith('local:') ? '本机任务' : scope || '聊天未记录';
  }
  function detail(record) {
    const body = find('usageDetailBody'), title = find('usageDetailTitle');
    title.textContent = kindOf(record.kind);
    body.replaceChildren(badge(record));
    function section(name, fields) {
      const present = fields.filter(([,v])=>v != null && v !== '');
      if (!present.length) return;
      const dl = el('dl','usage-dl');
      for (const [key,value] of present) dl.append(el('dt','',key),el('dd','',value));
      body.append(el('h3','',name),dl);
    }
    section('运行信息', [['时间',record.created && localTime(record.created)],['聊天',record.scope && chat(record.scope)],
      ['引擎',record.engine && engineOf(record.engine)],['模型',modelName(record.model)],['运行编号',record.runId],['错误码',record.errorCode]]);
    const tokens = [['输入',record.input],['其中缓存输入',record.cached],['输出',record.output]].filter(([,v])=>v!=null);
    section('Token 用量',tokens.map(([key,v])=>[key,format.format(v)]));
    if (!tokens.length) body.append(el('p','usage-muted','本次调用未上报用量。'));
    const timing = Object.entries(record.phases).map(([key,v])=>[phases[key],duration(v)]);
    if (record.totalMs != null) timing.unshift(['总耗时',duration(record.totalMs)]);
    section('时间记录',timing);
    find('usageDetail').showModal();
  }

  function options(id, first, key, display) {
    const select = find(id), previous = select.value;
    const values = new Set(records.map(r=>r[key] ?? ''));
    const items = [...values].map(value=>new Option(display(value),JSON.stringify(value)));
    items.sort((a,b)=>a.text.localeCompare(b.text,'zh-CN'));
    select.replaceChildren(new Option(first,''),...items);
    if (items.some(item=>item.value===previous)) select.value = previous;
  }
  function draw() {
    const filters = [['usageChat','scope'],['usageKind','kind'],['usageStatus','status']]
      .map(([id,key])=>[key,find(id).value]).filter(([,v])=>v).map(([key,v])=>[key,JSON.parse(v)]);
    const rows = records.filter(row=>filters.every(([key,v])=>(row[key] ?? '')===v));
    const times = rows.map(r=>r.totalMs).filter(n=>n!=null).sort((a,b)=>a-b);
    const n = times.length, median = n ? (times[Math.floor((n-1)/2)]+times[Math.floor(n/2)])/2 : null;
    const complete = rows.filter(r=>r.input!=null && r.output!=null);
    const partial = rows.filter(r=>(r.input!=null || r.output!=null || r.cached!=null) && !(r.input!=null && r.output!=null)).length;
    const tokens = complete.reduce((sum,r)=>sum+r.input+r.output,0);
    const metrics = find('usageMetrics');
    metrics.replaceChildren();
    function metric(label, value, note) {
      const card = el('div','usage-metric');
      card.append(el('dt','',label),el('dd','',value),el('small','',note));
      metrics.append(card);
    }
    metric('调用记录',format.format(rows.length),'本次读取 '+records.length+' 条');
    metric('运行失败',format.format(rows.filter(failed).length),'另有 '+rows.filter(r=>r.status==='unknown').length+' 条投递待确认');
    metric('耗时中位数',duration(median),n ? 'P95 '+duration(times[Math.ceil(n*.95)-1])+' · '+n+' 条计时' : '暂无有效耗时记录');
    metric('输入＋输出 Token',complete.length ? format.format(tokens) : !rows.length ? '—' : partial ? '上报不完整' : '未上报',
      complete.length+' / '+rows.length+' 条完整上报'+(partial ? ' · '+partial+' 条部分上报' : ''));
    const pages = Math.ceil(rows.length/size);
    page = Math.min(page,Math.max(0,pages-1));
    const list = find('usageRows');
    list.replaceChildren();
    for (const r of rows.slice(page*size,(page+1)*size)) {
      const item = el('button','usage-row'), summary = el('span','usage-row-name'), stats = el('span','usage-row-stats');
      item.type = 'button';
      item.setAttribute('aria-haspopup','dialog');
      summary.append(el('strong','',chat(r.scope)),el('small','',kindOf(r.kind)+' · '+localTime(r.created)));
      stats.append(el('span','',engineOf(r.engine)),el('small','',r.totalMs==null ? '耗时未记录' : duration(r.totalMs)));
      item.append(summary,stats,badge(r),el('span','usage-chevron','›'));
      item.onclick = ()=>detail(r);
      list.append(item);
    }
    find('usageEmpty').hidden = !!rows.length;
    find('usageEmpty').textContent = records.length ? '没有符合当前筛选的记录。' : '当前微信空间暂无调用记录。';
    find('usageReset').hidden = !filters.length;
    find('usagePages').hidden = pages<2;
    find('usagePage').textContent = pages ? (page+1)+' / '+pages : '';
    find('usagePrev').disabled = !page;
    find('usageNext').disabled = page+1>=pages;
  }
  function mount() {
    target.innerHTML = `<div class="heading compact"><h1>运行与用量</h1><p>查看请求、投递结果和模型用量，定位等待或失败的环节。</p></div>
    <div class="usage-summary"><div class="usage-head"><div><h2>运行记录台</h2><p>当前微信空间 · 最近 1000 条记录内统计</p></div><button type="button" id="usageRefresh">刷新记录</button></div><dl id="usageMetrics"></dl></div>
    <div class="usage-sheet"><div class="usage-head"><h2>最近调用</h2><button type="button" id="usageReset" hidden>清除筛选</button></div>
    <div class="usage-filters"><label>聊天<select id="usageChat"></select></label><label>用途<select id="usageKind"></select></label><label>状态<select id="usageStatus"></select></label></div>
    <div id="usageRows"></div><p id="usageEmpty" class="usage-muted" role="status"></p>
    <div id="usagePages" hidden><button type="button" id="usagePrev">上一页</button><span id="usagePage"></span><button type="button" id="usageNext">下一页</button></div></div>
    <dialog id="usageDetail" aria-labelledby="usageDetailTitle"><div class="usage-head"><h2 id="usageDetailTitle"></h2><form method="dialog"><button autofocus>关闭</button></form></div><div id="usageDetailBody"></div></dialog>`;
    const selects = target.querySelectorAll('.usage-filters select');
    for (const field of selects) field.onchange=()=>{page=0;draw();};
    find('usageReset').onclick=()=>{for(const field of selects) field.value='';page=0;draw();};
    find('usagePrev').onclick=()=>{page--;draw();};
    find('usageNext').onclick=()=>{page++;draw();};
    const refresh=find('usageRefresh');
    refresh.onclick=async()=>{refresh.disabled=true;try{await reload();}finally{refresh.disabled=false;}};
  }
  return rows=>{
    if (!find('usageMetrics')) mount();
    records=rows;
    names=new Map(getCatalog().contacts.items.filter(c=>c.name).map(c=>[c.scope,c.name]));
    options('usageChat','全部聊天','scope',chat);
    options('usageKind','全部用途','kind',kindOf);
    options('usageStatus','全部状态','status',statusOf);
    draw();
  };
}
