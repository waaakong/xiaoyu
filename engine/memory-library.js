import {memoryTypes,personaLabel,showMemoryDetail} from './memory-overview.js';

const pageSize=20;
function excerpt(record,query){
  const text=(record.body||'').replace(/\s+/gu,' ').trim();
  if(!text||text===record.title)return '';
  const match=query?text.toLowerCase().indexOf(query.toLowerCase()):-1;
  return match>24?'…'+text.slice(match-12,match+180):text.slice(0,200);
}
export function installMemoryLibrary({target,node,button,api,viewText,getCatalog,setRange,openMap}){
  let scope='',personaId='',offset=0,revision='',request=null,debounce,account;
  let people=new Map(),chats=new Map();
  const chatName=id=>id?(chats.get(id)||id):'平台通用';
  const personName=id=>id==='*'?'全部人格':people.get(id)||id||'人格未标注';
  const head=node('header','ml-head'),search=node('input','ml-search'),filters=node('div','ml-filters');
  search.type='search';search.maxLength=200;search.placeholder='搜索标题、正文、成员或记录编号';search.setAttribute('aria-label','搜索记忆库');
  function select(title){
    const field=node('label','ml-field'),s=node('select');s.setAttribute('aria-label',title);
    field.append(node('span','',title),s);filters.append(field);return s;
  }
  function options(select,items,value){
    const rows=items.map(([id,title])=>{const o=node('option','',title);o.value=id;return o;});
    select.replaceChildren(...rows);select.value=value;
  }
  const chat=select('聊天范围'),person=select('人格'),kind=select('记忆类型');
  options(kind,[['','全部类型'],...Object.entries(memoryTypes)],'');
  head.append(node('h1','','记忆库'),button('在星图中查看',()=>openMap({scope,personaId,type:kind.value,query:search.value.trim()}),'quiet ml-map'));
  const status=node('span'),top=node('div','ml-count'),list=node('div','ml-list'),pager=node('div','ml-pager');
  status.setAttribute('role','status');top.append(status,button('刷新',()=>refresh(),'quiet'));
  const prev=button('上一页',()=>turn(-1),'quiet'),next=button('下一页',()=>turn(1),'quiet'),page=node('span');
  pager.append(prev,page,next);target.append(head,search,filters,top,list,pager);
  function showResults(data){
    const rows=[];
    for(const r of data.records){
      const row=button('',()=>showMemoryDetail(r,{node,button,api,viewText,chatName,personName},true),'ml-entry');
      row.dataset.id=r.id;
      const main=node('span','ml-main'),aside=node('span','ml-meta');
      const title=node('strong','',r.title||'未命名记忆'),preview=excerpt(r,search.value.trim());
      title.title=title.textContent;main.append(title);
      if(preview)main.append(node('span','ml-excerpt',preview));
      const origin=node('span','',chatName(r.scope)+' · '+personName(r.personaId));
      origin.title=origin.textContent;
      aside.append(origin,node('small','',r.type==='fixed'?'随人设使用':r.permission?.recallAllowed?'允许召回':'暂不召回'));
      row.append(node('span','ml-type',memoryTypes[r.type]||r.type),main,aside);
      rows.push(row);
    }
    const active=document.activeElement?.closest('.ml-entry')?.dataset.id;
    list.replaceChildren(...rows);
    if(active)rows.find(row=>row.dataset.id===active)?.focus({preventScroll:true});
    status.textContent='共 '+data.total+' 条记忆';
    if(!rows.length)list.append(node('p','ml-empty',search.value||kind.value||scope||personaId?'当前筛选没有匹配的记忆。':'记忆库中还没有记录。'));
    page.textContent=(Math.floor(offset/pageSize)+1)+' / '+Math.max(1,Math.ceil(data.total/pageSize));
    prev.disabled=offset===0;next.disabled=data.nextCursor==null;pager.hidden=data.total<=pageSize;
  }
  async function refresh(conditional=false){
    clearTimeout(debounce);debounce=null;
    request?.abort();
    const controller=new AbortController();request=controller;
    if(!conditional){status.textContent='正在读取记忆…';list.replaceChildren();pager.hidden=true;}
    const params=new URLSearchParams({scope,personaId,query:search.value.trim(),types:kind.value,cursor:String(offset),limit:String(pageSize)});
    if(conditional&&revision)params.set('revision',revision);
    try{
      const result=await api('memory/catalog?'+params,undefined,{signal:controller.signal});
      if(request!==controller||result.unchanged)return;
      if(offset>0&&offset>=result.total){
        offset=Math.floor(Math.max(0,result.total-1)/pageSize)*pageSize;return refresh();
      }
      revision=result.revision;showResults(result);
    }catch(e){
      if(controller.signal.aborted||request!==controller)return;
      status.textContent='目录读取失败 · '+e.message;
      revision='';pager.hidden=true;list.replaceChildren();
    }finally{if(request===controller)request=null;}
  }
  function changed(){
    scope=chat.value;personaId=person.value;setRange(scope,personaId);
    offset=0;return refresh();
  }
  chat.onchange=person.onchange=kind.onchange=changed;
  search.oninput=()=>{
    offset=0;request?.abort();clearTimeout(debounce);pager.hidden=true;list.replaceChildren();status.textContent='正在查找…';
    debounce=setTimeout(refresh,180);
  };
  async function turn(direction){
    offset=Math.max(0,offset+direction*pageSize);await refresh();
    if(!target.hidden)target.scrollIntoView({block:'start'});
  }
  const timer=setInterval(()=>{
    if(!target.hidden&&!document.hidden&&!request&&!debounce&&!document.querySelector('dialog[open]'))void refresh(true);
  },3000);
  window.addEventListener('pagehide',()=>{clearInterval(timer);clearTimeout(debounce);request?.abort();},{once:true});
  return function enter(nextScope,nextPersona){
    const c=getCatalog(),nextAccount=c.contacts.account||'';
    if(account!==nextAccount){account=nextAccount;kind.value='';search.value='';offset=0;}
    if(scope!==nextScope||personaId!==nextPersona)offset=0;
    scope=nextScope;personaId=nextPersona;
    people=new Map(c.personas.map(p=>[p.id,personaLabel(p)]));chats=new Map(c.contacts.items.map(c=>[c.scope,c.name]));
    options(chat,[['','全部聊天'],...c.contacts.items.map(c=>[c.scope,c.name+' · '+c.peer])],scope);
    options(person,[['','全部人格'],...people],personaId);
    return refresh();
  };
}
