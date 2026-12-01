// Strip the optional AstrBot integration from the assembled Observatory engine.
const fs = require('node:fs');
const path = require('node:path');

module.exports = function removeChatPlugins(target) {
  function update(file, changes) {
    const dest=path.join(target,file);
    let source=fs.readFileSync(dest,'utf8').replace(/\r\n/g,'\n');
    for (const [from,to=''] of changes) {
      if (!(typeof from==='string'?source.includes(from):from.test(source))) throw Error('AstrBot 移除规则需更新：'+file+' '+from);
      if(from instanceof RegExp)from.lastIndex=0;
      source=source.replace(from,to);
    }
    fs.writeFileSync(dest,source);
  }

  update('src/runtime.js',[
    [/^import .* from '\.\/(?:plugin-gateway|astrbot-host|plugin-model-server)\.js';\n/gm],
    [/^    const gatewayFor=.*\n    this.modelServer=.*\n/m],
    [/^    this.pluginHost=new AstrBotHost.*\n/m],
    [/canInstall:\(\)=>!this\.pluginHost.*?getToken:\(\)=>this\.pluginToken\(\),/],
    [/if\(c\.astrbot\)try\{await this\.pluginStart\(\);\}catch\(e\)\{this\.log\(e\.message\);\}/],
    ['await this.pluginStop();'],
    [/^      const token=this\.pluginToken\(\);this\.plugins=new PluginGateway.*\n/m],
    [/  pluginToken\(\)\{[\s\S]*?(?=  async repairConnections)/],
    [/      if\(this\.pluginWanted[\s\S]*?this\.plugins\?\.connect\(\);\}\n/],
    [/  async pluginPanel\([\s\S]*?(?=  integrationState\(\))/],
    [/(integrationState\(\)\{const recordedVersion=.*?),plugins:\{host:this\.pluginHost.*$/m,'$1};}'],
    ['await this.pluginHost.stop();await this.modelServer.stop();'],
    [/this\.plugins\?\.cancel\(\);|this\.plugins\?\.refreshIdentity\?\.\(\);|await this\.plugins\?\.stop\(\);|this\.plugins=null;|await this\.pluginStarting\?\.catch\(\(\)=>\{\}\);/g],
    ['this.pluginStarting=null;this.pluginWanted=false;this.pluginRetries=0;'],
  ]);
  update('src/wechat-runtime.js',[
    [/^import \{WeChatPluginGateway\}.*\n/m],
    [/this\.plugins=new WeChatPluginGateway\(.*?this\.bridge\.plugins=this\.plugins;/],
    ['if(this.manager.parent.pluginHost.state().running)this.plugins.start();'],
    ['await this.plugins?.stop();'],
    [/  async pluginStart\(\)[\s\S]*?(?=  integrationState\(\))/],
    [/(integrationState\(\)\{if\(!this\.manager\).*?),plugins:\{host:this\.manager.*$/m,'$1};}'],
    ['await this.pluginStart();'],
    [',plugins:!!this.child?.plugins?.state().connected'],
  ]);
  update('src/bridge.js',[
    [/  async enhanced\([\s\S]*?(?=  async summarize\()/],
    [/          if\(p\.pluginMode==='enhanced'[\s\S]*?            return;\n          \}\n/],
    [/^      if\(!r\.social.*?this\.plugins&&await this\.plugins\.handle\(r\)\)return;\n/m],
    ["this.plugins?.cancel(scope.split(':member:')[0]);"],
    [/\+\(r\.policy\.pluginMode==='enhanced'\?'AstrBot[^']*':''\)/],
    ["||r.policy.pluginMode==='enhanced'&&r.policy.pluginsEnabled&&(!p.pluginsEnabled||p.pluginMode!=='enhanced')"],
  ]);
  update('src/config.js',[
    [/^import \{validatePluginCommands\}.*\n/m],
    [',pluginsEnabled:false,pluginCommands:[]'],[",'pluginMode','pluginCallLimit'"],[",'pluginsEnabled'"],
    [/^  if\(c\.plugin(?:Commands|Mode|CallLimit)!==undefined.*\n/gm],
    ["pluginMode:'commands',pluginCallLimit:3,"],
    ["'webFetch','webProvider','douyinRead'","'webFetch','webProvider','douyinRead','pluginsEnabled','pluginCommands','pluginMode','pluginCallLimit'"],
    ['return {...base,...own,scheduledTasks:', 'return {...stripLegacyWeb(base),...stripLegacyWeb(own),scheduledTasks:'],
  ]);
  update('src/service-manager.js',[
    [',astrbot:true'],["||typeof c.astrbot!=='boolean'"],
    ['return validateServices(read(this.file));','const saved=read(this.file);delete saved.astrbot;return validateServices(saved);'],
  ]);
  update('src/capability-registry.js',[[/^ .*?\['plugins','聊天增强插件'.*\n/m]]);
  update('src/self-model.js',[
    ['plugins:/插件|增强/u,'],[",'plugins'"],['plugins:p.pluginsEnabled,'],['plugins:s.pluginsConnected,'],
    ["plugins:'插件网关未连接',"],['plugins:s.pluginsConnected===true,'],
  ]);
  update('src/gui.js',[
    [/^\s*plugins:\{connected:!!runtime\.wechat\?\.child\?\.plugins.*$/m],
    ["/api/plugins/repair","/api/integrations/repair"],
    [/^ .*else if\(route==='\/api\/plugins\/(?:start|stop|panel)'\).*\n/gm],
    ["'/plugin-mode.js':'plugin-mode.js',"],
  ]);
  update('ui/integrations.js',[
    [/  const wechat=.*\n/],
    [/  \$\('pluginHostStart'\)[\s\S]*?(?=  return \{paint)/,
      "  $('integrationRepair').onclick=()=>run($('integrationRepair'),()=>api('integrations/repair',{}));\n"],
    [/const \{protocol:p,plugins\}=s;[\s\S]*?(?=if\(!filled\))/,'const p=s.protocol;'],
    [/\$\('pluginHostState'\)\.textContent=[\s\S]*$/,'}};\n}\n'],
  ]);
  update('ui/services.js',[
    ["$('serviceAstrbot').checked=c.astrbot;"],[",'serviceAstrbot'"],[",astrbot:$('serviceAstrbot').checked"],
  ]);
  update('ui/index.html',[
    [/<section id="plugins"[\s\S]*?<\/section>/],
    [/<button[^>]*data-page="plugins"[^>]*>[\s\S]*?<\/button>/],
    [/<button[^>]*id="headerPlugins"[^>]*>[^<]*<\/button>/],
    [/<label><input id="serviceAstrbot"[^<]*<\/label>/],['与AstrBot，','，'],
    [/已有 AstrBot 正在运行时，[^。]*。/],
  ]);
  update('ui/app.js',[
    [/import \{addPluginMode\}.*\n/],["$('headerPlugins').onclick=()=>showPage('plugins');"],
    [/<label><input type="checkbox" name="pluginsEnabled">[^<]*<\/label>/],['addPluginMode(form,p);'],
    [/,'pluginsEnabled'/g],[/const pluginLabel=node\(.*?append\(pluginLabel\);/],
    [/,pluginMode:f\('pluginMode'\)\.value,pluginCallLimit:Number\(f\('pluginCallLimit'\)\.value\)/],
    [/policy\.pluginCommands=f\('pluginCommands'\).*?filter\(Boolean\);/],
    [/,\['AstrBot插件',\[[^\]]*\]\]/],[/if\(title==='AstrBot插件'\)section\.append\(.*?\)\);/],
    ['使用插件时可在「环境与依赖」安装 Python 和 AstrBot。'],
  ]);
  update('ui/wechat-chat-controls.js',[
    [',pluginsReady=capabilities.plugins'],["'pluginsEnabled','pluginMode','pluginCallLimit','pluginCommands',"],
    ["const plugin=name.startsWith('plugin');"],['!(plugin?pluginsReady:mediaReady)','!mediaReady'],
    ["(plugin?'请先连接微信插件通道':'请先连接已验证的原生媒体通道')","'请先连接已验证的原生媒体通道'"],
    [/；\$\{pluginsReady\?[^}]+\}/],
  ]);
  update('ui/connection-status.js',[[/^ const plugin=.*\n/m],[/,\n \{id:'headerPlugins'.*?\}\];/,'\n ];']]);
  update('ui/shell-ui.js',[[",'plugins'"],["if($('headerPlugins'))strip.append($('headerPlugins'));"]]);
  update('ui/workspace-copy.js',[[/^  plugins:.*\n/m],['Python、AstrBot 和语音相关依赖','Python 和语音相关依赖']]);
  update('ui/dependencies.js',[
    [/^    connectionCard\('插件',.*\n/m],
    ['正在准备插件所需的 Python 与 AstrBot。','正在准备独立 Python 环境。'],
    ['Python 与 AstrBot 可在本机自动准备','Python 可在本机准备'],
    ['准备 Python 与 AstrBot','准备 Python'],
    [/s\.credentialsFile\?'首次AstrBot.*?:'';/,"'';"],
  ]);
  update('src/dependencies.js',[
    ["this.python=path.join(this.base,'astrbot-env','Scripts','python.exe');",
      "const media=path.join(this.base,'media-env','Scripts','python.exe'),legacy=path.join(this.base,'astrbot-env','Scripts','python.exe');this.python=exists(media)||!exists(legacy)?media:legacy;"],
    ["this.managedPath(path.join(this.base,'astrbot-env'))","this.managedPath(path.dirname(path.dirname(this.python)))"],
    ['请先检查astrbot-env目录','请先检查独立 Python 环境目录'],
    ['import sys,json,importlib.metadata as m','import sys,json'],
    ["canInstall=()=>true,getToken=()=>'',"],[',ports={dashboard:6185,gateway:6199}'],
    ['{canInstall,getToken,external,adopt,runner,fetcher,uvAsset,platform,arch,ports}','{external,adopt,runner,fetcher,uvAsset,platform,arch}'],
    ["this.bot=path.join(this.base,'astrbot');"],
    [',ASTRBOT_VERSION'],[",astrbot:'install-basic'"],[",astrbot:'optional'"],
    [/^    add\('astrbot'.*\n/m],
    ['AstrBot 与空间媒体组件使用独立 Python 环境','媒体处理所用的独立 Python 环境'],
    [/credentialsFile:exists\(path.join\(this.base,'astrbot-initial-login.txt'\)\).*?:null/,'credentialsFile:null'],
    [/"astrbot":next\(.*?,None\)/,'"implementation":sys.implementation.name'],
    [/^    if\(!this\.canInstall\(\)\)throw Error\('请先停止AstrBot.*\n/m],
    ['请先准备基础Python＋AstrBot环境','请先准备独立 Python 环境'],
    [/^    if\(existing\?\.astrbot[^\n]*(?:throw Error|this\.adopt\(\))[^\n]*\n/gm],
    [/^    this.managedPath\(this.bot\);.*\n/m],
    ["if(existing?.astrbot!==ASTRBOT_VERSION){","if(!existing || !exists(path.join(this.directory,'uv-'+this.uvAsset.version+'.exe'))){"],
    [/^      this.stage\('安装AstrBot .*?\n/m],
    [/verified\?\.astrbot!==ASTRBOT_VERSION\|\|!verified\.python/,'!verified?.python'],
    [/^    if\(!exists\(path.join\(this.bot,'data','cmd_config.json'\)\)\).*\n/m],
  ]);
  update('src/qzone.js',[['this.runtime.pluginHost.python','this.runtime.dependencies.python'],['Python＋AstrBot','Python']]);
  update('src/dependency-catalog.js',[[/,ASTRBOT_VERSION='[^']*'/],[/^  astrbot:.*\n/m]]);
  update('src/wechat-voice.js',[["['speech-env','astrbot-env']","['speech-env','media-env','astrbot-env']"]]);
  update('src/wechat-components.js',[["const python=path.join(this.root,'data','astrbot-env','Scripts','python.exe');if(!fs.existsSync(python))",
    "const python=['media-env','astrbot-env'].map(name=>path.join(this.root,'data',name,'Scripts','python.exe')).find(file=>fs.existsSync(file));if(!python)"]]);
  update('src/self-runtime.js',[['pluginsConnected:!!runtime.plugins?.state().connected,']]);
  update('src/desktop-sense.js',[[",plugins:'插件'"]]);
  update('src/runtime.js',[[":/插件|AstrBot/i.test(text)?'plugins':this.platform",':this.platform']]);
  update('src/package-check.js',[[/^  const providerAdapterPresent=.*\n/m],['||!providerAdapterPresent'],[',providerAdapterPresent']]);
  // These are build products in engine-build, never the installed user's data.
  const output=path.resolve(__dirname,'../engine-build');
  if(path.resolve(target)!==output || fs.realpathSync(output)!==output) throw Error('构建目录不匹配');
  for(const name of ['src/astrbot-host.js','src/plugin-gateway.js','src/wechat-plugin-gateway.js',
    'src/plugin-model-server.js','scripts/prepare-astrbot.py','scripts/run-astrbot.py','ui/plugin-mode.js','integrations/astrbot']) {
    fs.rmSync(path.join(output,name),{force:true,recursive:name==='integrations/astrbot'});
  }
};
