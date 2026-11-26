const fs=require('node:fs');
const path=require('node:path');

module.exports=function installDisplay(target) {
  function change(file, replacements) {
    const name=path.join(target,file);
    let src=fs.readFileSync(name,'utf8');
    for(const [pattern,next] of replacements) {
      if(!pattern.test(src))throw Error('工作台显示接口已变化：'+file+' '+pattern);
      src=src.replace(pattern,next);
    }
    fs.writeFileSync(name,src);
  }
  for(const [from,to] of [['display-ui.js','ui/appearance-ui.js'],['display-settings.js','src/appearance.js']]){
    fs.copyFileSync(path.join(__dirname,from),path.join(target,to));
  }
  change('ui/index.html',[[/<html lang="zh-CN"/, '<html lang="zh-CN" data-theme="dark"'],[/name="color-scheme" content="dark light"/,'name="color-scheme" content="dark"'],[/<button id="toggleTheme"[^>]*>[\s\S]*?<\/button>/,'']]);
  change('ui/theme.js',[[/\(\(\)=>\{\s*let theme='dark';[\s\S]*?\r?\n\}\)\(\);\r?\n/,'']]);
  change('ui/app.js',[[/\$\('toggleTheme'\)\.onclick=\(\)=>window\.xyTheme\.toggle\(\);/,'']]);
  change('ui/shell-ui.js',[
    [/  const viewControls=document\.querySelector\('\.appearance-dialog'\);[\s\S]*?viewControls\.querySelector\('label'\)\.before\(themeRow\);\s*\}/,''],
    [/背景与玻璃/,'工作台显示'],
    [/上传自己的背景图，调整磨砂、遮罩和面板透明度。外观保存在本机。/,'调整工作台玻璃材质和动效。'],
    [/调整外观/,'打开显示设置']
  ]);
  change('src/gui.js',[
    [/^[ \t]*if\(route==='\/api\/appearance\/background'\)[^\n]*\n/m,''],
    [/^[ \t]*if\(route==='\/api\/appearance\/upload'\)[^\n]*\n/m,'']
  ]);
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'display.css'),'utf8'));
};
