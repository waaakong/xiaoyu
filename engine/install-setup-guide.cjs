const fs=require('node:fs');
const path=require('node:path');

module.exports=function installSetupGuide({target,rewrite}){
  const ui='ui/app.js',gui='src/gui.js';
  for(const [dir,file] of [['ui','setup-guide.js'],['src','setup-guide-service.js']])
    fs.copyFileSync(path.join(__dirname,file),path.join(target,dir,file));
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),fs.readFileSync(path.join(__dirname,'setup-guide.css')));
  rewrite(gui,"'/app.js':'app.js'","'/app.js':'app.js','/setup-guide.js':'setup-guide.js'");
  rewrite(gui,'import {readMaintenance', "import {readGuide,storeDraft,finishGuide,accountCheck} from './setup-guide-service.js';\nimport {readMaintenance");
  rewrite(gui,"if(route==='/api/maintenance'){",`if(route==='/api/setup-guide'){
        if(url.searchParams.has('check'))await runtime.dependencies.scan();
        json(200,readGuide(hostRuntime.wechat.workspace()));return;
      }
      if(route==='/api/maintenance'){`);
  rewrite(gui,"if(route==='/api/vesper/persona-draft'){",`if(route.startsWith('/api/setup-guide/')){
          accountCheck(runtime,body.account);
          const op=route.slice('/api/setup-guide/'.length);
          if(op==='draft')json(200,storeDraft(runtime,body));
          else if(op==='finish')json(200,finishGuide(runtime,body));
          else if(op==='sync')json(200,await runtime.refreshContacts());
          else if(op==='trial')json(200,await runtime.testReply());
          else throw Error('配置向导操作无效');
          return;
        }
        if(route==='/api/vesper/persona-draft'){`);
  rewrite(ui,'let settings,state,',"import {installSetupGuide} from './setup-guide.js';\nlet settings,state,");
  rewrite(ui,'wizardStep=0,polling=false','polling=false');
  const source=fs.readFileSync(path.join(target,ui),'utf8');
  const first=source.indexOf('function renderWizard(){'),last=source.indexOf("$('quit').onclick",first);
  if(first<0 || last<first || !source.slice(first,last).includes("$('showWizard').onclick"))throw Error('配置向导接口已变化');
  rewrite(ui,source.slice(first,last),`const observeGuide=installSetupGuide({api,afterSave:async()=>{
    await reloadCatalog();settings=await api('settings');if(!dirty)fillSettings();
  }});
`);
  rewrite(ui,"if($('wizard').open)renderWizard();",'');
  rewrite(ui,'if(pollNotice?.isConnected)',"void observeGuide(state);\n    if(pollNotice?.isConnected)");
  rewrite('src/runtime.js',"if(this.engines.closed)throw new Error('所选模型引擎尚未连接');const c=this.configuration(),p={...chatDefaults,...c.defaults};",
    "const c=this.configuration(),p={...chatDefaults,...c.defaults};if(this.engines.forEngine(p.engine,'local-preview').closed)throw new Error('所选模型引擎尚未连接');");
};
