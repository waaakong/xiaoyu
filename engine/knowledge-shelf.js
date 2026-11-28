import {shelfNames,shelfFilter} from './note-shelf.js';

export function installKnowledgeShelf({target,node,button,edit,api,getCatalog,viewText,openMap,notice,kinds,reload,changeRange}){
  let query='';
  return function render(notes,scope,personaId){
    const names=shelfNames(getCatalog());
    const origin=n=>names.chat(n.scope)+' · '+names.person(n.personaId);
    const head=node('header','ks-head'),commands=node('div','ks-actions');
    const map=()=>openMap({scope,personaId,type:'topic',query:query.trim()});
    head.append(node('h1','','知识与关系'),commands);
    commands.append(button('在星图中查看',map,'quiet'),button('导入资料',pickFile,'secondary'),button('新建资料',()=>editor(),'primary'));
    const filters=node('div','ks-filters'),search=node('input');
    search.type='search';search.placeholder='搜索标题或正文';search.setAttribute('aria-label',search.placeholder);search.value=query;
    filters.append(search,shelfFilter(node,'聊天',names.chats,scope,v=>changeRange(v,personaId)),
      shelfFilter(node,'人格',names.people,personaId,v=>changeRange(scope,v)),button('刷新',reload,'quiet'));
    const list=node('div','ks-list'),count=node('p','ks-count');count.setAttribute('role','status');
    target.replaceChildren(head,filters,count,list);
    function draw(){
      const q=query.toLowerCase().trim();
      const rows=notes.filter(n=>!q||(n.title+' '+n.text).toLowerCase().includes(q));
      count.textContent='资料 · '+rows.length+(notes.length===1000?'（最近 1000 条内）':'');
      const frag=document.createDocumentFragment();
      for(const note of rows){
        const row=button('',()=>detail(note),'ks-row');
        const body=node('span','ks-summary');body.append(node('strong','',note.title),node('span','ks-excerpt',note.text.replace(/\s+/g,' ')));
        row.append(body,node('small','ks-origin',origin(note)),node('span','ks-source',note.sources.length?note.sources.length+' 条出处':'无聊天原文'));
        frag.append(row);
      }
      if(!rows.length)frag.append(node('p','ks-empty',q?'没有匹配的资料。试试正文中的词。':'当前范围还没有资料。可以新建一条，或导入 Markdown、TXT 文件。'));
      list.replaceChildren(frag);
    }
    search.oninput=()=>{query=search.value;draw();};draw();

    function editor(note=null,title='',text=''){
      const fields=[
        {name:'title',label:'标题',value:note?.title??title,required:true,max:120},
        {name:'text',label:'正文',type:'textarea',rows:9,value:note?.text??text,required:true,max:12000},
        {name:'scope',label:'归属聊天',type:'select',options:names.chats,value:note?.scope||scope,required:true},
        {name:'personaId',label:'归属人格',type:'select',options:names.people,value:note?.personaId||personaId||'default',required:true},
        {name:'kind',label:'资料类型',type:'select',options:Object.entries(kinds),value:note?.kind||'reference'},
        {name:'state',label:'约定状态',type:'select',options:[['planned','计划中'],['due','已到期'],['awaiting_result','等待结果'],['completed','已完成'],['cancelled','已取消']],value:note?.state||'planned'},
        {name:'scheduledAt',label:'计划日期',type:'date',value:note?.scheduledAt||''},
        {name:'sourceId',label:'来源消息编号（同一聊天）',value:note?.sourceId??''}
      ];
      edit(note?'编辑资料':title?'导入资料':'新建资料',fields,async v=>{
        const sourceIds=note?.scope===v.scope?note.sources.filter(id=>id!==note.sourceId):[];
        await api('cognition/note/save',{...v,id:note?.id,domain:'knowledge',sourceIds});
        await reload();
      },'','保存资料');
      const advanced=node('details','ks-advanced');
      advanced.append(node('summary','','类型与出处'));
      document.getElementById('editorFields').append(advanced);
      const get=name=>document.getElementById('edit-'+name);
      for(const name of ['kind','state','scheduledAt','sourceId'])advanced.append(get(name).closest('label'));
      const toggle=()=>{for(const name of ['state','scheduledAt'])get(name).closest('label').hidden=get('kind').value!=='upcoming';};
      get('kind').onchange=toggle;toggle();advanced.open=note?.kind==='upcoming';
    }
    function pickFile(){
      const input=node('input');input.type='file';input.accept='.md,.txt';
      input.onchange=async()=>{
        try{
          const file=input.files[0];if(!file)return;
          if(file.size>64000)throw Error('资料文件最多 64 KB');
          const text=await file.text();if(text.length>12000)throw Error('正文最多 12000 字，请分篇导入');
          const heading=/^ {0,3}#\s+(.+?)\s*$/m.exec(text)?.[1]?.trim();
          editor(null,(heading||file.name.replace(/\.(md|txt)$/i,'')).slice(0,120),text);
        }catch(e){notice(e.message,true);}
      };input.click();
    }
    function detail(note){
      viewText(note.title,'');
      const box=node('div','ks-detail'),fields=document.getElementById('editorFields');
      box.append(node('small','',origin(note)),node('p','ks-prose',note.text),node('h3','','关联出处'));
      if(!note.sources.length)box.append(node('p','ks-muted','没有关联聊天原文。'));
      function section(label,load){
        const d=node('details'),content=node('div');
        d.append(node('summary','',label),content);box.append(d);
        let fetched=false;
        d.ontoggle=async()=>{
          if(!d.open||fetched)return;fetched=true;content.textContent='读取中…';
          try{await load(content);}catch(e){fetched=false;content.textContent=e.message;}
        };
      }
      for(const id of note.sources)section('聊天原文 #'+id,async host=>{
        const message=await api('source?id='+encodeURIComponent(id));
        host.replaceChildren(node('small','',message?[message.speaker,message.created].filter(Boolean).join(' · '):''),node('p','ks-prose',message?.text||'原文已移除或无法读取。'));
      });
      const related=notes.filter(n=>n.id!==note.id&&n.scope===note.scope&&n.sources.some(id=>note.sources.includes(id)));
      if(related.length){
        box.append(node('h3','','引用相同原文的资料'));
        for(const other of related)box.append(button(other.title,()=>detail(other),'ks-related quiet'));
      }
      section('保存版本',async host=>{
        const versions=await api('cognition/note/versions?id='+encodeURIComponent(note.id));
        host.replaceChildren();
        for(const v of versions){
          const d=node('details'),snapshot=JSON.parse(v.data);
          d.append(node('summary','',v.created),node('strong','',snapshot.title||note.title),node('p','ks-prose',snapshot.text));host.append(d);
        }
        if(!versions.length)host.textContent='暂无历史版本。';
      });
      async function mutate(op){
        if(op==='delete'&&!confirm('遗忘这份资料及其正文版本？'))return;
        await api('cognition/note/'+op,{id:note.id});document.getElementById('editor').close();await reload();
      }
      const actions=node('div','ks-actions');
      actions.append(button('编辑资料',()=>editor(note),'secondary'),button('归档',()=>mutate('archive'),'quiet'),button('遗忘',()=>mutate('delete'),'quiet danger'));
      box.append(actions);fields.replaceChildren(box);
      fields.closest('dialog').scrollTop=0;fields.scrollTop=0;
    }
  };
}
