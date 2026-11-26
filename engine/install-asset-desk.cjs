const fs = require('node:fs');
const path = require('node:path');

module.exports = function installAssetDesk(target) {
  const file = name => path.join(target,name);
  function patch(name, transform) {
    let content = fs.readFileSync(file(name),'utf8').replaceAll('\r\n','\n');
    const replace = (before,after) => {
      if (!content.includes(before)) throw Error('素材工作台接口已变更：'+name+' '+before.slice(0,60));
      content = content.replace(before,()=>after);
    };
    transform(replace,content);
    fs.writeFileSync(file(name),content);
  }
  patch('src/gui.js',replace=>{
    replace("if(route==='/api/catalog'){json(200,{contacts:", "if(route==='/api/catalog'){const albumAssetIds=await prepareAlbum(runtime);json(200,{albumAssetIds,contacts:");
    replace("else if(route==='/api/assets/import')", "else if(route==='/api/assets/restore-album'){if(typeof body.id!=='string'||!/^\\d{2}$/.test(body.id))throw Error('未知表情编号');const ids=await prepareAlbum(runtime,body.id);json(200,{id:ids[body.id]});}\n        else if(route==='/api/assets/import')");
  });
  patch('ui/meme-learning-ui.js',replace=>{
    replace('notice,catalog,reload})','notice,catalog,reload,onRendered})');
    replace('root.append(history);','root.append(history);onRendered?.();');
  });
  patch('ui/app.js',replace=>{
    replace('const memeUi=createMemeUI({$,api,','const memeUi=createMemeUI({$,api,openAssets:()=>showPage(\'assets\'),');
  });
  patch('ui/memes.js',(replace,source)=>{
    replace("const card=node('article','library-card');const toggle=node('input');","const card=node('article','library-card');card.dataset.libraryId=l.id;const toggle=node('input');");
    replace('createMemeLearningUI({$,api,node,button,run,notice,catalog,reload})','createMemeLearningUI({$,api,node,button,run,notice,catalog,reload,onRendered:()=>desk.attachLearning()})');
    replace('createMemeUI({$,api,','createMemeUI({$,api,openAssets,');
    replace('const previews=new Map(),completed=new Set();let generation=0,limit=60,marketVisible=false;', 'const completed=new Set();let limit=60,marketVisible=false;\n  const desk=createAssetDesk({$,node,button,catalog,fetcher,api,reload,notice,actionsForAsset,openAssets});');
    replace("const turn=++generation,c=catalog(),target=$('assetList');", "");
    replace("$('libraryFilter').value=l.id;limit=60;await render();},'quiet'),button('编辑'", "desk.viewLibrary(l.id);},'quiet'),button('编辑'");
    replace("    const query=$('assetSearch')", "    drawGrid();\n  }\n  function drawGrid(){\n    const c=catalog();\n    const query=$('assetSearch')");
    const start=source.indexOf('    const visible=all.slice(0,limit)');
    const actions=source.indexOf("const actions=node('div','actions');actions.append(button('编辑',async()=>edit('编辑素材'",start);
    const endActions=source.indexOf(';card.append(actions);target.append(card);',actions);
    const end=source.indexOf('  function jobs(',endActions);
    if(start<0||actions<start||endActions<actions||end<endActions)throw Error('无法定位素材操作');
    replace(source.slice(start,end),"    desk.renderGrid(all,limit,()=>{limit+=60;drawGrid()});\n  }\n  function actionsForAsset(a,libraryInfo){\n    "+source.slice(actions,endActions)+";\n    return actions;\n  }\n");
    replace("limit=60;render().catch(e=>notice(e.message,true));};$('libraryFilter').onchange=$('moodFilter').onchange=()=>{limit=60;render().catch(e=>notice(e.message,true));", "limit=60;drawGrid();};$('libraryFilter').onchange=$('moodFilter').onchange=()=>{limit=60;drawGrid();");
  });
  fs.appendFileSync(file('ui/memes.js'),'\n'+fs.readFileSync(path.join(__dirname,'asset-desk.js'),'utf8'));
  fs.appendFileSync(file('ui/vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'asset-desk.css'),'utf8'));
};
