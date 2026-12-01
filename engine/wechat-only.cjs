const fs = require('node:fs');
const path = require('node:path');

// Apply Observatory-specific changes only to the assembled Xiaoyu engine.
module.exports = function buildWechatEdition({target, rewrite, copy, source}) {
  function replaceSection(file, start, end, replacement) {
    const code = fs.readFileSync(path.join(target, file), 'utf8');
    const first = code.indexOf(start);
    const last = code.indexOf(end, first + start.length);
    if (first < 0 || last < 0) throw Error('微信版接口已变更：' + file + ' ' + start);
    rewrite(file, code.slice(first, last), replacement);
  }
  const gui = 'src/gui.js', shell = 'ui/shell-ui.js', rt = 'src/runtime.js';
  const deps = 'src/dependencies.js';
  replaceSection(gui, "if(req.headers['x-platform']", "if(runtime!==hostRuntime", `
        if ((req.headers['x-platform'] && req.headers['x-platform'] !== 'wechat') ||
            /^\\/api\\/(?:qzone|services|integrations|start|stop)(?:\\/|$)/.test(route)) {
          json(404,{error:'此工作台仅提供微信接入'});return;
        }
        const shared = /^\\/api\\/(?:vesper|connections|dependencies|wechat|engines|appearance|quit)(?:\\/|$)/.test(route) ||
          route === '/api/personas/save' || route === '/api/voice/preview';
        if (!shared) runtime=(req.method==='GET'||route==='/api/connect')?hostRuntime.wechat.workspace():hostRuntime.wechat.context();
        `);
  rewrite(gui, "if(autoConnect)(runtime.services?.config().enabled?runtime.boot():runtime.connect()).catch(()=>{});",
    "if(autoConnect)runtime.wechat.workspace().connect().catch(()=>{});");
  rewrite(gui, "qq:{connected:!!q.accountId&&q.integrations?.protocol?.online!==false,running:q.running,accountId:q.accountId,integrations:q.integrations},", "");
  rewrite(gui, "...recent(hostRuntime,'qq'),", "");
  rewrite(gui, "const body=raw?JSON.parse(raw):{};", `const body=raw?JSON.parse(raw):{};
        if(route==='/api/dependencies/install' && (body.component==='qzone'||body.id==='qzone')){json(404,{error:'未知依赖'});return;}`);
  rewrite(rt, "this.platform==='qq'?new BundledProtocols(dataDir??c.dataDir,{projectRoot:root,log:t=>this.log(t)}):null", "null");
  rewrite(rt, "this.platform==='qq'?new Qzone(this):null", "null");
  replaceSection(rt, 'external:()=>{const detected=this.services.detect();', 'this.voice=new Voice',
    'external:()=>({voice:this.voice?.state().configured===true,codex:fs.existsSync(findCodex(this.configuration().codexPath))}),adopt:()=>{}});\n    ');
  rewrite(rt, 'if(this.backgroundTick||this.closing)return;', "if(this.platform!=='wechat'||this.backgroundTick||this.closing)return;");
  rewrite(deps, "[system.qq,system.wechat,system.dsh]=await Promise.all(['qq','wechat','dsh'].map(findInstalledClient));",
    "[system.wechat,system.dsh]=await Promise.all(['wechat','dsh'].map(findInstalledClient));");
  replaceSection(deps, "for(const [id,name]of [['snowluma'", "add('speech'", "add('codex','Codex',!!external.codex,'使用本机模型登录');\n    ");
  replaceSection(deps, "add('qzone','QQ空间", "add('voice'", '');
  rewrite('ui/theme.js', "if(!['qq','wechat'].includes(sessionStorage.getItem('xyPlatform')))", '');
  rewrite('ui/app.js', "/^(services|integrations)(\\/|$)/.test(route)?'qq':(sessionStorage.getItem('xyPlatform')??'qq')", "'wechat'");
  rewrite('ui/app.js', 'QQ、微信和模型请在各自的应用登录。','微信和模型请在各自的应用登录。');
  replaceSection(shell, 'const platform=sessionStorage', 'const icon=', "const platform='wechat',platformHidden=new Set(['qzone','integrations','services']);\n  ");
  replaceSection(shell, 'const open=async id=>', 'const header=', "const open=id=>{if(!platformHidden.has(id))return nav.querySelector('[data-page=\"'+CSS.escape(id)+'\"]')?.click();};\n  ");
  replaceSection(shell, "const domain=nav.querySelector('label');", 'const viewControls=', "nav.querySelector('label')?.remove();\n  ");
  rewrite(shell, "nav.replaceChildren();", "for(const id of platformHidden)originalButtons.delete(id);\n  nav.replaceChildren();");
  rewrite(shell, ",['qq','QQ','integrations']", '');
  rewrite(shell, "[['qq',q],['wechat',w]]", "[['wechat',w]]");
  rewrite(shell, '!!q.connected||!!w.connected','!!w.connected');
  rewrite(shell, 'QQ 和微信分别保存聊天、记忆与人格学习。备份只包含当前查看的平台。','备份当前微信空间的聊天、记忆与人格学习记录。');
  rewrite('ui/connection-status.js', "channel('headerQq','QQ',q,'integrations'),", '');
  rewrite('ui/platforms-ui.js', "['qq','QQ 数据'],", '');
  rewrite('ui/platforms-ui.js', ' · 与QQ数据隔离',' · 已核验');
  rewrite('ui/publishing-ui.js', "qzone:make('qzone','QQ 空间'),", '');
  replaceSection('ui/dependencies.js', "    connectionCard('QQ'", "    connectionCard('微信'", '');
  rewrite('ui/dependencies.js', "' · QQ '+(app?.accountId??'未核验')+", '');
  rewrite('ui/dependencies.js', 'QQ、微信、模型','微信、模型');
  rewrite('ui/dependencies.js', 'QQ 增强能力不可用','微信插件暂不可用');
  rewrite('ui/integrations.js', "await api('integrations/repair',{})", "await api('plugins/repair',{})");
  rewrite(gui, "else if(route==='/api/plugins/start')", "else if(route==='/api/plugins/repair')json(200,await runtime.repairConnections());\n        else if(route==='/api/plugins/start')");
  rewrite('ui/integrations.js','已停止微信插件通道，QQ插件环境继续运行。','已停止微信插件通道。');
  rewrite('ui/workspace-copy.js','检查 QQ、微信和模型连接','检查微信和模型连接');
  rewrite('ui/meme-learning-ui.js','QQ与微信分开。','');
  rewrite('ui/scheduled-panel.js','QQ和微信分别保存。','');
  rewrite('ui/life-ui.js','持续状态与行为在本机记录；QQ和微信各自保存。','状态与行为记录保存在本机微信空间。');
  rewrite('ui/engine-dashboard.js','QQ 与微信分别授权、分别记忆。','微信聊天按会话授权。');
  rewrite('ui/engine-dashboard.js','钱包是账号共享余额，不按QQ/微信拆成两份。','钱包显示当前模型账号的余额。');
  rewrite('ui/index.html','不向QQ或微信发送消息','仅在工作台显示结果');
  rewrite('ui/index.html','语音识别、QQ 空间组件等可选能力','语音识别等可选能力');
  rewrite('ui/index.html','前往 QQ 接入','前往微信接入');
  rewrite('ui/index.html','自动开启聊天、加载 QQ Hook、登录微信','自动开启聊天、登录微信');
  rewrite('ui/dependencies.js', "$('dependencyServices').onclick=()=>go('integrations')","$('dependencyServices').onclick=()=>go('wechatConnection')");
  const voice='ui/breeze-voice-ui.js';
  rewrite(voice,'Breeze Key由QQ和微信共用；人格音色、聊天开关和记忆仍按平台独立。','为微信空间配置 Breeze 密钥，并为每个人格选择音色。');
  for(let i=0;i<2;i++)rewrite(voice,'QQ/微信','微信');
  rewrite(voice,"QQ：${transports.qqOnline?'在线，原生语音接口已接入':'未连接'} · ",'');
  rewrite(voice,'试听不向QQ或微信发送','试听仅在工作台播放');
  rewrite('src/wechat-runtime.js',",{name:'QQ专用动作、后台主动发送',state:'当前不开放',kind:'不伪装QQ身份'}",'');
  rewrite('src/capability-registry.js','QQ/微信视频本地抽帧','微信视频本地抽帧');
  rewrite('src/capability-registry.js','QQ/微信接入与依赖','微信接入与依赖');
  rewrite('src/capability-registry.js',"'核验QQ账号',",'');
  rewrite('src/self-accounts.js',"accountPlatforms=['qq','wechat'","accountPlatforms=['wechat'");
  replaceSection('src/self-accounts.js','  const q=root.accountId;', '  const wx=', '');
  replaceSection('scripts/prepare-astrbot.py','config["platform"] =', 'config.save_config()', 'config["platform"] = []\n');
  rewrite('src/astrbot-host.js','config.platform??=[];',
    "config.platform=(config.platform??[]).filter(p=>!(p.id==='xiaoyu_plugins'&&p.type==='aiocqhttp'));");
  const capabilities='src/capability-registry.js';
  const qzoneDefinition=fs.readFileSync(path.join(target,capabilities),'utf8').split('\n').find(line=>line.trimStart().startsWith("['qzone',"));
  rewrite(capabilities,qzoneDefinition,'');
  const sense='src/desktop-sense.js';
  for(const file of [sense,'ui/companion-ui.js'])rewrite(file,"qq:'QQ',",'');
  rewrite(sense,",'WeChat','QQ')",",'WeChat')");
  rewrite(sense,',qq:has(/^QQ$/i)','');
  rewrite(sense,"['codex','dsh','qq','wechat']","['codex','dsh','wechat']");
  rewrite(sense,'events:this.events.slice().reverse()', "events:this.events.filter(e=>e.service!=='qq'&&e.platform!=='qq').reverse()");
  rewrite(gui,"qq:{connected:!!runtime.accountId&&!!runtime.onebot?.connected,source:'QQ协议与账号核验'},",'');
  rewrite(gui,"connected:!!runtime.plugins?.state().connected,source:'AstrBot QQ网关；微信网关单独检查'","connected:!!runtime.wechat?.child?.plugins?.state().connected,source:'微信插件网关'");
  rewrite('src/wechat-runtime.js',"await this.save({executable:client.executable,mode:'foreground'});return this.diagnose();",
    "if(client.executable.toLowerCase()===this.config.executable.toLowerCase()&&this.config.mode==='foreground')return this.state();return this.save({executable:client.executable,mode:'foreground'});");
  rewrite('ui/app.js', "const timer=setInterval(async()=>{if(polling)return;polling=true;try{await refreshState();}catch{notice('本地服务已停止，请重新打开小鱼。',true);}finally{polling=false;}},2500);",
    `let pollNotice;
const timer=setInterval(async()=>{
  if(polling)return;
  polling=true;
  try{
    await refreshState();
    if(pollNotice?.isConnected) $('notice').hidden=true;
    pollNotice=null;
  }catch(error){
    const detail=error?.message||'未知错误';
    const message=error?.name==='TimeoutError'?'读取状态超时，正在重试':
      detail==='Failed to fetch'?'暂时无法访问本地工作台，正在重试':'工作台状态刷新失败：'+detail;
    if(!pollNotice?.isConnected||pollNotice.textContent!==message){
      notice(message,true);pollNotice=$('notice').querySelector('.notice-message');
    }
  }finally{polling=false;}
},2500);`);
  // Existing paint handlers update headerQq by ID. Keep the inert node offscreen.
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'), '\n#headerQq{display:none!important}\n');
  for(const name of ['foreground-sender.ps1','foreground-sender.cs']){
    copy(path.join(source,'integrations','wechat',name),path.join(target,'integrations','wechat',name));
  }
  const sender='integrations/wechat/foreground-sender.cs';
  rewrite(sender,'public class ProbeReport { public bool Ready;', 'public class ProbeReport { public bool LoginWindow; public bool Minimized; public bool Ready;');
  rewrite(sender,'var report=new ProbeReport();report.Input=', 'var report=new ProbeReport();report.LoginWindow=root.Current.ClassName.EndsWith("LoginWindow",StringComparison.Ordinal);report.Minimized=IsIconic(WindowHandle(exe));report.Input=');
  rewrite(sender,'if(candidates.Length!=1)throw', 'if(candidates.Length==0)throw new Exception("FOREGROUND_NO_WINDOW");if(candidates.Length!=1)throw');
  rewrite('integrations/wechat/foreground-sender.cs',
    'var root=OpenChat(exe,name);var handle=WindowHandle(exe);var input=EmptyInput(root,name);',
    'var root=Window(exe);var handle=WindowHandle(exe);if(!IsChat(root,name)||!Activate(handle))throw new Exception("FOREGROUND_TARGET_CHANGED");var input=EmptyInput(root,name);');
  copy(path.join(__dirname,'wechat-setup.js'),path.join(target,'ui/wechat-setup.js'));
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),fs.readFileSync(path.join(__dirname,'wechat-setup.css')));
  rewrite(gui,"if(route==='/api/wechat/detect')", "if(route==='/api/wechat/window-check'){json(200,await hostRuntime.wechat.checkWindow());return;}\n        else if(route==='/api/wechat/detect')");
  rewrite(gui, "else if(route==='/api/wechat/window-check')", "else if(route==='/api/wechat/window-send'){json(200,await hostRuntime.wechat.sendWindowText(body));return;}\n        else if(route==='/api/wechat/window-check')");
  rewrite('src/wechat-runtime.js','  async detect(){',`  async checkWindow(){
    const client=assertClient(await inspectWeChat(this.config.executable));
    const foreground=new ForegroundProcess(root);
    try {
      const result=await foreground.probe(client.executable);
      const info=result.detail;
      const status=info?.LoginWindow?'login':info?.Minimized?'minimized':info?.Input?'input':
        info?.Search?'choose-chat':result.code==='FOREGROUND_NO_WINDOW'?'no-window':
        result.code==='FOREGROUND_WINDOW_AMBIGUOUS'?'multiple-windows':info?'controls-unavailable':'probe-failed';
      return {version:client.version,ready:status==='input',status};
    } finally { foreground.close(); }
  }
  async sendWindowText({recipient,text,confirm}){
    if(confirm!==true || typeof recipient!=='string' || !recipient.trim() || recipient.length>100 ||
       typeof text!=='string' || !text.trim() || text.length>2000)throw Error('请确认当前会话名称和要发送的文字');
    if(this.windowSending)throw Error('正在发送，请勿重复提交');
    this.windowSending=true;
    const foreground=new ForegroundProcess(root);
    try{
      const client=assertClient(await inspectWeChat(this.config.executable));
      const name=recipient.trim();
      const check=await foreground.probe(client.executable,name);
      if(!check.detail?.Input || !check.detail?.VisibleTitleMatches)throw Error('请在微信中打开对应会话；当前标题或输入框无法核验');
      const sent=await foreground.send({executable:client.executable,name,text},async()=>{});
      if(!sent.accepted)throw Error(sent.attempted?'发送结果待核对，请先查看微信会话':'微信未接受此次发送，请检查会话和输入框');
      return {submitted:true};
    }finally{foreground.close();this.windowSending=false;}
  }
  async detect(){`);
};
