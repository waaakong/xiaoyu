import {validateChat} from './config.js';

const draftKey='observatory.setup.draft';
const defaultsOf=c=>({personaId:c.defaults?.personaId||'default',engine:c.defaults?.engine??null,model:c.defaults?.model??null});
export function accountCheck(rt,account){
  if(!account || account!==rt.account || account!==rt.manager.config.account)throw Error('微信空间已改变，请重新打开向导');
}
function status(rt){
  const parent=rt.manager.parent, c=rt.configuration(), defaults=defaultsOf(c);
  const services=parent.engines.state(), models=[...(parent.models||[]).map(m=>({...m,engine:'codex'})),...(services.dsh.models||[]).map(m=>({...m,engine:'dsh'}))];
  const online={codex:!!parent.codex&&!parent.codex.closed,dsh:!!services.dsh.connected};
  const preferred=defaults.engine||services.defaultEngine||'codex';
  const engine=online[preferred]?preferred:online.codex?'codex':online.dsh?'dsh':preferred;
  const model=(preferred===engine?defaults.model:null) || (engine==='dsh'?services.dsh.model||models.find(m=>m.engine==='dsh')?.id:null) || null;
  const summary=rt.dependencies.state()?.summary;
  return {defaults,engine,model,models:models.filter(m=>m.engine===engine).map(({id,name})=>({id,name})),
    ready:{environment:!!summary && !summary.missingRequired.length,engine:online[engine]&&(engine!=='dsh'||!!model),
      wechat:!!rt.account && rt.account===rt.accountId && !!rt.onebot?.connected}};
}
function contactsOf(rt){
  return rt.contacts().items.map(c=>({scope:c.scope,name:c.name||c.peer,kind:c.kind,enabled:!!c.policy.enabled}));
}
export function readGuide(rt){
  const c=rt.configuration(),contacts=contactsOf(rt);
  let draft=null;
  try{draft=JSON.parse(rt.store.meta(draftKey)||'null');}catch{}
  return {...status(rt),account:rt.account,contacts,personas:rt.store.personas().map(({id,name})=>({id,name})),
    completed:c.observatorySetupDone===true || (c.setupComplete===true && contacts.some(c=>c.enabled)),draft};
}
export function storeDraft(rt,body){
  accountCheck(rt,body.account);
  const d=body.draft;
  if(d!==null && (!d||![0,1,2].includes(d.step)||typeof d.changes!=='object'||Array.isArray(d.changes)||!d.changes||
    Object.entries(d.changes).some(([scope,v])=>!scope.startsWith('wechat:'+rt.account+':')||typeof v!=='boolean')))throw Error('配置草稿无效');
  rt.store.meta(draftKey,JSON.stringify(d));return {ok:true};
}
export function finishGuide(rt,body){
  accountCheck(rt,body.account);
  if(rt.manager.selfTestBusy)throw Error('微信正在自测，请稍后再保存');
  const s=status(rt);
  if(Object.values(s.ready).some(v=>!v))throw Error('连接状态已变化，请重新检查');
  const contacts=contactsOf(rt),enabled=contacts.filter(c=>c.enabled).map(c=>c.scope).sort();
  if(JSON.stringify(enabled)!==JSON.stringify(body.before)||JSON.stringify(s.defaults)!==JSON.stringify(body.defaults))
    throw Error('聊天或默认设置已在其他页面更改，请重新检查确认单');
  if(!Array.isArray(body.selected))throw Error('请选择要启用的聊天');
  const selected=new Set(body.selected),known=new Set(contacts.map(c=>c.scope));
  if(!selected.size || [...selected].some(scope=>!known.has(scope)))throw Error('请选择当前微信账号中的聊天');
  const {personaId,engine,model}=body;
  if(!rt.store.persona(personaId)||engine!==s.engine || (model!==null && model!==s.model && !s.models.some(m=>m.id===model)) || (engine==='dsh'&&!model))throw Error('角色或模型已变化，请重新检查');
  validateChat({personaId,engine,model},true);
  const previous=rt.configuration(),next=structuredClone(previous);
  // Preserve inherited engine selection when it already resolves to the confirmed engine.
  const effectiveEngine=rt.engines.selected(s.defaults.engine);
  next.defaults={...next.defaults,personaId,engine:effectiveEngine===engine?s.defaults.engine:engine,model};
  next.chats??={};
  const changed=contacts.filter(c=>selected.has(c.scope)!==c.enabled);
  for(const {scope} of changed)next.chats[scope]={...next.chats[scope],enabled:selected.has(scope)};
  next.setupComplete=true;next.observatorySetupDone=true;
  if(changed.length){
    const backend=rt.manager.backend;
    const original=rt.contacts().items;
    try{
      backend.syncAllowed(original.map(c=>({...c,policy:{...c.policy,enabled:selected.has(c.scope)}})));
      rt.writeConfiguration(next);
    }catch(error){
      try{backend.syncAllowed(original);}catch{throw Error('聊天授权未保存，微信名单未能同步。请在微信接入页同步联系人后重试。');}
      throw error;
    }
  }else rt.writeConfiguration(next);
  if(rt.bridge){
    rt.bridge.config=rt.configuration();
    if(JSON.stringify(s.defaults)!==JSON.stringify(defaultsOf(next)))
      for(const scope of new Set([...rt.bridge.queues.keys(),...(rt.bridge.intakes?.keys()||[])]))rt.bridge.cancel(scope);
  }
  for(const {scope} of changed){
    rt.bridge?.cancel(scope);rt.maintenance.get(scope)?.abort();rt.store.shared.policyChanged(scope);
    rt.store.continuity.policyChanged(scope);rt.tasks?.policyChanged(scope);
  }
  rt.store.meta(draftKey,'null');return {ok:true};
}
