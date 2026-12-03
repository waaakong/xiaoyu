const fs = require('node:fs');
const path = require('node:path');

module.exports = function installMaintenanceDesk({target,rewrite}) {
  const gui = 'src/gui.js', ui = 'ui/cognition-ui.js';
  for (const [dir,name] of [['src','maintenance-records.js'],['ui','maintenance-desk.js']])
    fs.copyFileSync(path.join(__dirname,name),path.join(target,dir,name));
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),fs.readFileSync(path.join(__dirname,'maintenance-desk.css')));
  rewrite(gui,"import {readUsageRecords}", "import {readMaintenance,checkSpace,archivedNote,exportSelection} from './maintenance-records.js';\nimport {readUsageRecords}");
  rewrite(gui,"'/app.js':'app.js'","'/app.js':'app.js','/maintenance-desk.js':'maintenance-desk.js'");
  rewrite(gui,"if(route==='/api/usage-records'){",`if(route==='/api/maintenance'){json(200,readMaintenance(runtime));return;}
      if(route==='/api/maintenance/note'||route==='/api/maintenance/export'){
        checkSpace(runtime,url.searchParams.get('account'));
        json(200,route.endsWith('/note')?archivedNote(runtime,url.searchParams.get('id')):exportSelection(runtime,url.searchParams.get('scope')||'',url.searchParams.get('personaId')||''));
        return;
      }
      if(route==='/api/usage-records'){`);
  rewrite(gui,"if(route==='/api/cognition'){const scope=", "if(route==='/api/cognition'){if(url.searchParams.has('maintenanceAccount'))checkSpace(runtime,url.searchParams.get('maintenanceAccount'));const scope=");
  rewrite(gui,"if(route==='/api/vesper/persona-draft'){",`if(body.maintenanceAccount!==undefined && ['/api/cognition/backup','/api/cognition/note/archive','/api/memory/maintain'].includes(route)){
          checkSpace(runtime,body.maintenanceAccount);
          if(route==='/api/cognition/note/archive' && body.restore===true)archivedNote(runtime,body.id);
        }
        if(route==='/api/vesper/persona-draft'){`);
  rewrite(gui,"else if(route==='/api/memory/maintain')json(200,runtime.memoryMaintain());",`else if(route==='/api/memory/maintain'){
          const result=runtime.memoryMaintain();
          if(body.maintenanceAccount!==undefined)runtime.store.cognition.audit('index.maintain','',result);
          json(200,result);
        }`);
  rewrite(ui,'import {installUsageDesk}',"import {installMaintenanceDesk} from './maintenance-desk.js';\nimport {installUsageDesk}");
  rewrite(ui,'  const usage=installUsageDesk',`  const maintenance=installMaintenanceDesk({target:sections.get('maintenance'),api,getCatalog,notice,
    reload:()=>load({targetPage:'maintenance',isCurrent:()=>!sections.get('maintenance').hidden})});
  const usage=installUsageDesk`);
  rewrite(ui,"    if(targetPage==='usage'){",`    if(targetPage==='maintenance'){
      const rows=await api('maintenance');
      if(n!==seq||!isCurrent())return false;
      page=targetPage;maintenance(rows);return true;
    }
    if(targetPage==='usage'){`);
  const line = fs.readFileSync(path.join(target,ui),'utf8').split(/\r?\n/).find(line=>line.startsWith("    if(page==='maintenance'){"));
  if (!line) throw Error('备份与维护页面接口已变更');
  rewrite(ui,line,'');
};
