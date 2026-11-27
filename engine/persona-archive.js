const editions = {default:{label:'原版', portrait:'/persona-0.webp'}, campus:{label:'校园版', portrait:'/persona-1.webp'}};
const statuses = {pending:'待审核', approved:'已批准', rejected:'已拒绝', revoked:'已撤销'};
const dateFormat = new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Shanghai'});
function time(created) {
  const utc = new Date(created.replace(' ','T')+'Z');
  return Number.isFinite(utc.getTime()) ? dateFormat.format(utc) : created;
}

export function installPersonaArchive({section, node, button, edit, viewText, api, getCatalog, refreshCatalog, download, notice}) {
  const selectors = section.querySelector('.persona-selectors');
  const record = section.querySelector('.persona-record');
  const history = section.querySelector('.persona-history');
  let selected = 'default';
  let revision = 0;
  let excerptObserver;

  function editor(title, fields, save, hint, submit) {
    edit(title, fields, save, hint, submit);
    const dialog = document.getElementById('editor');
    dialog.classList.add('persona-sheet');
    dialog.addEventListener('close', () => dialog.classList.remove('persona-sheet'), {once:true});
  }

  async function publish(id, values) {
    const saved = await api('personas/save', {id, ...values});
    parent.postMessage({type:'persona-saved', id, name:saved.name, text:saved.text}, 'vesper://app');
    await refreshCatalog();
    notice(editions[id].label+'设定已保存。');
  }

  function editSetting(p) {
    editor('编辑'+editions[p.id].label+' · '+p.name, [
      {name:'name',label:'人格名称',value:p.name,required:true,max:60},
      {name:'text',label:'角色设定',type:'textarea',rows:11,value:p.text,required:true,max:12000}
    ], values => publish(p.id, values), '保存后用于采用这份人格的后续回复。', '保存设定');
  }

  function historyGroup(title, rows, add, renderRow) {
    const details = node('details','persona-group');
    const summary = node('summary');
    summary.append(node('strong','',title), node('span','persona-count',String(rows.length)));
    details.append(summary);
    if (add) details.append(add);
    if (!rows.length) details.append(node('p','persona-muted','暂无记录'));
    for (const row of rows) details.append(renderRow(row));
    return details;
  }

  function entry(title, caption, action) {
    const row = node('div','persona-entry');
    const text = node('div');
    text.append(node('strong','',title), node('small','',caption));
    row.append(text);
    if (action) row.append(action);
    return row;
  }

  async function loadHistory(p) {
    const request = ++revision;
    const scopeName = scope => getCatalog().contacts.items.find(c=>c.scope===scope)?.name || scope;
    const label = editions[p.id].label;
    const title = label+' · '+p.name;
    const expanded = history.dataset.id===p.id ? Array.from(history.querySelectorAll('details'),d=>d.open) : [];
    if (history.dataset.id!==p.id) history.replaceChildren(node('p','persona-muted','正在读取档案记录…'));
    history.dataset.id = p.id;
    try {
      const data = await api('vesper/persona-archive?id='+encodeURIComponent(p.id));
      if (request!==revision) return;
      const draftButton = button('写独立草稿', () => editor('新草稿 · '+title, [
        {name:'text',label:'草稿正文',type:'textarea',rows:10,value:p.text,required:true,max:12000}
      ], async ({text}) => {
        await api('vesper/persona-draft',{id:p.id,text});
        await loadHistory(p);
        notice(label+'草稿已保存。');
      }, '草稿保存在本机，不改变聊天中的设定。', '保存草稿'), 'quiet');
      const drafts = historyGroup('独立草稿', data.drafts, draftButton, d =>
        entry(d.text, time(d.created), button('阅读全文',()=>viewText('草稿 · '+title,d.text),'quiet')));

      const versions = historyGroup('版本历史', data.versions, null, v => {
        const current = v.text===p.text && v.name===p.name;
        const actions = node('div','persona-actions');
        actions.append(button('查看',()=>viewText('版本 · '+label+' · '+v.name,v.text||'此版本尚未填写设定。'),'quiet'));
        if (!current && v.text.trim()) actions.append(button('恢复',()=>editor('恢复版本 · '+title, [
          {name:'confirmed',label:'将本版基础设定恢复为所选记录',type:'checkbox',value:false}
        ], async ({confirmed})=>{
          if (!confirmed) throw Error('请先确认恢复此版本');
          await publish(p.id,{name:v.name,text:v.text});
        }, time(v.created)+' · '+v.name+'\n'+v.text.slice(0,200),'恢复此版本'),'quiet'));
        return entry(current?'与当前设定相同':v.name, time(v.created), actions);
      });

      const contacts = getCatalog().contacts.items;
      const propose = button('提交表达偏好',()=>editor('提交表达偏好 · '+title,[
        {name:'scope',label:'生效聊天',type:'select',options:contacts.map(c=>[c.scope,c.name+' · '+c.peer]),required:true},
        {name:'text',label:'表达偏好或共同称呼',type:'textarea',rows:4,required:true,max:800},
        {name:'sourceId',label:'来源消息编号（选填）',type:'number',min:1}
      ],async v=>{
        await api('cognition/propose',{personaId:p.id,scope:v.scope,text:v.text,sourceId:v.sourceId?Number(v.sourceId):null});
        await loadHistory(p);
        notice('已提交，批准后在所选聊天生效。');
      },'批准后仅在所选聊天生效。','提交审核'),'quiet');
      const growth = historyGroup('聊天成长记录',data.growth,contacts.length?propose:node('p','persona-muted','接入聊天后可以提交表达偏好。'), g =>
        entry(g.text, (statuses[g.status]||g.status)+' · '+scopeName(g.scope)+' · '+time(g.created),
          button('查看',()=>viewText('聊天成长记录 · '+title,g.text),'quiet')));
      const groups = [drafts,versions,growth];
      groups.forEach((g,i)=>{g.open=expanded[i]||false;});
      history.replaceChildren(...groups);
    } catch (error) {
      if (request===revision) history.replaceChildren(node('p','persona-muted',error.message),button('重新读取',()=>loadHistory(p),'quiet'));
    }
  }

  function render() {
    if (section.hidden) return;
    excerptObserver?.disconnect();
    const personas = getCatalog().personas;
    const p = personas.find(p=>p.id===selected) || personas.find(p=>editions[p.id]);
    if (!p) {
      ++revision;
      selectors.replaceChildren();record.replaceChildren(node('p','persona-muted','尚未读取到人格档案。'));history.replaceChildren();delete history.dataset.id;
      return;
    }
    selected=p.id;
    selectors.replaceChildren();
    for (const [id,{label,portrait}] of Object.entries(editions)) {
      const item=personas.find(p=>p.id===id);
      if (!item) continue;
      const choice=node('button','persona-choice');
      choice.type='button';choice.dataset.edition=id;choice.setAttribute('aria-pressed',String(id===selected));
      const img=node('img');img.src=portrait;img.alt='';
      const caption=node('span','persona-caption');caption.append(node('strong','',label),node('small','',item.name));
      choice.append(img,caption);
      choice.onclick=()=>{if (selected===id) return;selected=id;render();selectors.querySelector('[aria-pressed=true]').focus();};
      selectors.append(choice);
    }
    const head=node('div','persona-record-head'),info=node('div'),actions=node('div','persona-actions');
    info.append(node('small','persona-edition',editions[p.id].label+' · 基础设定'),node('h2','',p.name));
    actions.append(button('编辑设定',()=>editSetting(p),'primary'),button('导出',()=>download(editions[p.id].label+'-'+p.name+'.json',JSON.stringify(p,null,2)),'quiet'));
    head.append(info,actions);
    const summary=node('p','persona-excerpt',p.text||'尚未填写设定。可以从她的性格、称呼或说话习惯写起。');
    record.replaceChildren(head,summary);
    if (p.text) {
      const more = button('阅读全文',()=>viewText(editions[p.id].label+' · '+p.name,p.text),'quiet');
      record.append(more);
      const measure = () => { more.hidden=summary.scrollHeight<=summary.clientHeight+1; };
      measure();
      excerptObserver=new ResizeObserver(measure);
      excerptObserver.observe(summary);
    }
    loadHistory(p);
  }
  new MutationObserver(()=>{if (section.hidden) ++revision;else render();}).observe(section,{attributes:true,attributeFilter:['hidden']});
  return render;
}
