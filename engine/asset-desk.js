// The workstation reuses the platform's catalog, permission checks and edit dialogs.
function createAssetDesk({$, node, button, catalog, fetcher, api, reload, notice, actionsForAsset, openAssets}) {
  const page = $('assets');
  const tabs = node('div','asset-tabs');
  const tools = page.querySelector('.meme-toolbar');
  const filters = page.querySelector('.meme-filters');
  const library = $('libraryList');
  const jobs = $('packJobs');
  const usage = page.querySelector('details.note');
  const panels = {};
  let ready = false;
  let owner = null;
  const tiles = new Map();
  const tabsById = new Map();
  function control(label, click, cls) {
    const b=node('button',cls,label);
    b.type='button';
    b.onclick=click;
    return b;
  }
  const post = (type,id) => parent.postMessage({type,id},'vesper://app');
  const clear = () => {
    for (const [img,item] of tiles) {
      if (img.isConnected && img.classList.contains('asset-shelf-cover')) continue;
      if (item.url) URL.revokeObjectURL(item.url);
      observer.unobserve(img);
      tiles.delete(img);
    }
  };
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      observer.unobserve(entry.target);
      void loadImage(entry.target);
    }
  },{rootMargin:'180px'});
  async function loadImage(img) {
    const item = tiles.get(img);
    if (!item) return;
    try {
      const res = await fetcher('assets/'+encodeURIComponent(item.id));
      if (!res.ok) throw Error('预览暂不可用');
      const bytes = await res.blob();
      if (tiles.get(img)!==item) return;
      item.url = URL.createObjectURL(bytes);
      img.src = item.url;
    } catch { if (tiles.has(img)) img.alt += ' · 预览暂不可用'; }
  }
  page.querySelector('.heading').after(tabs);
  for (const [id,title] of [['gallery','素材'],['libraries','图库管理'],['collection','人格收藏']]) {
    const p = node('section','asset-pane');
    p.id = 'asset-pane-'+id;
    p.setAttribute('aria-label',title);
    panels[id] = p;
    tabs.after(p);
    const tab = control(title,()=>select(id),'quiet');
    tab.setAttribute('aria-controls',p.id);
    tabsById.set(id,tab);
    tabs.append(tab);
  }
  function select(id) {
    for (const [key,panel] of Object.entries(panels)) {
      panel.hidden = key!==id;
      tabsById.get(key).setAttribute('aria-pressed',String(key===id));
    }
  }
  select('gallery');
  const menu = node('div','asset-import-menu');
  menu.id = 'assetImportMenu';
  menu.popover = 'auto';
  const add = node('button','primary','导入素材');
  add.type = 'button';
  add.popoverTargetElement = menu;
  tabs.append(add);
  page.append(menu);
  for (const id of ['newAsset','importPack','scanPack']) menu.append($(id));
  menu.addEventListener('click',e=>{if(e.target.closest('button'))menu.hidePopover();},true);
  panels.gallery.append(filters,$('assetResult'),$('assetList'));
  panels.libraries.append(tools,library,$('marketSection'));
  if (usage) panels.libraries.append(usage);
  tabs.after(jobs);
  // The learning module inserts its panel on its first asynchronous render.
  let learningSettingsOpen=false;
  function decorateLibraries() {
    for(const card of library.querySelectorAll('article[data-library-id]')) {
      if(card.querySelector('.asset-shelf-cover'))continue;
      const a=catalog().assets.find(item=>item.libraryId===card.dataset.libraryId);
      if(!a)continue;
      const img=node('img','asset-shelf-cover');
      img.alt='';
      card.prepend(img);
      tiles.set(img,{id:a.id,url:null});
      observer.observe(img);
    }
  }
  function attachLearning() {
    const learning = $('memeLearningPanel');
    if(!learning)return;
    if(learning.parentNode!==panels.collection)panels.collection.append(learning);
    const form=learning.querySelector(':scope > form');
    if(form){
      const options=node('details','asset-learning-settings');
      options.open=learningSettingsOpen;
      options.append(node('summary','','自主收藏与额度设置'),form);
      options.addEventListener('toggle',()=>{learningSettingsOpen=options.open;});
      learning.append(options);
    }
  }
  const dialog = node('dialog','asset-glass');
  dialog.setAttribute('aria-labelledby','assetDetailName');
  page.append(dialog);
  function releaseDetail() {
    if (owner?.url) URL.revokeObjectURL(owner.url);
    owner = null;
  }
  dialog.addEventListener('close',()=>{if(!dialog.open)releaseDetail();});
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
  function albumIdFor(id) {
    return Object.entries(catalog().albumAssetIds || {}).find(([,assetId])=>assetId===id)?.[0];
  }
  async function detail(a) {
    releaseDetail();
    const state = owner = {id:a.id,url:null};
    const lib = catalog().libraries.find(l=>l.id===a.libraryId);
    const title = node('h2','',a.name);
    title.id='assetDetailName';
    const close=control('关闭',()=>dialog.close(),'quiet');
    const head=node('div','asset-detail-head');
    head.append(title,close);
    const pic=node('img','asset-full');
    pic.alt=a.caption||a.name;
    const info=node('p','footnote',[lib?.name, a.kind==='sticker'?'表情包':'普通图片', a.ext?.toUpperCase(),Math.ceil(a.size/1024)+' KB'].filter(Boolean).join(' · '));
    const scope=node('p','footnote',lib?.scope?'仅指定聊天可用':lib?.id?.startsWith('person-memes-')?'使用范围由该张表情的来源和共享设置决定':'授权聊天共享');
    if(lib && !lib.enabled)scope.textContent+=' · 图库已停用';
    const actions=actionsForAsset(a,lib);
    actions.addEventListener('click',e=>{if(e.target.closest('button'))dialog.close();},true);
    const index=albumIdFor(a.id);
    if(index)actions.prepend(button('表情册原图',()=>post('open-desktop-album',index),'quiet'));
    dialog.replaceChildren(head,pic,info,scope);
    if(a.caption)dialog.append(node('p','',a.caption));
    if(a.tags?.length)dialog.append(node('p','footnote',a.tags.join(' · ')));
    dialog.append(actions);
    if(!dialog.open)dialog.showModal();
    try {
      const res=await fetcher('assets/'+encodeURIComponent(a.id));
      if(!res.ok)throw Error('无法加载素材预览');
      const bytes=await res.blob();
      if(owner!==state||!dialog.open)return;
      state.url=URL.createObjectURL(bytes);
      pic.src=state.url;
    } catch {if(owner===state)pic.replaceWith(node('p','empty','预览暂不可用'));}
  }
  function renderGrid(all,limit,more) {
    clear();
    const order=new Map(Object.entries(catalog().albumAssetIds || {}).map(([n,id])=>[id,Number(n)]));
    const builtIns=all.filter(a=>order.has(a.id)).sort((a,b)=>order.get(a.id)-order.get(b.id));
    let next=0;
    const list=$('assetList'), visible=all.slice(0,limit).map(a=>order.has(a.id)?builtIns[next++]:a);
    const fragment=document.createDocumentFragment();
    for(const a of visible) {
      const tile=control('',()=>detail(a).catch(e=>notice(e.message,true)),'vesper-asset-tile');
      const img=node('img');
      img.alt=a.name;
      tile.setAttribute('aria-label','查看 '+a.name);
      tile.append(img,node('strong','',a.name),node('small','',moods.find(([id])=>id===a.mood)?.[1]||'日常'));
      tiles.set(img,{id:a.id,url:null});
      observer.observe(img);
      fragment.append(tile);
    }
    if(!visible.length)fragment.append(node('p','empty',catalog().assets.length?'没有匹配素材，请调整搜索或筛选条件。':'暂无素材，可从「导入素材」添加图片或图包。'));
    if(all.length>limit)fragment.append(control('再显示60张',more,'secondary'));
    list.replaceChildren(fragment);
    $('assetResult').textContent=all.length+' 张匹配 · 已显示 '+visible.length+' 张';
    decorateLibraries();
    attachLearning();
    if(!ready){ready=true;post('asset-desk-ready');}
  }
  window.addEventListener('message',async event=>{
    if(event.source!==parent||event.origin!=='vesper://app'||event.data?.type!=='locate-album-sticker')return;
    const id=event.data.id;
    if(!/^\d{2}$/.test(id))return;
    if(document.querySelector('dialog[open]:not(.asset-glass)')){notice('请先完成或关闭工作台中的对话框。');return;}
    if(!await openAssets())return;
    select('gallery');
    const find=()=>catalog().assets.find(a=>a.id===catalog().albumAssetIds?.[id]);
    const a=find();
    if(a){await detail(a);return;}
    if(dialog.open)dialog.close();
    const title=node('h2','','此表情未在当前素材库中');
    title.id='assetDetailName';
    const message=node('p','footnote','可以从内置表情册恢复这张原图。');
    message.setAttribute('role','status');
    dialog.replaceChildren(title,message,button('恢复到图库',async()=>{
      try {
        await api('assets/restore-album',{id});
        await reload();
        const restored=find();
        if(restored && dialog.open)await detail(restored);
      } catch(error) {message.textContent=error.message;}
    },'primary'),control('关闭',()=>dialog.close(),'quiet'));
    dialog.showModal();
  });
  function viewLibrary(id) {
    $('assetSearch').value='';
    $('moodFilter').value='';
    $('libraryFilter').value=id;
    select('gallery');
    for(const filter of [$('moodFilter'),$('libraryFilter')])filter.dispatchEvent(new Event('input',{bubbles:true}));
    $('libraryFilter').dispatchEvent(new Event('change',{bubbles:true}));
  }
  return {renderGrid,attachLearning,viewLibrary};
}
