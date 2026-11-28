import {shelfNames,shelfFilter} from './note-shelf.js';

export function installContinuityDesk({target,node,button,getCatalog,api,edit,viewText,reload}){
  let chat='',persona='';
  const lanes=[
    {key:'canWrite',permission:'crossMemoryWrite',name:'来源聊天',setting:'共享写入'},
    {key:'canRead',permission:'crossMemoryRead',name:'目标聊天',setting:'共享读取'}
  ];
  const memberScopes=(rule,key)=>rule?.members.filter(m=>m[key]).map(m=>m.scope)||[];
  const get=id=>document.getElementById(id);
  const openChats=()=>document.querySelector('nav [data-page="chats"]')?.click();

  return function render(rules){
    const catalog=getCatalog(),contacts=catalog.contacts.items,names=shelfNames(catalog);
    const byScope=new Map(contacts.map(c=>[c.scope,c]));
    function eligible(c,lane,person,owner){
      return c?.policy.enabled&&c.policy.personaId===person&&c.policy[lane.permission]&&
        (c.kind!=='private'||!owner||String(c.peer)===owner);
    }
    const h=node('header','cd-head'),title=node('div');
    title.append(node('h1','','跨聊共享'),node('small','','指定哪些聊天可为同一人的回复提供上下文。'));
    h.append(title,button('新建规则',()=>editor(),'primary'));
    const filters=node('div','cd-filters'),list=node('div','cd-list');
    const count=node('small','cd-count');count.setAttribute('role','status');
    filters.append(shelfFilter(node,'聊天',names.chats,chat,v=>{chat=v;draw();}),
      shelfFilter(node,'人格',names.people,persona,v=>{persona=v;draw();}),button('刷新',reload,'quiet'),count);
    target.replaceChildren(h,filters,list);
    function draw(){
      list.replaceChildren();
      const rows=rules.filter(r=>(!persona||r.personaId===persona)&&(!chat||r.members.some(m=>m.scope===chat)));
      count.textContent=rows.length+' 条规则';
      if(!rows.length){
        const empty=node('div','cd-empty');
        empty.append(node('strong','',rules.length?'当前筛选没有共享规则':'尚未连接聊天'),
          node('p','',rules.length?'调整聊天或人格，可以查看其他规则。':'先在来源聊天开启共享写入，再在目标聊天开启共享读取。'));
        if(!rules.length)empty.append(button('前往聊天与授权',openChats,'secondary'));
        list.append(empty);
      }
      for(const r of rows){
        const card=node('article','cd-rule');card.dataset.id=r.id;
        const endpoints=lanes.map(l=>memberScopes(r,l.key));
        const route=button('',()=>editor(r),'cd-route');
        route.setAttribute('aria-label','编辑共享范围：'+r.name);
        const arrow=node('span','cd-arrow','→');arrow.setAttribute('aria-hidden','true');
        for(const [i,scopes] of endpoints.entries()){
          if(i)route.append(arrow);
          const part=node('span','cd-end');part.append(node('small','',lanes[i].name),node('strong','',scopes.map(names.chat).join('、')));route.append(part);
        }
        const info=node('div','cd-info'),status=node('span',r.enabled?'cd-on':'cd-off',r.enabled?'已启用':'已停止');
        info.append(status,node('span','',r.name),node('span','',names.person(r.personaId)),node('span','','本人 '+r.owner));
        const controls=node('div','cd-controls');
        const sources=endpoints[0].filter(s=>eligible(byScope.get(s),lanes[0],r.personaId,r.owner));
        const targets=endpoints[1].filter(s=>eligible(byScope.get(s),lanes[1],r.personaId,r.owner)&&sources.some(o=>o!==s));
        if(r.enabled&&targets.length)controls.append(button('预览上下文',()=>preview(r,targets,false),'secondary'));
        if(r.enabled&&!targets.length)controls.append(node('small','','当前没有可用路径，请检查聊天授权。'));
        const more=node('details','cd-more');more.append(node('summary','','更多'));
        const actions=node('div','cd-more-actions');
        actions.append(button('编辑范围',()=>editor(r),'quiet'));
        if(r.enabled&&targets.length)actions.append(button('模型试答 · 消耗额度',()=>preview(r,targets,true),'quiet'));
        if(r.enabled)actions.append(button('停止共享',async()=>{
          if(!confirm('停止「'+r.name+'」的共享？后续回复将无法使用这条路径。'))return;
          await api('continuity/disable',{id:r.id});await reload();
        },'quiet danger'));
        else controls.append(button('恢复共享',()=>editor(r,true),'secondary'));
        more.append(actions);controls.append(more);card.append(route,info,controls);list.append(card);
      }
    }
    draw();

    function preview(rule,targets,model){
      edit(model?'模型试答':'预览目标上下文',[
        {name:'scope',label:'目标聊天',type:'select',options:targets.map(s=>[s,names.chat(s)]),value:targets[0],required:true},
        {name:'query',label:'本人会问的问题',value:'我刚刚在私聊说了什么？',max:500,required:true}
      ],async values=>{
        const r=await api(model?'continuity/test-reply':'memory/preview',{...values,memberId:rule.owner});
        if(model)viewText('模型试答结果',r.reply+'\n\n续聊输入 '+r.continuityChars+' 字符 · 总记忆 '+r.totalChars+'/'+r.budget+' 字符');
        else viewText('目标聊天的上下文','有效来源路径 '+(r.continuityRoutes??0)+' 条 · 跨聊内容 '+(r.continuityChars??0)+' 字符\n\n'+r.memory);
      },model?'使用当前聊天的模型额度，结果只在本窗口显示。':'按目标聊天和本人身份预览，结果包含所有符合条件的来源。',model?'调用模型试答':'查看上下文');
    }

    function editor(rule=null,resume=false){
      const choices=lanes.map(l=>new Set(memberScopes(rule,l.key)));
      const currentPersona=rule?.personaId||persona||byScope.get(chat)?.policy.personaId||names.people[0]?.[0];
      edit(resume?'恢复共享':rule?'编辑共享范围':'新建共享规则',[
        {name:'name',label:'规则名称',value:rule?.name||'',max:80,required:true},
        {name:'owner',label:'本人微信 ID',value:rule?.owner||'',max:160,required:true},
        {name:'personaId',label:'共享人格',type:'select',options:names.people,value:currentPersona,required:true}
      ],async v=>{
        const problem=validation();
        if(problem)throw Error(problem);
        save.disabled=true;
        try{
          await api('continuity/save',{...v,owner:v.owner.trim(),id:rule?.id,revision:rule?.revision,
            resume,sourceScopes:[...choices[0]],targetScopes:[...choices[1]]});
          await reload();
        }catch(error){sync();throw error;}
      },resume?'保存后，这条路径将重新启用。':rule&&!rule.enabled?'保存后仍保持停止。':'',resume?'确认恢复共享':rule?'保存范围':'创建规则');
      const form=get('editorFields'),owner=get('edit-owner'),person=get('edit-personaId'),name=get('edit-name'),save=get('editorSave');
      owner.readOnly=!!rule;
      const group=node('div','cd-lanes'),status=node('p','cd-validation');
      status.setAttribute('role','status');
      const settings=button('前往聊天与授权',()=>{
        get('closeEditor').click();if(!get('editor').open)openChats();
      },'quiet');
      form.append(group,status,settings);
      function validation(){
        for(const [i,l] of lanes.entries()){
          if(!contacts.some(c=>eligible(c,l,person.value,owner.value.trim())))return '没有可用的'+l.name+'。请核对本人 ID、人格和聊天的「'+l.setting+'」权限。';
          if([...choices[i]].some(s=>!eligible(byScope.get(s),l,person.value,owner.value.trim())))return '请移除'+l.name+'中不再符合条件的选择，或调整聊天授权。';
        }
        if(!name.value.trim())return '请填写规则名称。';
        if(!/^[-\w@.]{1,160}$/.test(owner.value.trim()))return '请填写有效的本人微信 ID。';
        if(!choices[0].size||!choices[1].size)return '请选择来源聊天和目标聊天。';
        if(choices.some(s=>s.size>20))return '每侧最多选择 20 个聊天。';
        if(new Set([...choices[0],...choices[1]]).size<2)return '来源和目标至少需要两个不同的聊天。';
        return '';
      }
      function sync(){
        const issue=validation();status.textContent=issue;status.hidden=!issue;save.disabled=!!issue;
      }
      function paint(){
        group.replaceChildren();
        for(const [i,lane] of lanes.entries()){
          const field=node('fieldset'),legend=node('legend','',lane.name);
          field.append(legend,node('small','',i?'可引用内容 · 需要共享读取':'提供内容 · 需要共享写入'));
          const present=new Set(contacts.filter(c=>eligible(c,lane,person.value,owner.value.trim())).map(c=>c.scope));
          const scopes=new Set([...present,...choices[i]]);
          if(!scopes.size)field.append(node('p','cd-muted','当前没有可选聊天'));
          for(const s of scopes){
            const line=node('label','cd-choice'),box=node('input'),c=byScope.get(s);
            box.type='checkbox';box.value=s;box.checked=choices[i].has(s);
            const label=node('span');label.append(node('strong','',names.chat(s)),node('small','',present.has(s)?(c.kind==='group'?'群聊':'私聊')+' · '+c.peer:'当前不可用 · 取消勾选可移除'));
            box.onchange=()=>{if(box.checked)choices[i].add(s);else choices[i].delete(s);if(!present.has(s))paint();else sync();};
            line.append(box,label);field.append(line);
          }
          group.append(field);
        }
        sync();
      }
      owner.oninput=paint;person.onchange=paint;name.oninput=sync;
      get('editor').addEventListener('close',()=>{save.disabled=false;},{once:true});paint();
    }
  };
}
