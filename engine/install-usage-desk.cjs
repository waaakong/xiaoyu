const fs = require('node:fs');
const path = require('node:path');

module.exports = function installUsageDesk({target, rewrite}) {
  for (const [dir, name] of [['src','usage-records.js'], ['ui','usage-desk.js']]) {
    fs.copyFileSync(path.join(__dirname, name), path.join(target, dir, name));
  }
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'), fs.readFileSync(path.join(__dirname,'usage-desk.css')));
  const gui = 'src/gui.js', ui = 'ui/cognition-ui.js';
  rewrite(gui, "import {readLearningInbox", "import {readUsageRecords} from './usage-records.js';\nimport {readLearningInbox");
  rewrite(gui, "'/app.js':'app.js'", "'/app.js':'app.js','/usage-desk.js':'usage-desk.js'");
  rewrite(gui, "if(route==='/api/learning-inbox'){", "if(route==='/api/usage-records'){json(200,readUsageRecords(runtime.store.db));return;}\n      if(route==='/api/learning-inbox'){");
  rewrite(ui, "import {renderRecallDesk}", "import {installUsageDesk} from './usage-desk.js';\nimport {renderRecallDesk}");
  rewrite(ui, '  const library=installMemoryLibrary', `  const usage=installUsageDesk({target:sections.get('usage'),getCatalog,
    reload:()=>load({targetPage:'usage',isCurrent:()=>!sections.get('usage').hidden})});
  const library=installMemoryLibrary`);
  rewrite(ui, "    if(targetPage==='recall'){", `    if(targetPage==='usage'){
      const rows=await api('usage-records');
      if(n!==seq||!isCurrent())return false;
      page=targetPage;usage(rows);return true;
    }
    if(targetPage==='recall'){`);
  const source = fs.readFileSync(path.join(target,ui),'utf8');
  for (const prefix of ['  function metrics(target){', "    if(page==='usage'){"]) {
    const line = source.split(/\r?\n/).find(line=>line.startsWith(prefix));
    if (!line) throw Error('运行与用量页面接口已变化');
    rewrite(ui, line, '');
  }
};
