const fs = require('node:fs');
const path = require('node:path');

module.exports = function installPersonaArchive(target) {
  function update(name, pattern, replacement) {
    const file = path.join(target,name);
    const source = fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
    if (!source.match(pattern)) throw Error('找不到人格档案接入点 '+name);
    fs.writeFileSync(file,source.replace(pattern,()=>replacement));
  }
  for (const file of ['persona-archive.js','persona-archive.css']) fs.copyFileSync(path.join(__dirname,file),path.join(target,'ui',file));
  fs.copyFileSync(path.join(__dirname,'persona-archive-route.js'),path.join(target,'src/persona-archive-route.js'));
  for (const file of ['persona-0.webp','persona-1.webp']) fs.copyFileSync(path.join(__dirname,'../web/media',file),path.join(target,'ui',file));
  update('src/gui.js',/^import /,"import {readPersonaArchive,savePersonaDraft} from './persona-archive-route.js';\nimport ");
  update('src/gui.js',/  const uiSnapshot=/,"  for (const file of ['persona-archive.js','persona-archive.css','persona-0.webp','persona-1.webp']) files['/'+file]=file;\n  const uiSnapshot=");
  update('src/gui.js',/route\.endsWith\('\.svg'\)\?'image\/svg\+xml'/,"route.endsWith('.webp')?'image/webp':route.endsWith('.svg')?'image/svg+xml'");
  update('src/gui.js',/if\(route==='\/api\/vesper\/personas' && req.method==='GET'\)\{/,[
    "if(route==='/api/vesper/persona-archive' && req.method==='GET'){json(200,readPersonaArchive(hostRuntime,url.searchParams.get('id')));return;}",
    "if(route==='/api/vesper/personas' && req.method==='GET'){"
  ].join('\n'));
  update('src/gui.js',/const body=raw\?JSON.parse\(raw\):\{\};/,"const body=raw?JSON.parse(raw):{};\n        if(route==='/api/vesper/persona-draft'){json(200,savePersonaDraft(hostRuntime,body));return;}");
  update('ui/index.html',/<section id="personas"[\s\S]*?<\/section>/,[
    '<section id="personas" class="page" hidden><h1>人格与角色</h1>',
    '<div class="persona-selectors" role="group" aria-label="选择要查看的档案"></div>',
    '<article class="persona-record" aria-label="所选人格的基础设定"></article>',
    '<div class="persona-history"></div></section>'
  ].join('\n'));
  update('ui/index.html',/<\/head>/,'<link rel="stylesheet" href="/persona-archive.css"></head>');
  update('ui/app.js',/^import /,"import {installPersonaArchive} from './persona-archive.js';\nimport ");
  update('ui/app.js',/function renderPersonas\(\)[\s\S]*?(?=function download\()/,
    "const renderPersonas=installPersonaArchive({section:$('personas'),node,button,edit,viewText,api,getCatalog:()=>catalog,download,notice,refreshCatalog:async()=>{await reloadCatalog();if(!dirty)fillSettings();}});\n");
  update('ui/cognition-ui.js',/  function renderPersona\(\)[\s\S]*?(?=  function continuityEditor)/,'');
  update('ui/cognition-ui.js',/render\(\);renderPersona\(\);/,'render();');
  update('ui/cognition-ui.js',/window.addEventListener\('personas-rendered',load\);document.querySelector\('\[data-page=personas\]'\).addEventListener\('click',load\);return \{load\};/,'return {load};');
};
