const personaDrafts = new Map();
function personaEditor(person) {
  const form = el('form', null, 'persona-editor');
  const draft = personaDrafts.get(person) || {...profiles[person]};
  const fields = [
    ['name','人格名称',60],
    ['text','角色设定',12000]
  ];
  const status = el('span', '', 'status');
  status.setAttribute('role','status');
  for (const [name,title,limit] of fields) {
    const label = el('label',title);
    const input = el(name === 'text' ? 'textarea' : 'input');
    input.id = 'field-'+name; input.name = name; label.htmlFor = input.id;
    input.maxLength = limit; input.value = draft[name];
    input.required = name === 'name' || name === 'text';
    if(name==='text')input.placeholder='在这里写下她的身份、性格、表达方式和相处边界。';
    const count = name==='text' ? el('small',draft.text.length+' / '+limit,'field-count') : null;
    input.oninput = () => {
      draft[name] = input.value; personaDrafts.set(person,draft);
      status.textContent = '有未保存的修改';
      if(count)count.textContent=input.value.length+' / '+limit;
    };
    form.append(label,input); if(count)form.append(count);
  }
  form.append(el('button','保存人格','primary'),status);
  form.onsubmit = async event => {
    event.preventDefault();
    const next = Object.fromEntries(new FormData(form));
    const save=form.querySelector('button');save.disabled=true;
    try {
      await syncProfiles();
      await window.observatory.save({...next,id:personaIds[person]});
      localStorage.setItem(key,JSON.stringify(profiles.map((p,i)=>i===person?next:p)));
      profiles[person]=next;
      stationUI.frame?.contentWindow?.postMessage({type:'refresh-personas'},stationUI.origin); personaDrafts.delete(person); status.textContent='已保存到本机';
    } catch { status.textContent='本地服务保存失败，请重试'; } finally {save.disabled=false}
  };
  if(personaDrafts.has(person))status.textContent='有未保存的修改';
  return form;
}
