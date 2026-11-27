export const memoryTypes={fixed:'固定设定',fact:'事实与偏好',event:'共同经历',note:'角色日记',topic:'知识',plan:'约定',relationship:'关系表达'};

export function personaLabel(persona){
  const edition={default:'原版',campus:'校园版'}[persona.id];
  return edition?edition+' · '+persona.name:persona.name;
}

export function showMemoryDetail(record,{node,button,api,viewText,chatName,personName},library=false){
  viewText(record.title||'记忆详情','');
  const body=node('div','mo-detail'),belongs=chatName(record.scope)+' · '+personName(record.personaId);
  body.append(node('small','',memoryTypes[record.type]||record.type),node('p','mo-body',record.body||'这条记录没有正文。'),node('h3','','归属与使用'),node('p','',belongs));
  const why=record.type==='fixed'?'随基础人设使用':record.permission?.recallAllowed?'允许召回':'暂不召回';
  body.append(node('p','',why+(record.type!=='fixed'&&record.permission?.reason?' · '+record.permission.reason:'')),node('h3','','记录来源'));
  const sources=record.sources||[];
  if(!sources.length)body.append(node('p','',record.type==='fixed'?'基础人设中的固定设定。':'没有关联聊天原文。'));
  for(const id of sources){
    const source=node('div','mo-source');
    const read=button('查看原文 #'+id,async()=>{
      read.disabled=true;
      try{
        const message=await api('source?id='+encodeURIComponent(id));
        source.replaceChildren(node('small','',message?['原文 #'+id,message.speaker,message.created].filter(Boolean).join(' · '):'原文 #'+id),node('p','mo-body',message?.text||'原文已移除或无法读取。'));
      }finally{read.disabled=false;}
    },'quiet');
    source.append(read);body.append(source);
  }
  if(library){
    const details=node('details','ml-origin');
    details.append(node('summary','','档案标识与权限'));
    const p=record.permission||{}, access={local:'本机范围',shared:'共享事实授权',continuity:'续聊空间授权'};
    const fields=[['记录编号',record.id],['状态',record.status],['来源范围',record.scope||'平台通用'],['平台',p.platform],
      ['账号',p.account],['人格标识',record.personaId],['成员',record.owner],['授权方式',access[p.access]||p.access]];
    for(const [key,value] of fields)if(value)details.append(node('p','',key+' · '+value));
    body.append(details);
    if(record.id.startsWith('archive:')){
      const versions=node('div','ml-versions');
      const load=button('查看档案版本',async()=>{
        load.disabled=true;
        try{
          const rows=await api('memory-archive/versions?id='+encodeURIComponent(record.id.slice(8)));
          versions.replaceChildren(node('h3','','档案版本'));
          for(const r of rows)versions.append(node('small','','版本 '+r.revision+' · '+(r.updated||r.created||'')),node('p','mo-body',r.text));
          if(!rows.length)versions.append(node('p','','暂无可查看的版本。'));
        }finally{load.disabled=false;}
      },'quiet');
      versions.append(load);body.append(versions);
    }
  }
  document.getElementById('editorFields').replaceChildren(body);
}

export function renderMemoryOverview({target,data,scope,personaId,catalog,node,button,api,viewText,changeRange,openMap,reload}){
  const contacts=new Map(catalog.contacts.items.map(c=>[c.scope,c]));
  const personas=new Map(catalog.personas.map(p=>[p.id,personaLabel(p)]));
  const chatName=id=>id?(contacts.get(id)?.name||id):'平台通用';
  const personName=id=>id==='*'?'全部人格':(personas.get(id)||id||'人格未标注');
  const navigate=id=>document.querySelector('#primaryNavigation [data-page="'+id+'"]')?.click();
  const head=node('header','mo-head');
  head.append(node('h1','','记忆总览'),button('在星图中查看',()=>openMap({scope,personaId}),'quiet mo-map'));
  target.append(head);
  const tools=node('div','mo-tools');
  function filter(title,values,current,onChange){
    const field=node('label','mo-field'),select=node('select');
    select.setAttribute('aria-label',title);
    for(const [id,label] of values){const o=node('option','',label);o.value=id;select.append(o);}
    select.value=current;
    select.onchange=()=>onChange(select.value);
    field.append(node('span','',title),select);return field;
  }
  tools.append(filter('聊天范围',[['','全部聊天'],...catalog.contacts.items.map(c=>[c.scope,c.name+' · '+c.peer])],scope,id=>changeRange(id,personaId)),
    filter('观察人格',[['','全部人格'],...personas],personaId,id=>changeRange(scope,id)),button('刷新',reload,'quiet'));
  target.append(tools);

  const pending=data.deltas.filter(d=>d.status==='pending').length;
  if(pending){
    const review=node('div','mo-review');
    review.append(node('strong','','有 '+pending+' 条人格成长候选待审核'),button('查看候选',()=>navigate('learning'),'quiet'));target.append(review);
  }

  const section=node('section','mo-register'),bar=node('div','mo-bar'),caption=node('div','mo-caption');
  caption.append(node('h2','','记忆档案'),node('span','',data.catalog?'共 '+data.catalog.total+' 条':'目录未载入'));
  bar.append(caption,button('打开记忆库',()=>navigate('memories'),'quiet'));section.append(bar);
  const items=data.catalog?.records||[];
  for(const record of items.slice(0,6)){
    const row=button('',()=>showMemoryDetail(record,{node,button,api,viewText,chatName,personName}),'mo-entry'),text=node('span','mo-text');
    text.append(node('strong','',record.title||'未命名记忆'),node('small','',chatName(record.scope)+' · '+personName(record.personaId)));
    const arrow=node('span','mo-arrow','›');arrow.setAttribute('aria-hidden','true');
    row.append(node('span','mo-type',memoryTypes[record.type]||record.type),text,arrow);section.append(row);
  }
  if(!items.length)section.append(node('p','mo-empty',data.catalog?'当前范围没有记忆，可以切换聊天或人格。':'暂时无法读取记忆目录，请刷新重试。'));
  target.append(section);
  const info=node('details','mo-info');info.append(node('summary','','整理状态与来源说明'));
  const settings=(data.learningSettings||[]).filter(s=>(!scope||s.scope===scope)&&(!personaId||s.personaId===personaId));
  const automation=key=>settings.filter(s=>s[key]).length;
  info.append(node('p','','此范围内已开启的聊天与人格组合：自动生成成长候选 '+automation('enabled')+' 组，自动日记 '+automation('diary')+' 组。'),
    node('p','','成长候选经审核后才生效。本人事实、群内观察和角色日记按来源分别保存。'));
  target.append(info);
}
