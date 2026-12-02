const fs = require('node:fs');
const path = require('node:path');

module.exports = function installWebDesk({target, rewrite}) {
  const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
  const html = fs.readFileSync(path.join(target, 'ui/index.html'), 'utf8');
  const section = html.match(/<section id="web"\s[^>]*>[\s\S]*?<\/section>/);
  if (!section) throw Error('找不到联网搜索页面');
  rewrite('ui/index.html', section[0], read('web-desk.html').trim());
  rewrite('ui/workspace-copy.js', '使用所选引擎的搜索与网页读取能力，按聊天开启。', '在工作台检验默认引擎的联网能力。聊天中的联网权限在各聊天设置中单独开启。');
  fs.copyFileSync(path.join(__dirname, 'web-desk.js'), path.join(target, 'ui/web.js'));
  fs.appendFileSync(path.join(target, 'ui/vesper-station.css'), read('web-desk.css'));
  rewrite('ui/app.js', 'webUi.paint(state.web)', "webUi.paint(state.web, state.connections?.wechat, state.maintenance)");

  const runtime = 'src/runtime.js';
  rewrite(runtime, '  async webDiagnostic(', `  webDiagnosticTarget(){
    const c=this.configuration(), engine=this.engines.selected(c.defaults?.engine);
    const model=c.defaults?.model??(c.defaults?.engine==='dsh'?undefined:c.model);
    return {engine,model:model??(engine==='dsh'?this.engines.config.model:null),connected:!this.engines.forEngine(engine).closed};
  }
  async webDiagnostic(`);
  rewrite(runtime, 'web:{provider:\'native\',operations:', "web:{target:this.webDiagnosticTarget(),provider:'native',operations:");
  rewrite(runtime, 'if(this.engines.forEngine(this.configuration().defaults?.engine).closed)', 'const target=this.webDiagnosticTarget();if(!target.connected)');
  rewrite(runtime, "const c=this.configuration(),selected=model??c.defaults?.model??(c.defaults?.engine==='dsh'?undefined:c.model),start=Date.now();try{const result=await this.engines.chat({engine:c.defaults?.engine,", 'const selected=model??target.model,start=Date.now();try{const result=await this.engines.chat({engine:target.engine,');
  rewrite(runtime, 'web:result.web,totalMs:', 'web:result.web,engine:target.engine,totalMs:');
};
