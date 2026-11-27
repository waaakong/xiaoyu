const fs = require('node:fs');
const path = require('node:path');

module.exports = function installLifeDial(target) {
  const file = path.join(target,'ui/life-ui.js');
  let code = fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
  const start = code.indexOf('  function lifeSettings(');
  const end = code.indexOf('  function videoSettings(',start);
  if(start<0 || end<0) throw Error('未找到生活节律页面的原始渲染函数');
  // Leave the video page, navigation guards and API polling in the upstream module.
  const dial = fs.readFileSync(path.join(__dirname,'life-dial.js'),'utf8');
  code = code.slice(0,start)+"  const dial=installLifeDial({life,node,button,edit,notice,viewText,getCatalog,api,refresh,label});\n"+code.slice(end)+'\n'+dial;
  function replace(from,to) {
    if(!code.includes(from)) throw Error('生活节律接入点已变化 '+from);
    code=code.replace(from,()=>to);
  }
  replace("const signature=JSON.stringify(d);","const signature=JSON.stringify(id==='life'?[d,getCatalog().contacts.account,getCatalog().contacts.items.map(c=>[c.scope,c.name,c.peer,c.policy.enabled,c.policy.personaId]),getCatalog().personas.map(p=>[p.id,p.name])]:d);");
  replace("(id==='life'?renderLife:renderVideo)(d)","(id==='life'?dial.render:renderVideo)(d)");
  replace("const timer=setInterval(()=>{if(document.hidden", "const timer=setInterval(()=>{if(!document.hidden&&!life.hidden)dial.tick();if(document.hidden");
  fs.writeFileSync(file,code);
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'life-dial.css'),'utf8'));
};
