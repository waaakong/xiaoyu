const moods={
  neutral:['平静',{valence:0,arousal:.2}],happy:['开心',{valence:.4,arousal:.4}],
  excited:['兴奋',{valence:.7,arousal:.7}],low:['低落',{valence:-.4,arousal:.2}],
  serious:['认真克制',{valence:-.7,arousal:.7}],comfort:['关切安慰',{valence:-.2,axes:{worry:.8}}],
  tired:['低精力',{axes:{energy:.2}}],annoyed:['有点恼火',{valence:-.3,arousal:.45,axes:{anger:.3}}],
  angry:['明显不悦',{valence:-.55,arousal:.7,axes:{anger:.65}}],hurt:['委屈',{valence:-.45,arousal:.25,axes:{hurt:.5}}],
};
const layout=/* studio layout */ '';
export function createVoiceUI({api,notice,onDirty,showPage,getCatalog}) {
  const page=document.createElement('section');
  page.id='voice';page.className='page';page.hidden=true;page.innerHTML=layout;
  const style=document.createElement('link');style.rel='stylesheet';style.href='/breeze-voice.css';
  document.head.append(style);document.querySelector('main').append(page);
  const entry=document.createElement('button');entry.dataset.page='voice';entry.dataset.title=entry.textContent='语音与音色';document.querySelector('aside nav').append(entry);
  const $=id=>page.querySelector('#vs'+id),form=$('Form'),field=name=>form.elements.namedItem(name);
  const sheet=$('Sheet'),persona=$('Persona'),consent=$('Consent'),audio=$('Audio');
  let state,mode='',sheetDirty=false,templateDirty=false,saving=false,generating=false,revision=0,audioUrl='',lastProbe='',templateId='';
  const binding=()=>state?.config.bindings[persona.value];
  const template=id=>state?.config.templates.find(t=>t.id===id);
  const personaName=()=>persona.selectedOptions[0]?.textContent??'当前角色';
  const syncDirty=()=>onDirty?.(sheetDirty||templateDirty);
  const go=id=>document.querySelector('#primaryNavigation [data-page="'+id+'"]')?.click();
  function options(select,rows,preferred) {
    select.replaceChildren(...rows.map(([value,label])=>new Option(label,value)));
    if(rows.some(([value])=>value===preferred)) select.value=preferred;
  }
  function resetPreview() {
    revision++;consent.checked=false;$('Instructions').hidden=true;$('Feedback').textContent='';
    if(audioUrl){audio.pause();audio.removeAttribute('src');audio.load();URL.revokeObjectURL(audioUrl);audioUrl='';}
    audio.hidden=true;
  }
  function gate() {
    const b=binding(), fits=b && template(b.templateId)?.language===state.config.language;
    const reason=!state.canEdit?'请先核验微信账号。':!b?'请先绑定当前角色的音色。':!fits?'所选模板与朗读语言不一致。':
      !state.keyConfigured?'请在 Breeze 设置中保存 API Key。':!state.config.enabled?'请在 Breeze 设置中开启语音合成。':'';
    $('Direction').disabled=generating||!state.canEdit||!fits;
    consent.disabled=generating||!!reason||!$('Text').value.trim();
    $('Generate').disabled=consent.disabled||!consent.checked;
    $('Cancel').hidden=!generating;
    $('Mood').disabled=generating||!!$('Scope').value;
    persona.disabled=$('Scope').disabled=$('Text').disabled=generating;
    page.querySelector('[data-act=binding]').disabled=!state.canEdit||!persona.value||generating;
    const settings=page.querySelector('[data-act=connection]');
    settings.disabled=generating;
    settings.textContent=state.canEdit?'配置 Breeze':'核验微信账号';
    settings.classList.toggle('vs-primary',!state.keyConfigured||!state.canEdit);
    page.querySelector('[data-act=binding]').classList.toggle('vs-primary',state.keyConfigured&&!b);
    $('SaveTemplate').disabled=$('Import').disabled=!state.canEdit||generating;
    if(!generating&&!audioUrl&&!$('Feedback').dataset.result) $('Feedback').textContent=reason;
  }
  function showRole() {
    const b=binding(),voice=state.voices.find(v=>v.id===b?.voiceId),pic=page.querySelector('.vs-portrait');
    const portrait={default:'/persona-0.webp',campus:'/persona-1.webp'}[persona.value];
    pic.hidden=!portrait;if(portrait&&pic.getAttribute('src')!==portrait)pic.src=portrait;
    $('Binding').textContent=b?(voice?.name||b.voiceId)+'　·　'+(template(b.templateId)?.name??'模板待核验'):'尚未绑定音色';
    $('Style').textContent=b?.style??'';
    page.querySelector('[data-act=binding]').textContent=b?'编辑绑定':'选择音色';
    $('Provider').textContent='Breeze · '+(!state.keyConfigured?'未配置密钥':!state.config.enabled?'合成已关闭':lastProbe||'密钥已保存');
    const t=state.transports;
    $('Transport').textContent='微信语音 · '+(t?.wechatVoiceVerified?'通道已验收':t?.wechatOnline?'待验收':'未连接');
    $('Go').textContent=t?.wechatVoiceVerified?'聊天语音授权':'微信接入';
    $('Go').onclick=()=>go(t?.wechatVoiceVerified?'chats':'wechatConnection');
    gate();
  }
  function renderMapping() {
    const t=template(templateId),row=t?.mapping[$('Tone').value],list=$('Mapping');list.replaceChildren();
    if(!row)return;
    for(const [label,value] of [['情绪',row.emotion],['语速',row.pace],['停顿',row.pause],['距离感',t.distance]]) {
      const k=document.createElement('dt'),v=document.createElement('dd');k.textContent=label;v.textContent=value;list.append(k,v);
    }
  }
  function selectTemplate(id) {
    const t=template(id)??state.config.templates[0];templateId=t.id;$('Template').value=t.id;
    options($('Tone'),Object.keys(t.mapping).map(k=>[k,moods[k]?.[0]??(k==='bored'?'兴致平淡':k)]),$('Tone').value);
    $('Json').value=JSON.stringify(t,null,2);renderMapping();
  }
  function load(value) {
    state={...state,...value};const c=state.config,contacts=getCatalog().contacts;
    options(persona,getCatalog().personas.map(p=>[p.id,p.name]),persona.value||'default');
    options($('Scope'),[['','使用示例情绪'],...contacts.items.map(x=>[x.scope,x.name])],$('Scope').value);
    options($('Template'),c.templates.map(t=>[t.id,t.name]),templateId);
    if(!templateDirty)selectTemplate(templateId||binding()?.templateId);
    const last=state.last;
    $('Diagnostic').textContent=last?[(last.time?new Date(last.time).toLocaleString('zh-CN'):''),
      ({synthesized:'合成成功',failed:'合成失败',cancelled:'已取消'})[last.status]??last.status,
      Number.isFinite(last.seconds)?'音频 '+last.seconds+' 秒':'',last.usage==='unknown'?'费用待官网确认':''].filter(Boolean).join(' · '):'暂无合成记录。';
    showRole();
  }
  function invalidate(){resetPreview();delete $('Feedback').dataset.result;showRole();}
  persona.onchange=()=>{invalidate();if(!templateDirty)selectTemplate(binding()?.templateId);};
  for(const id of ['Text','Mood','Scope']) $(id).addEventListener(id==='Text'?'input':'change',invalidate);
  consent.onchange=gate;
  for(const b of page.querySelectorAll('[data-view]')) b.onclick=()=>{
    const preview=b.dataset.view==='preview';$('PreviewPane').hidden=!preview;$('TemplatePane').hidden=preview;
    for(const tab of page.querySelectorAll('[data-view]'))tab.setAttribute('aria-pressed',String(tab===b));
  };
  options($('Mood'),Object.entries(moods).map(([key,[label]])=>[key,label]),'neutral');
  function args(){return {personaId:persona.value,emotion:{enabled:true,expressionStyle:'subtle',...moods[$('Mood').value][1]},...($('Scope').value?{scope:$('Scope').value}:{})};}
  function action(control,fn) {
    control.onclick=async()=>{
      if(control.disabled||control.getAttribute('aria-busy')==='true')return;
      control.setAttribute('aria-busy','true');
      try{await fn();}catch(e){if(sheet.open)$('SheetNote').textContent=e.message;else notice(e.message,true);}
      finally{control.removeAttribute('aria-busy');}
    };
  }
  action($('Direction'),async()=>{
    const version=revision,d=await api('voice/direction',args());if(version!==revision)return;
    $('Instructions').textContent=d.instructions;$('Instructions').hidden=false;
  });
  action($('Generate'),async()=>{
    if(!consent.checked||generating)return;
    const request={...args(),text:$('Text').value,confirmCost:true};
    resetPreview();generating=true;$('Feedback').dataset.result='1';$('Feedback').textContent='正在生成试听…';gate();
    try{
      const r=await api('voice/preview',request);
      audioUrl=URL.createObjectURL(new Blob([Uint8Array.from(atob(r.base64),c=>c.charCodeAt(0))],{type:'audio/wav'}));
      audio.src=audioUrl;audio.hidden=false;$('Feedback').textContent=personaName()+' · 音频 '+r.seconds+' 秒'+(r.cached?' · 使用缓存':'');
    }catch(e){$('Feedback').textContent=e.message;}
    finally{generating=false;gate();const latest=await api('voice');load(latest);}
  });
  action($('Cancel'),async()=>{const r=await api('voice/preview-cancel',{});if(generating)$('Feedback').textContent=r.cancelled?'已请求取消，请等待合成结果。':'正在等待本次试听的结果。';});
  function openSheet(kind) {
    if(!state.canEdit){go('wechatConnection');return;}
    mode=kind;const connection=kind==='connection',c=state.config,b=binding();
    $('SheetTitle').textContent=connection?'Breeze 连接设置':personaName()+' · 音色绑定';
    $('Save').textContent=connection?'保存连接':'保存绑定';
    $('SheetNote').textContent='';$('ConnectionFields').hidden=!connection;$('BindingFields').hidden=connection;
    for(const input of $('ConnectionFields').querySelectorAll('input,select'))input.disabled=!connection;
    $('Unbind').hidden=connection||!b;
    if(connection){
      field('enabled').checked=c.enabled;field('key').value='';field('language').value=c.language;field('model').value=c.model;field('guidance').value=c.guidanceScale;field('timeout').value=c.timeoutSeconds;
      $('Key').textContent=state.keyConfigured?'已有密钥，由当前 Windows 用户保护。':'尚未配置密钥。';
      if(state.balance)$('SheetNote').textContent='上次查询余额：'+(state.balance.balance??'未返回')+' credits';
    }else{
      const voices=state.voices.map(v=>[v.id,v.name]);if(b&&!voices.some(([id])=>id===b.voiceId))voices.push([b.voiceId,b.voiceId]);
      options($('Voice'),[['','请选择音色'],...voices],b?.voiceId||'');$('VoiceId').value=b?.voiceId||'';
      $('Manual').open=!voices.length;options($('BindingTemplate'),c.templates.map(t=>[t.id,t.name]),b?.templateId||c.templates.find(t=>t.language===c.language)?.id);
      $('Preference').value=b?.style||'';if(!voices.length)$('SheetNote').textContent='可手填官网音色 ID，也可先在 Breeze 设置中检测并读取音色。';
    }
    sheetDirty=false;sheet.showModal();
  }
  for(const b of page.querySelectorAll('[data-act]'))b.onclick=()=>openSheet(b.dataset.act);
  $('Voice').onchange=()=>{$('VoiceId').value=$('Voice').value;};
  $('VoiceId').oninput=()=>{$('Voice').value=$('VoiceId').value;};
  form.oninput=()=>{sheetDirty=true;syncDirty();};
  form.onchange=form.oninput;
  function closeSheet(){if(!saving&&(!sheetDirty||window.confirm('放弃此次未保存的修改？')))sheet.close();}
  $('Close').onclick=closeSheet;sheet.oncancel=e=>{e.preventDefault();closeSheet();};
  sheet.onclose=()=>{field('key').value='';sheetDirty=false;syncDirty();};
  async function saveBinding(remove=false) {
    const id=$('VoiceId').value.trim(),style=$('Preference').value.trim();
    return api('voice/binding',{personaId:persona.value,binding:remove?null:{voiceId:id,style,templateId:$('BindingTemplate').value}});
  }
  async function save(remove=false) {
    if(saving)return;saving=true;$('Save').disabled=$('Unbind').disabled=true;
    try{
      let value;
      if(mode==='connection'){
        const key=field('key').value.trim();
        value=await api('voice/save',{enabled:field('enabled').checked,model:field('model').value,language:field('language').value,
          guidanceScale:Number(field('guidance').value),timeoutSeconds:Number(field('timeout').value),...(key?{apiKey:key}:{})});
        if(key)lastProbe='';
      }else value=await saveBinding(remove);
      sheetDirty=false;syncDirty();sheet.close();resetPreview();delete $('Feedback').dataset.result;load(value);
      notice(remove?'已解除当前角色的绑定。':'设置已保存。');
    }catch(e){$('SheetNote').textContent=e.message;}
    finally{saving=false;$('Save').disabled=$('Unbind').disabled=false;}
  }
  form.onsubmit=e=>{e.preventDefault();void save();};
  $('Unbind').onclick=()=>{if(window.confirm('解除'+personaName()+'的音色绑定？'))void save(true);};
  for(const [id,route] of [['Probe','probe'],['Quota','quota']])action($(id),async()=>{
    if(field('key').value.trim())throw Error('请先保存输入的 API Key。');
    const r=await api('voice/'+route,{});
    if(route==='probe'){state.voices=r.voices;lastProbe='已检测';$('SheetNote').textContent='已读取 '+r.voices.length+' 个音色'+(r.hasMore?'，其余音色可手填 ID。':'。');}
    else{state.balance=r;$('SheetNote').textContent='官网余额：'+(r.balance??'未返回')+' credits'+(r.pending?' · 待结算':'');}
    showRole();
  });
  $('Tone').onchange=renderMapping;
  $('Template').onchange=()=>{if(templateDirty){$('Template').value=templateId;notice('请先保存或导出正在编辑的模板。',true);}else selectTemplate($('Template').value);};
  $('Json').oninput=()=>{templateDirty=true;syncDirty();};
  async function storeTemplate(value) {
    const next=await api('voice/template',value);
    templateDirty=false;syncDirty();templateId=value.id;resetPreview();delete $('Feedback').dataset.result;load(next);notice('情绪模板已保存。');
  }
  action($('SaveTemplate'),()=>storeTemplate(JSON.parse($('Json').value)));
  action($('Import'),()=>{
    if(templateDirty)throw Error('请先保存正在编辑的模板。');
    const input=document.createElement('input');input.type='file';input.accept='.json,application/json';
    input.onchange=async()=>{try{const file=input.files[0];if(!file)return;if(file.size>64000)throw Error('模板文件最多 64 KB。');await storeTemplate(JSON.parse(await file.text()));}catch(e){notice(e.message,true);}};input.click();
  });
  action($('Export'),()=>{
    const url=URL.createObjectURL(new Blob([$('Json').value],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download=templateId+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  entry.onclick=()=>showPage('voice',async({isCurrent})=>{
    const value=await api('voice');if(!isCurrent())return false;
    if(!generating){resetPreview();delete $('Feedback').dataset.result;}load(value);return true;
  });
  window.addEventListener('beforeunload',()=>{if(audioUrl)URL.revokeObjectURL(audioUrl);});
  return {refresh:async()=>load(await api('voice'))};
}
