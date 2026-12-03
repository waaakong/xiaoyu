const fs = require('node:fs');
const path = require('node:path');

module.exports = function installSpacePreferences({target, rewrite}) {
  function replaceBlock(file, start, end, replacement) {
    const text = fs.readFileSync(path.join(target, file), 'utf8');
    const from = text.indexOf(start), to = text.indexOf(end, from + start.length);
    if (from < 0 || to < 0) throw Error('设置页面接口已变化 ' + file);
    rewrite(file, text.slice(from, to), replacement);
  }
  fs.copyFileSync(path.join(__dirname, 'space-preferences.js'), path.join(target, 'ui/space-preferences.js'));
  fs.appendFileSync(path.join(target, 'ui/vesper-station.css'), fs.readFileSync(path.join(__dirname, 'space-preferences.css')));
  const page = fs.readFileSync(path.join(target, 'ui/index.html'), 'utf8');
  const section = page.match(/<section id="settings"\s[^>]*>[\s\S]*?<\/form><\/section>/);
  if (!section) throw Error('找不到设置页面');
  rewrite('ui/index.html', section[0], fs.readFileSync(path.join(__dirname, 'space-preferences.html'), 'utf8').trim());
  replaceBlock('ui/shell-ui.js', '  // Settings retain', '  wrapActions(document.body);', '');
  rewrite('ui/workspace-copy.js', '调整当前平台的聊天默认值、连接参数和本机外观。', '这些偏好适用于当前微信空间。每个聊天单独设置的项目优先生效。');
  const gui = 'src/gui.js', app = 'ui/app.js';
  rewrite(gui, "'/app.js':'app.js'", "'/app.js':'app.js','/space-preferences.js':'space-preferences.js'");
  rewrite(gui, 'json(200,{config:c,persona:runtime.store', "json(200,{spaceAccount:runtime.manager?.config.account??null,config:c,persona:runtime.store");
  // Apply edited defaults to the latest configuration, leaving other clients' fields intact.
  rewrite(gui, '  if(body.persona!==undefined&&', `  if(body.defaultChanges){
    if(Object.hasOwn(body,'spaceAccount') && body.spaceAccount!==runtime.manager?.config.account)
      throw Error('当前微信空间已切换，请撤销旧空间的更改后再编辑');
    if(Object.hasOwn(body.defaultChanges,'model') && body.forEngine!==runtime.engines.selected(c.defaults?.engine))
      throw Error('默认引擎已切换，请撤销模型修改后重新选择');
    c.defaults={...c.defaults,...body.defaultChanges};
  }
  if(body.persona!==undefined&&`);
  rewrite(app, "import {createWebUI}", "import {createSpacePreferences} from './space-preferences.js';\nimport {createWebUI}");
  replaceBlock(app, 'function fillSettings(){', 'async function reloadCatalog()', `const preferences=createSpacePreferences({$,options,modelOptions,personaOptions,markDirty,notice,api,
  config:()=>settings?.config,account:()=>settings?.spaceAccount,state:()=>state,
  saved:(patch,defaults)=>{Object.assign(settings.config,patch);Object.assign(settings.config.defaults??={},defaults);},
  reload:async()=>{settings=await api('settings');await reloadCatalog();},refreshState
});
function fillSettings(){
  preferences.fill();
  if($('wsUrl'))$('wsUrl').value='ws://127.0.0.1:'+settings.config.port+'/onebot';
  if($('token'))$('token').value=settings.config.onebotToken;
}
`);
  rewrite(app, "$('saveSettings').disabled=state.busy||state.running;", "preferences.paint();");
  rewrite(app, 'if(previous&&(previous.codex', 'const spaceChanged=previous && previous.connections.wechat.accountId!==connections.wechat.accountId;if(spaceChanged)settings=await api(\'settings\');if(previous&&(spaceChanged||previous.codex');
  replaceBlock(app, "$('settingsForm').oninput=", 'function renderContacts()', '');
};
