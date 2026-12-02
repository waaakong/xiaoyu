const titles = {codex:'Codex', dsh:'DSH'};
const modalityNames = {text:'文字', image:'图片', audio:'音频', video:'视频'};

export function installModelDirectory({node,button,api,getModels,getConnections,applyModels,openEngines}) {
  const page=document.getElementById('models'), search=page.querySelector('#modelSearch');
  const list=page.querySelector('#modelList'), toolbar=search.parentElement;
  list.className='md-groups';
  toolbar.className='md-tools';
  search.placeholder='搜索模型名称或 ID';
  search.setAttribute('aria-label',search.placeholder);
  search.type='search';
  const clear=button('清除搜索',()=>{search.value='';render();search.focus();},'quiet');
  toolbar.append(clear,button('引擎与额度',openEngines,'secondary'));
  const empty=node('div','md-no-match');
  empty.setAttribute('role','status');
  list.after(empty);
  const groups=new Map();
  let previousModels,previousStatus,previousQuery;
  for (const [id,title] of Object.entries(titles)) {
    const group=node('section','md-group'),header=node('div','md-group-head');
    const symbol=node('span','md-symbol',id==='codex'?'☾':'◐');
    symbol.setAttribute('aria-hidden','true');
    const heading=node('h2','',title),count=node('span','md-count'),connection=node('span','md-connection');
    const refresh=button('刷新目录',async()=>{
      const entry=groups.get(id);
      if (entry.busy) return;
      entry.busy=true;entry.message='';render(true);
      try {
        const result=await api('engines/models',{engine:id});
        applyModels(id,result.models);
        entry.message=result.models.length?'':'引擎本次未返回模型。';
      } catch(error) {
        entry.message='刷新失败：'+error.message;
      } finally {
        entry.busy=false;render(true);
      }
    },'quiet');
    refresh.setAttribute('aria-label','刷新 '+title+' 模型目录');
    header.append(symbol,heading,count,connection,refresh);
    const feedback=node('p','md-feedback');feedback.setAttribute('role','status');
    const rows=node('ul','md-rows');
    group.append(header,feedback,rows);list.append(group);
    groups.set(id,{group,count,connection,refresh,feedback,rows,busy:false,message:''});
  }

  function makeRow(model,isDefault) {
    const row=node('li','md-row'),copy=node('div','md-model'),heading=node('div','md-model-title');
    heading.append(node('strong','',model.name||model.id));
    if(isDefault) heading.append(node('span','md-default','引擎默认'));
    copy.append(heading,node('code','md-id',model.id));
    if(model.description) copy.append(node('p','md-description',model.description));
    const declared=model.inputModalitiesReported!==false && model.inputModalities?.length;
    const capability=node('span','md-input',declared?model.inputModalities.map(m=>modalityNames[m]??m).join(' · '):'输入能力未报告');
    capability.setAttribute('aria-label','输入能力：'+capability.textContent);
    row.append(copy,capability);return row;
  }

  function render(force=false) {
    const models=getModels(),connections=getConnections(),dsh=connections?.engines?.dsh;
    const online={codex:connections?.codex?.connected,dsh:dsh?.connected};
    const providers=dsh?.providerErrors??[],query=search.value.trim().toLowerCase();
    const status=JSON.stringify([online.codex,online.dsh,dsh?.model,providers]);
    if(!force && previousModels===models && previousStatus===status && previousQuery===search.value) return;
    previousModels=models;previousStatus=status;previousQuery=search.value;
    clear.hidden=!search.value;
    let matches=0;
    for(const [id,g] of groups) {
      if(g.online!==online[id]) g.message='';
      g.online=online[id];
      const all=models.filter(m=>(m.engine??'codex')===id);
      const visible=all.filter(m=>!query || [m.id,m.name].some(value=>String(value??'').toLowerCase().includes(query)));
      matches+=visible.length;
      g.count.textContent=query?visible.length+' / '+all.length:all.length+' 个模型';
      g.connection.textContent=online[id]===undefined?'检测中':online[id]?'已连接':all.length?'离线 · 缓存':'未连接';
      g.connection.dataset.online=String(!!online[id]);
      g.refresh.disabled=g.busy||!online[id];
      g.refresh.textContent=g.busy?'读取中…':'刷新目录';
      g.rows.replaceChildren(...visible.map(m=>makeRow(m,id==='dsh'&&dsh?.model?m.id===dsh.model:m.isDefault)));
      const notes=[];
      if(g.busy) notes.push('正在读取 '+titles[id]+' 目录…');
      else if(g.message) notes.push(g.message);
      else if(!all.length) notes.push(online[id]?'尚无模型，可刷新此引擎目录。':online[id]===false?'在「引擎与额度」连接 '+titles[id]+' 后可读取模型。':'正在检查引擎连接。');
      if(id==='dsh' && providers.length) notes.push('未读取的提供方：'+providers.join('、'));
      g.feedback.hidden=!notes.length;g.feedback.textContent=notes.join(' ');
      g.group.hidden=Boolean(query && models.length && !visible.length);
    }
    empty.hidden=!(query && models.length && !matches);
    empty.textContent=empty.hidden?'':'没有匹配“'+search.value.trim()+'”的模型。可修改关键词或清除搜索。';
  }
  search.addEventListener('input',()=>render());
  return render;
}
