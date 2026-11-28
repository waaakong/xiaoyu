import {personaLabel,showMemoryDetail} from './memory-overview.js';

export function installPeopleDossier({target,getCatalog,node,button,api,viewText,noteEditor,openMap,reload,setRange}){
  let selected='',query='',mobileDetail=false,account,scope='',personaId='',groups=new Map(),contacts,personas;
  const chatName=id=>contacts.get(id)?.name||id;
  const personName=id=>personas.get(id)||id||'人格未标注';
  const head=node('header','pd-head'),title=node('h1','','人物记忆');
  head.append(title,button('当前范围的星图',()=>openMap({scope,personaId}),'quiet'));
  const tools=node('div','pd-tools'),search=node('input','pd-search');
  search.type='search';search.placeholder='搜索昵称、微信号或群名';search.setAttribute('aria-label','搜索人物和群聊');
  function filter(name){
    const field=node('label'),select=node('select');select.setAttribute('aria-label',name);field.append(node('span','',name),select);tools.append(field);return select;
  }
  tools.append(search);const chat=filter('聊天范围'),person=filter('观察人格');
  tools.append(button('刷新',reload,'quiet'));
  const layout=node('div','pd-layout'),index=node('nav','pd-index'),detail=node('section','pd-detail');
  index.setAttribute('aria-label','人物与群聊记录');layout.append(index,detail);target.append(head,tools,layout);

  function showRecord(record){
    showMemoryDetail(record,{node,button,api,viewText,chatName,personName});
    if(!record.note)return;
    const note=record.note,bar=node('div','pd-actions'),dialog=document.getElementById('editor');
    async function change(route,body){
      await api(route,body);dialog.close();await reload();
    }
    bar.append(button('编辑观察',()=>noteEditor(note,'observation'),'quiet'),
      button('版本',async()=>{const rows=await api('cognition/note/versions?id='+encodeURIComponent(note.id));
        viewText('观察版本',rows.map(r=>r.created+'\n'+JSON.parse(r.data).text).join('\n\n')||'尚无历史版本。');},'quiet'),
      button('归档',()=>change('cognition/note/archive',{id:note.id}),'quiet'),
      button('遗忘',()=>{if(confirm('遗忘这条观察及其正文版本？'))return change('cognition/note/delete',{id:note.id});},'quiet danger'));
    dialog.querySelector('.mo-detail').append(bar);
  }

  function drawDetail(){
    detail.replaceChildren();layout.classList.toggle('pd-open',mobileDetail);
    const group=groups.get(selected);if(!group){detail.append(node('p','pd-empty','选取人物或群聊，查看相关记录。'));return;}
    const back=button('‹ 返回名录',()=>{mobileDetail=false;drawDetail();index.querySelector('[aria-pressed=true]')?.focus();},'quiet pd-back');
    const top=node('header','pd-head'),identity=node('div');
    identity.append(node('h2','',group.name),node('small','',group.id));top.append(identity);
    const privateScope=group.records.find(r=>contacts.get(r.scope)?.kind==='private')?.scope;
    const defaultScope=scope||group.groupScope||privateScope||'';
    top.append(button('记录观察',()=>noteEditor(null,'observation','',defaultScope),'quiet'));
    detail.append(back,top);
    for(const [observations,label] of [[false,group.groupScope?'群聊事实':'人物事实'],[true,'观察笔记']]){
      const records=group.records.filter(r=>!!r.note===observations);
      if(!records.length)continue;
      detail.append(node('h3','pd-section',label+' · '+records.length));
      for(const r of records){
        const row=button('',()=>showRecord(r),'pd-row'),groupChat=r.scope.split(':')[2]==='group';
        row.append(node('small','',(groupChat?'群聊':'私聊')+' · '+chatName(r.scope)+' · '+personName(r.personaId)),
          node('strong','',r.title||'未命名记录'),node('span','',r.body||'暂无正文'));
        detail.append(row);
      }
    }
    if(mobileDetail&&matchMedia('(max-width:850px)').matches)back.focus({preventScroll:true});
  }
  function draw(){
    const needle=query.trim().toLowerCase(),visible=[...groups.values()].filter(g=>(g.name+' '+g.id).toLowerCase().includes(needle));
    if(!visible.some(g=>g.key===selected))selected=visible[0]?.key||'';
    index.replaceChildren();
    for(const [groupRows,label] of [[false,'人物'],[true,'群聊记录']]){
      const rows=visible.filter(g=>!!g.groupScope===groupRows);
      if(!rows.length)continue;
      index.append(node('h2','pd-section',label+' · '+rows.length));
      for(const g of rows){
        const row=button('',()=>{
          selected=g.key;mobileDetail=true;
          for(const entry of index.querySelectorAll('button'))entry.setAttribute('aria-pressed',String(entry===row));
          drawDetail();
        },'pd-person');row.setAttribute('aria-pressed',String(g.key===selected));
        row.append(node('strong','',g.name),node('span','pd-tally',String(g.records.length)),node('small','',g.id));index.append(row);
      }
    }
    if(!visible.length){mobileDetail=false;index.append(node('p','pd-empty',needle?'没有找到匹配的人物或群聊。':'当前范围暂无人物或群聊记录。'));}
    if(!visible.length&&!needle)index.append(button('记录观察',()=>noteEditor(null,'observation','',scope),'quiet'));
    drawDetail();
  }
  search.oninput=()=>{query=search.value;mobileDetail=false;draw();};
  chat.onchange=person.onchange=async()=>{
    const previous=[scope,personaId];setRange(chat.value,person.value);target.inert=true;mobileDetail=false;
    try{if(!await reload()&&!target.hidden){setRange(...previous);chat.value=previous[0];person.value=previous[1];}}
    finally{target.inert=false;}
  };
  function options(control,items,value){
    control.replaceChildren(...items.map(([v,name])=>{const o=node('option','',name);o.value=v;return o;}));control.value=value;
  }
  return function render(records,chatScope,personId){
    const catalog=getCatalog();
    if(account!==catalog.contacts.account){query='';search.value='';selected='';mobileDetail=false;}
    account=catalog.contacts.account;scope=chatScope;personaId=personId;
    contacts=new Map(catalog.contacts.items.map(c=>[c.scope,c]));personas=new Map(catalog.personas.map(p=>[p.id,personaLabel(p)]));
    options(chat,[['','全部聊天'],...catalog.contacts.items.map(c=>[c.scope,c.name+' · '+c.peer])],scope);
    options(person,[['','全部人格'],...personas],personaId);
    groups=new Map();
    for(const r of records){
      const [platform,acct,kind,peer]=r.scope.split(':');
      const owner=kind==='private'?peer:r.owner,groupScope=owner?'':r.scope;
      const id=owner||peer,key=JSON.stringify([platform,acct,owner?'person':'group',id]);
      if(!groups.has(key)){
        const contact=contacts.get(groupScope||[platform,acct,'private',id].join(':'));
        groups.set(key,{key,id,name:contact?.name||id,groupScope,records:[]});
      }
      groups.get(key).records.push(r);
    }
    draw();
  };
}
