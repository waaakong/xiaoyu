// Assemble from the local Xiaoyu checkout, without copying its user profile or credentials.
const fs=require('node:fs');
const path=require('node:path');
const project=path.resolve(__dirname,'..'),source=path.resolve(project,'../../codex-qq-companion');
const target=path.join(project,'engine-build');
function copy(from,to){fs.mkdirSync(path.dirname(to),{recursive:true});fs.cpSync(from,to,{recursive:true,filter:file=>!file.split(path.sep).some(s=>s==='__pycache__'||s==='.git'||s==='node_modules')});}
function rewrite(file,before,after){
 const p=path.join(target,file),text=fs.readFileSync(p,'utf8');
 if(!text.includes(before))throw new Error('小鱼源码接口已变更：'+file);
 fs.writeFileSync(p,text.replace(before,after));
}
for(const dir of ['src','ui','integrations/dsh','integrations/qzone'])copy(path.join(source,dir),path.join(target,dir));
copy(path.join(__dirname,'chat-video-extract.py'),path.join(target,'scripts/chat-video-extract.py'));
copy(path.join(source,'integrations/wechat/moments-ui.ps1'),path.join(target,'integrations/wechat/moments-ui.ps1'));
for(const name of ['memory-embedding-worker.py','voice-silk.py','prepare-memory-semantic.py'])copy(path.join(source,'scripts',name),path.join(target,'scripts',name));
copy(path.join(source,'package.json'),path.join(target,'package.json'));
copy(path.join(source,'release-notes.json'),path.join(target,'release-notes.json'));
fs.cpSync(path.join(source,'build/backend/vendor-modules'),path.join(target,'vendor-modules'),{recursive:true});
const dshModules=path.join(target,'integrations/dsh/node_modules');
const cachedDsh=path.join(source,'integrations/dsh/node_modules');
if(fs.existsSync(path.join(cachedDsh,'@deepseek-ai/dsh-llm/package.json'))){
  fs.cpSync(cachedDsh,dshModules,{recursive:true,filter:f=>path.basename(f)!=='.bin'});
}else{
  require('node:child_process').execSync('npm ci --ignore-scripts --no-audit --no-fund',{cwd:path.dirname(dshModules),stdio:'inherit'});
}
fs.writeFileSync(path.join(target,'persona.md'),'');
fs.mkdirSync(path.join(target,'personas'),{recursive:true});
copy(path.join(__dirname,'speech-worker.py'),path.join(target,'scripts/speech-worker.py'));
rewrite('src/runtime.js',"name:'小鱼',category:'默认'","name:'伊蕾希娅',category:''");
rewrite('src/runtime.js',"seedPersonas(this.store,path.join(root,'personas'));","if(!this.store.persona('campus'))this.store.savePersona({id:'campus',name:'伊蕾希娅',category:'',text:''});");
rewrite('src/runtime.js','  savePersona(p){',"  savePersona(p){\n    if(!['default','campus'].includes(p?.id))throw Error('仅支持编辑两个固定人格');\n    p={...p,category:''};");
rewrite('src/runtime.js','deletePersona(id){',"deletePersona(id){if(['default','campus'].includes(id))throw Error('固定人格不可删除');");
rewrite('src/runtime.js',"category:p.category.trim()||'未分类'","category:''");
rewrite('src/setup.js',"port:11339","port:11439");
rewrite('src/setup.js',"['小鱼','大肥鱼']","['伊蕾希娅']");
rewrite('src/config.js',"['小鱼','大肥鱼']","['伊蕾希娅']");
rewrite('src/gui.js',"frame-ancestors 'none'","frame-ancestors vesper://app");
rewrite('src/gui.js',"style-src 'self';","style-src 'self' 'unsafe-inline';");
rewrite('src/gui.js','const uiSnapshot=snapshotUi(', "files['/vesper-host.js']='vesper-host.js';files['/vesper-station.css']='vesper-station.css';\n  const uiSnapshot=snapshotUi(");
rewrite('src/gui.js',"if(req.method==='GET'){",fs.readFileSync(path.join(__dirname,'service-routes.txt'),'utf8')+"\n        if(req.method==='GET'){");
rewrite('src/gui.js',"result=body.cookies?await q.bind(body.cookies):await q.autoBind();","{if(!body.cookies)throw Error('请使用本人授权的空间会话连接');result=await q.bind(body.cookies);}");
rewrite('src/gui.js',"if(process.send)process.send({type:'ready',url:gui.url});","if(process.send){process.once('disconnect',()=>gui.close());process.send({type:'ready',url:gui.url});}");
rewrite('ui/app.js',"{name:'category',label:'分类',value:p?.category??'陪伴',max:40},","");
rewrite('ui/shell-ui.js',"const picker=nav.querySelector('label select');","const picker=domain.querySelector('select');");
rewrite('ui/index.html','</head>','<link rel="stylesheet" href="/vesper-station.css"></head>');
rewrite('ui/index.html','</body>','<script src="/vesper-host.js"></script></body>');
for(const name of ['vesper-host.js','vesper-station.css'])copy(path.join(__dirname,name),path.join(target,'ui',name));

const sticker = fs.readFileSync(path.join(project,'web/media/stickers/06.webp')).toString('base64');
fs.appendFileSync(path.join(target,'ui/vesper-station.css'), '\n:root{--watch-portrait:url("data:image/webp;base64,' + sticker + '")}\n');

// Keep the native persona catalog/editor and share the two records with the notebook.
rewrite('src/gui.js', "json(200,runtime.savePersona(body))", "json(200,hostRuntime.savePersona(body))");
rewrite('ui/app.js', "node('span','category',p.category)", "node('span','category',p.id==='campus'?'校园版':'原版')");
rewrite('ui/app.js', "await api('personas/save',{...data,id:p?.id});", "const saved=await api('personas/save',{...data,id:p?.id});parent.postMessage({type:'persona-saved',id:saved.id,name:saved.name,text:saved.text},'vesper://app');");
fs.appendFileSync(path.join(target,'ui','app.js'), `\nwindow.addEventListener('message',event=>{if(event.origin==='vesper://app'&&event.source===parent&&event.data?.type==='refresh-personas')reloadCatalog().then(()=>{if(!dirty)fillSettings()}).catch(error=>notice(error.message,true));});\n`);
rewrite('ui/index.html','随小鱼启动全部已配置服务','随观测台启动已配置服务');
rewrite('ui/index.html','打开小鱼自动启动','打开观测台自动启动');
rewrite('ui/services.js','下次打开小鱼','下次打开观测台');
const pack=path.join(target,'vesper-stickers');
copy(path.join(project,'web/media/stickers'),pack);
const catalog=fs.readFileSync(path.join(project,'web/observatory-assets/collection-data.js'),'utf8');
const rows=JSON.parse(catalog.slice(catalog.indexOf('['),catalog.indexOf('];')+1));
fs.writeFileSync(path.join(pack,'catalog.json'),JSON.stringify(rows.map(({id,name,group})=>({id,name,group}))));
rewrite('src/gui.js','  const server=http.createServer(',fs.readFileSync(path.join(__dirname,'catalog-seed.txt'),'utf8')+'\n  const server=http.createServer(');
for(const name of ['dependencies.js','services.js','integrations.js']){
 const targetFile=path.join(target,'ui',name);
 const js=fs.readFileSync(targetFile,'utf8').replaceAll('if(!window.desktop?.native)return;','if(!window.vesperPanels)return;').replaceAll('window.desktop.openDependencyPage','window.vesperPanels.openDependencyPage').replaceAll('window.desktop.openServiceDashboard','window.vesperPanels.openServiceDashboard').replaceAll('window.desktop.openPluginDashboard','window.vesperPanels.openPluginDashboard');
 fs.writeFileSync(targetFile,js);
}

rewrite("src/chat-video.js","output:dir,...range,audio","output:dir,...range,audio,inlineAudio:true");
rewrite("src/chat-video.js","if(audio&&result.audio)","if(audio&&(result.audioBase64||result.audio))");
rewrite("src/chat-video.js","fs.readFileSync(result.audio)","result.audioBase64?Buffer.from(result.audioBase64,\"base64\"):fs.readFileSync(result.audio)");

// Observatory platform selection and account-independent navigation.
rewrite("ui/theme.js","","if(!['qq','wechat'].includes(sessionStorage.getItem('xyPlatform')))sessionStorage.setItem('xyPlatform','wechat');\n");
rewrite("ui/platforms-ui.js","if(select.value==='wechat'){const w=await api('wechat');if(!w.config.account){select.value=active;const opened=await showPage('wechatConnection',ctx=>render('wechatConnection',ctx));notice('微信空间待接入，核验账号后可查看聊天数据。');return opened?'setup':'failed';}}","");
rewrite("ui/shell-ui.js","  const header=main.querySelector('header')","  nav.addEventListener('click',event=>{\n    const id=event.target.closest('button[data-page]')?.dataset.page;\n    if((id==='integrations' && platform!=='qq') || (id==='wechatConnection' && platform!=='wechat')){\n      event.preventDefault();event.stopImmediatePropagation();void open(id);\n    }\n  },true);\n  const header=main.querySelector('header')");
rewrite("src/wechat-runtime.js","  context(){","  workspace(){if(!this.child)this.child=new WeChatRuntime(this);return this.child;}\n  context(){");
rewrite("src/gui.js","runtime=hostRuntime.wechat.context();","runtime=req.method==='GET'?hostRuntime.wechat.workspace():hostRuntime.wechat.context();");
rewrite("ui/app.js","/^(services|plugins|integrations)","/^(services|integrations)");

// Install alongside the original desktop bridge, with its own listener and plugin ID.
rewrite("src/model-engines.js","url:'http://127.0.0.1:11340'","url:'http://127.0.0.1:11440'");
rewrite("src/dsh-install.js","id:'xiaoyu-dsh-bridge'","id:'vesper-eclipse-dsh-bridge'");
rewrite("integrations/dsh/index.mjs","export const name='xiaoyu-dsh-bridge'","export const name='vesper-eclipse-dsh-bridge'");
rewrite("integrations/dsh/package.json","xiaoyu-dsh-bridge","vesper-eclipse-dsh-bridge");
rewrite("integrations/dsh/package-lock.json","xiaoyu-dsh-bridge","vesper-eclipse-dsh-bridge");
rewrite('integrations/dsh/package-lock.json','xiaoyu-dsh-bridge','vesper-eclipse-dsh-bridge');
fs.writeFileSync(path.join(target,'integrations/dsh/cordis.patch.yml'),'[]\n');

// Machine-wide prerequisites and model discovery also work before a chat account is bound.
copy(path.join(__dirname,'installed-clients.js'),path.join(target,'src/installed-clients.js'));
rewrite('src/gui.js',"route!=='/api/connections'","route!=='/api/connections'&&route!=='/api/dependencies'&&!route.startsWith('/api/dependencies/')");
rewrite('src/gui.js',"runtime=req.method==='GET'?hostRuntime.wechat.workspace()","runtime=(req.method==='GET'||route==='/api/connect')?hostRuntime.wechat.workspace()");
rewrite('src/wechat-runtime.js','this.manager=manager;this.dir=dir;','this.manager=manager;this.dependencies=manager.parent.dependencies;this.dir=dir;');
rewrite('src/wechat-runtime.js',"import {assertClient,detectWeChatClients,nativeProfile}","import {installedPath} from './installed-clients.js';\nimport {assertClient,detectWeChatClients,nativeProfile}");
rewrite('src/wechat-runtime.js',"'C:/Program Files/Tencent/Weixin/Weixin.exe'","installedPath('wechat')");
for(const key of ['mentionNames','wakeWords'])rewrite('src/wechat-runtime.js',key+":['小鱼','知夏','大肥鱼']",key+":['伊蕾希娅']");
rewrite('src/dsh-install.js',"export function detectDsh(){const p=path.join(process.env.LOCALAPPDATA??'','Programs','DeepSeek Harness','DeepSeek Harness.exe');return fs.existsSync(p)?p:'';}","import {findInstalledClient} from './installed-clients.js';\nexport const detectDsh=()=>findInstalledClient('dsh');");
rewrite('src/dsh-install.js','export function openDsh','export async function openDsh');
for(let i=0;i<2;i++)rewrite('src/dsh-install.js','||detectDsh()','||await detectDsh()');
rewrite('src/gui.js','detectedDsh:detectDsh()','detectedDsh:await detectDsh()');
rewrite('src/gui.js','json(200,openDsh(','json(200,await openDsh(');
rewrite('src/dependencies.js',"const GROUPS=","import {findInstalledClient} from './installed-clients.js';\nconst GROUPS=");
rewrite('src/dependencies.js',"ACTIONS={python:","ACTIONS={wechat:'page:wechatConnection',dsh:'page:models',python:");
rewrite('src/dependencies.js',"webview2:'runtime',dotnet:'runtime',python:'runtime',astrbot:'runtime'","wechat:'chat',dsh:'chat',python:'optional',astrbot:'optional'");
rewrite('src/dependencies.js',"system.qq=[process.env.ProgramW6432,process.env.ProgramFiles,'C:/Program Files'].filter(Boolean).some(dir=>exists(path.join(dir,'Tencent','QQNT','QQ.exe'))||exists(path.join(dir,'Tencent','QQ','QQ.exe')));","[system.qq,system.wechat,system.dsh]=await Promise.all(['qq','wechat','dsh'].map(findInstalledClient));");
rewrite('src/dependencies.js',"add('webview2','WebView2 Runtime',!!system.webview,system.webview?'桌面运行时已检测到':'缺少时可通过启动器下载微软安装器',system.webview??'',true);","add('wechat','微信桌面版',!!system.wechat,'安装后打开微信接入页，检测客户端并核对登录账号');");
rewrite('src/dependencies.js',"add('dotnet','.NET Framework 4.8',system.dotnet===true,'桌面启动器所需的Windows运行环境','',true);","add('dsh','DeepSeek Harness',!!system.dsh,'在模型页导入本机插件，重启 DSH 后检测模型连接');");
rewrite('src/dependencies.js',"'基础依赖将在小鱼数据目录内准备',managed?.python??'',true","'AstrBot 与空间媒体组件使用独立 Python 环境',managed?.python??''");
rewrite('src/dependencies.js',"env?.astrbot??'',true","env?.astrbot??''");
rewrite('src/runtime.js',"return {snowluma:!!detected.suggested.snowlumaPath","return {voice:this.voice?.state().configured===true,snowluma:!!detected.suggested.snowlumaPath");
rewrite('src/dependencies.js',"add('voice','Breeze 官方语音',true,","add('voice','Breeze 官方语音配置',!!external.voice,");
rewrite('ui/app.js',"必需环境会在小鱼自己的数据目录内准备，不覆盖已有登录与配置；Python 与 AstrBot 可以自动安装，QQ、微信和模型仍走各自官方登录。","观测台自带桌面运行环境。使用插件时可在「环境与依赖」安装 Python 和 AstrBot。QQ、微信和模型请在各自的应用登录。");
rewrite('ui/app.js',"notice('开始准备本机环境；已有环境与登录会保留。');await dependencyUi.prepareBasic();await refreshState();await dependencyUi.refresh();","await dependencyUi.refresh();await refreshState();");
rewrite('ui/app.js',"missingDependencies.length?'自动准备必需环境':'重新校验必需环境'","'重新检测本机环境'");
rewrite('ui/app.js',"prep.disabled=!dependencySummary||state?.dependencies?.job?.state==='running'","prep.disabled=state?.dependencies?.job?.state==='running'");
rewrite('ui/dependencies.js',"missing.length?'补齐必需环境':'校验必需环境'","'重新检测运行环境'");
rewrite('ui/dependencies.js',"prep.onclick=()=>run(prep,async()=>{await prepareBasic();await refresh();});","prep.onclick=()=>run(prep,refresh);");
rewrite('ui/dependencies.js',"busy?'正在准备…':'补齐必需环境'","busy?'正在准备…':'准备 Python 与 AstrBot'");
rewrite('ui/dependencies.js',"notice(missing?'开始补齐本机必需环境；已有环境与登录会保留。':'开始校验并修复本机必需环境；已有环境与登录会保留。')","notice('正在准备插件所需的 Python 与 AstrBot。')");
for(const prefix of ["const images=","const m=","json(200,","json(200,await "]) {
  const property=prefix==="json(200,"?"comments.dashboard":prefix==="json(200,await "?"dashboard":"";
  const before=prefix+"hostRuntime.wechat.context().moments"+(property?"."+property:"");
  rewrite('src/gui.js',before,before.replace('.context()', '.workspace()'));
}
rewrite('src/gui.js',"process.send?.({type:'closed'})","if(process.connected)process.send({type:'closed'},()=>{})");

// Reuse the pinned, signed-by-digest installer on machines with intermittent downloads.
const uvArchive='uv-0.13.7.zip';
const bundledUv=path.join(__dirname,'prerequisites',uvArchive);
const uvHash=require('node:crypto').createHash('sha256').update(fs.readFileSync(bundledUv)).digest('hex');
if(!fs.readFileSync(path.join(target,'src/dependency-catalog.js'),'utf8').includes(uvHash))throw Error('打包的 uv 与依赖目录校验值不匹配');
copy(bundledUv,path.join(target,'prerequisites',uvArchive));
for(const file of ['LICENSE-MIT.txt','LICENSE-APACHE.txt'])copy(path.join(__dirname,'prerequisites',file),path.join(target,'prerequisites',file));
rewrite('src/dependencies.js','await downloadVerified(asset,archive,',`const bundled=path.join(this.project,'prerequisites','uv-'+asset.version+'.zip');
      if(exists(bundled)&&!exists(archive))fs.copyFileSync(bundled,archive);
      await downloadVerified(asset,archive,`);
rewrite('src/speech-install.js','await downloadVerified(UV,archive,',`const bundled=path.join(center.project,'prerequisites','uv-'+UV.version+'.zip');
  if(fs.existsSync(bundled)&&!fs.existsSync(archive))fs.copyFileSync(bundled,archive);
  await downloadVerified(UV,archive,`);

const fixedMemoryFile=path.join(target,'src/fixed-memory.js');
const fixedMemorySource=fs.readFileSync(fixedMemoryFile,'utf8');
const resetIndex=fixedMemorySource.indexOf('export function resetAllMemory(');
if(resetIndex<0)throw Error('固定记忆重置接口已变更');
fs.writeFileSync(fixedMemoryFile,fs.readFileSync(path.join(__dirname,'fixed-preferences.js'),'utf8')+'\n'+fixedMemorySource.slice(resetIndex));
rewrite('src/persona-refresh.js','本机绑定的WaaaKong','本机已绑定本人');
rewrite('src/persona-social.js','与WaaaKong竞争关系','与已绑定本人竞争关系');

require('./wechat-only.cjs')({target,rewrite,copy,source});
require('./install-asset-desk.cjs')(target);

require('./install-display.cjs')(target);

require('./install-social-desk.cjs')(target);
require('./install-persona-archive.cjs')(target);
require('./install-life-dial.cjs')(target);
require('./install-emotion-window.cjs')(target);
require('./install-video-desk.cjs')(target);
require('./install-memory-overview.cjs')(target);
rewrite('src/gui.js',"'memory-star-map.css','star-map-canvas.js'","'memory-star-map.css','star-map-canvas.js','memory-overview.js'");
require('./install-memory-library.cjs')(target);
require('./install-people-dossier.cjs')(target);
require('./install-note-shelf.cjs')(target);
require('./install-knowledge-shelf.cjs')({target,rewrite});
require('./install-continuity-desk.cjs')({target,rewrite});
require('./install-learning-inbox.cjs')({target,rewrite});
require('./install-archive-desk.cjs')({target,rewrite});
copy(path.join(__dirname,'engine-desk.js'),path.join(target,'ui/engine-dashboard.js'));
fs.appendFileSync(path.join(target,'ui/vesper-station.css'),fs.readFileSync(path.join(__dirname,'engine-desk.css')));
require('./remove-chat-plugins.cjs')(target);
require('./install-model-directory.cjs')({target,rewrite});
require('./install-environment-desk.cjs')({target,rewrite});
require('./install-space-preferences.cjs')({target,rewrite});
require('./install-web-desk.cjs')({target,rewrite});
require('./install-voice-studio.cjs')({target,rewrite});
require('./install-recall-desk.cjs')({target,rewrite});
require('./install-usage-desk.cjs')({target,rewrite});
require('./install-maintenance-desk.cjs')({target,rewrite});
require('./install-setup-guide.cjs')({target,rewrite});
require('./install-moment-journal.cjs')({target,rewrite});
rewrite('ui/theme.js',"let completed=false,failed=false,stage=", "const boot=(phase,stage)=>parent.postMessage({type:'station-boot',phase,stage},'vesper://app');boot('start');let completed=false,failed=false,stage=");
rewrite('ui/theme.js','if(!busy())return;failed=true;', "if(!busy())return;boot('failed',stage);failed=true;");
rewrite('ui/theme.js','if(!failed)stage=String(value).slice(0,80);', "if(!failed){stage=String(value).slice(0,80);boot('stage',stage);}");
rewrite('ui/theme.js','complete(){completed=true;', "complete(){boot('content');completed=true;");
rewrite('ui/theme.js',"boot('start');let completed=", "if(parent!==window)document.documentElement.classList.add('station-embedded');boot('start');let completed=");
