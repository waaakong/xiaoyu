const sceneKey='vesper.immersive.v2';
// Version 1 stored all editable data in these two application-owned keys.
localStorage.removeItem('vesper-observatory-preview-v1');
localStorage.removeItem('vesper.immersive.v1');
let scenePrefs={};
try{scenePrefs=JSON.parse(localStorage.getItem(sceneKey))||{}}catch{}
const initialPersona=scenePrefs.persona===1?1:0;
const wallChoices=[0,1].map(p=>{
 const n=scenePrefs.choices?.[p];return Number.isInteger(n)&&n>=0&&n<wallpaperNames[p].length?n:(p===0?0:2);
});
function wallURL(person,number){return new URL('media/wallpapers/'+person+'-'+number+'.webp',document.URL).href}
const art=wallChoices.map((n,p)=>wallURL(p,n));
function applyScene(person){
 const url=wallURL(person,wallChoices[person]);
 art[person]=url;
 if(document.body.dataset.scene===url)return;
 document.body.dataset.scene=url;
 document.body.style.setProperty('--wallpaper','url("'+url+'")');
 document.getElementById('hero').style.backgroundImage='url("'+url+'")';
 try{localStorage.setItem(sceneKey,JSON.stringify({persona:person,choices:wallChoices}))}catch{}
}
const collection=document.getElementById('collection');
const leaveView=document.getElementById('leave-view');
let immersive=false,enteredFullscreen=false;
function dismissGallery(){if(collection.open)collection.close()}
function showCollection(title){
 collection.replaceChildren();
 const heading=el('div',null,'collection-heading'),h=el('h2',title);
 h.id='collection-title';collection.setAttribute('aria-labelledby',h.id);
 const close=deskButton('关闭',dismissGallery,'subtle-button');
 heading.append(h,close);collection.append(heading);
 if(!collection.open)collection.showModal();
}
function showWalls(){
 showCollection(variants[who]+' · 场景壁纸');
 const grid=el('div',null,'wall-grid');
 wallpaperNames[who].forEach((name,index)=>{
   const b=deskButton('',()=>{
     wallChoices[who]=index;applyScene(who);render();showWalls();
     collection.querySelector('.wall-grid [aria-pressed=true]')?.focus();
   },'wall-card');
   b.setAttribute('aria-pressed',String(wallChoices[who]===index));
   const img=el('img');img.src=wallURL(who,index);img.alt='';
   b.append(img,el('span',name));grid.append(b);
 });
 collection.append(grid,deskButton('全屏欣赏当前壁纸',enterScenery,'desk-action'));
}
async function enterScenery(){
 dismissGallery();immersive=true;document.body.classList.add('scenery-only');leaveView.hidden=false;
 leaveView.focus();sync();
 if(!document.fullscreenElement){
   try{await document.documentElement.requestFullscreen();enteredFullscreen=immersive;if(!immersive&&document.fullscreenElement)await document.exitFullscreen()}catch{}
 }
}
function exitScenery(){
 if(!immersive)return;
 immersive=false;document.body.classList.remove('scenery-only');leaveView.hidden=true;
 if(enteredFullscreen&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 enteredFullscreen=false;sync();document.getElementById('scene-open').focus();
}
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&immersive)exitScenery()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&immersive)exitScenery()});
leaveView.onclick=exitScenery;
document.getElementById('scene-open').onclick=showWalls;
const albumState={query:'',group:'全部',selected:null};
let albumNames={};
function showAlbum(){
 showCollection('伊蕾希娅表情册');const tools=el('div',null,'album-tools'),search=el('input'),filter=el('select');
 search.type='search';search.placeholder='搜索表情名称或编号';search.setAttribute('aria-label',search.placeholder);search.value=albumState.query;
 filter.setAttribute('aria-label','表情分类');
 for(const g of ['全部',...new Set(stickerCatalog.map(x=>x.group))]){const o=el('option',g);o.value=g;filter.append(o)}filter.value=albumState.group;
 const count=el('span',null,'album-count');count.role='status';tools.append(search,filter,count);
 const body=el('div',null,'album-body'),grid=el('div',null,'sticker-grid'),detail=el('section',null,'sticker-detail');
 const nameOf=s=>albumNames[s.id]||s.name;
 function select(s){
   albumState.selected=s.id;
   for(const b of grid.children)b.setAttribute('aria-pressed',String(b.dataset.idNumber===s.id));
   const pic=el('img');pic.src=s.src;pic.alt=nameOf(s);
   detail.replaceChildren(pic,el('h3',nameOf(s)),el('p','No. '+s.id+'　/　'+s.group),deskButton(albumNames[s.id]===null?'查看已移出的素材':'在素材工作台查看',()=>locateAlbumSticker(s.id),'desk-action'));
 }
 function filterList(){
   albumState.query=search.value;albumState.group=filter.value;
   const q=search.value.trim().toLowerCase(),list=stickerCatalog.filter(s=>(filter.value==='全部'||s.group===filter.value)&&(s.id+s.name+nameOf(s)).toLowerCase().includes(q));
   count.textContent=list.length+' / '+stickerCatalog.length+' 张';grid.replaceChildren();grid.scrollTop=0;
   for(const s of list){
     const b=deskButton('',()=>select(s),'sticker-tile'),pic=el('img');pic.alt='';pic.loading='lazy';pic.src=s.src;
     b.dataset.idNumber=s.id;b.append(pic,el('span',nameOf(s)));grid.append(b);
   }
   if(list.length){select(list.find(s=>s.id===albumState.selected)||list[0])}
   else{grid.append(el('p','没有匹配的表情'));detail.replaceChildren()}
 }
 search.oninput=filterList;filter.onchange=filterList;body.append(grid,detail);collection.append(tools,body);filterList();
 window.observatory.album().then(names=>{
   if(!body.isConnected||!collection.open)return;
   if(JSON.stringify(names)===JSON.stringify(albumNames))return;
   const pos=grid.scrollTop;albumNames=names;filterList();grid.scrollTop=pos;
 }).catch(()=>{});
}
function appendCollectionEntry(ledger){
 const b=deskButton('打开专属表情册 · '+stickerCatalog.length+' 张',showAlbum,'album-entry');
 const strip=el('span',null,'sticker-strip');for(const idx of [0,8,17]){const img=el('img');img.src=stickerCatalog[idx].src;img.alt='';strip.append(img)}b.prepend(strip);ledger.append(b);
}
document.getElementById('album-open').onclick=showAlbum;
collection.addEventListener('click',e=>{if(e.target!==collection)return;const r=collection.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismissGallery()});

