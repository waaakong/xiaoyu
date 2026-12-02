const fs=require('node:fs');
const path=require('node:path');

module.exports=function installModelDirectory({target,rewrite}) {
  const read=file=>fs.readFileSync(path.join(target,file),'utf8');
  const ui='ui/app.js',gui='src/gui.js',engine='src/model-engines.js';
  fs.copyFileSync(path.join(__dirname,'model-directory.js'),path.join(target,'ui/model-directory.js'));
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),fs.readFileSync(path.join(__dirname,'model-directory.css')));
  rewrite(gui,"'/engine-dashboard.js':'engine-dashboard.js'","'/model-directory.js':'model-directory.js','/engine-dashboard.js':'engine-dashboard.js'");
  rewrite(ui,"const $=id=>","import {installModelDirectory} from './model-directory.js';\nconst $=id=>");
  const old=read(ui).match(/^function renderModels\(\).*\r?\n.*\$\('refreshModels'\)\.onclick=.*$/m);
  if(!old) throw Error('模型目录入口已变更');
  rewrite(ui,old[0],`const renderModels=installModelDirectory({
    node,button,api,getModels:()=>catalog.models,getConnections:()=>state?.connections,
    applyModels:(id,models)=>{
      catalog.models=[...catalog.models.filter(m=>(m.engine??'codex')!==id),...models.map(m=>({...m,engine:id}))];
      if(!dirty)fillSettings();
      if(conversation&&!draftDirty&&chatTab==='settings')renderDetail();
    },
    openEngines:()=>document.querySelector('#primaryNavigation [data-page="engines"]').click()
  });`);
  rewrite(ui,"$('refreshModels').disabled=state.busy||state.running;","renderModels();");
  rewrite('ui/index.html','<button id="refreshModels" class="secondary">重新读取目录</button>','');
  const note=read('ui/index.html').match(/(<div id="modelList"[^>]*><\/div>)(<details[\s\S]*?<\/details>)/);
  if(!note) throw Error('模型目录说明已变更');
  rewrite('ui/index.html',note[0],note[1]);

  // Keep the Codex chat fallback while distinguishing undeclared modalities in the directory.
  rewrite('src/codex.js',"inputModalities:m.inputModalities??['text']","inputModalitiesReported:Array.isArray(m.inputModalities),inputModalities:m.inputModalities??['text']");
  const directory="const directory=await this.dsh.request('/models');if(config!==this.config)throw Error('DSH配置已变化，请重新检测');this.dshModels=directory.models??[];this.dshProviderErrors=directory.providerErrors??[];";
  rewrite(engine,directory,'await this.readDshDirectory(config);');
  rewrite(engine,'  async connectDsh(){',`  async readDshDirectory(config=this.config){${directory}return this.dshModels;}
  async connectDsh(){`);
  rewrite(gui,"if(route==='/api/engines/save')",`if(route==='/api/engines/models'){
          if(body.engine==='codex'){
            const client=hostRuntime.codex;
            if(!client||client.closed)throw Error('请先连接 Codex');
            const models=await client.models();
            if(client!==hostRuntime.codex||client.closed)throw Error('Codex 连接已变化，请重新读取');
            hostRuntime.models=models;
            json(200,{models});
          }else if(body.engine==='dsh'){
            if(hostRuntime.engines.dsh.closed)throw Error('请先连接 DSH');
            json(200,{models:await hostRuntime.engines.readDshDirectory()});
          }else throw Error('未知引擎');
        }
        else if(route==='/api/engines/save')`);
};
