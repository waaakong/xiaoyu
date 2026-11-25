
const port=['media/persona-0.webp','media/persona-1.webp'];
const titles=['蚀月余烬','校园手记'],variants=['原版','校园版'];
const records=[[],[]];
const key='vesper.personas.v2';
const profiles=variants.map(()=>({name:'伊蕾希娅',text:''}));
try {const saved=JSON.parse(localStorage.getItem(key));profiles.forEach((p,i)=>{for(const k of Object.keys(p))if(typeof saved?.[i]?.[k]==='string')p[k]=saved[i][k]})} catch {}
let who=initialPersona,page='home',sel=0;const $=s=>document.querySelector(s),el=(n,t,c)=>{const e=document.createElement(n);if(t)e.textContent=t;if(c)e.className=c;return e};
function go(p){page=p;render();if(p==="memory"||p==="home")loadStars(who)}document.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>go(b.dataset.p));document.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>{if(who!==+b.dataset.id){who=+b.dataset.id;sel=0;memoryFilter='';render();loadStars(who)}});
const fullTurnSeconds=145, globeRadius=189;
let activeMemoryStar=-1;
let globeAngle=0, skyFrame;
function surface(lat,lon,r=1){return [r*Math.cos(lat)*Math.sin(lon),r*Math.sin(lat),r*Math.cos(lat)*Math.cos(lon)]}
function projectBody([x,y,z],c,s){
 const u=x*c+z*s,w=z*c-x*s;
 const up=y*.981+w*.194,depth=w*.981-y*.194;
 const radius=globeRadius/(1-.15*depth);
 return [280+radius*(u*.982-up*.189),230-radius*(u*.189+up*.982),depth];
}
const memoryTints={'外观设定':'#9ee8dc','武器设定':'#9ee8dc','候选经历':'#b2ccff','示例手记':'#ffaad4','观测手记':'#e2bed6','共同经历':'#aacdff','馆藏物件':'#a2dcca','人物笔记':'#e2bbcd','未来约定':'#eacb94','知识摘录':'#c7b6ee'};
function starGradient(id,color){
 return '<radialGradient id="'+id+'">'+[[0,1],[.12,.72],[.34,.16],[1,0]].map(([offset,opacity])=>'<stop offset="'+offset+'" stop-color="'+color+'" stop-opacity="'+opacity+'"/>').join('')+'</radialGradient>';
}
function memoryStar(record,i){
 const title=String(record[0]).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),tint='url(#tint-'+i+')';
 const layer=(r,opacity,fill)=>'<circle r="'+r+'" fill="'+fill+'" opacity="'+opacity+'"/>';
 return '<g class="starBtn" data-star="'+i+'" tabindex="0" role="button" aria-label="阅读'+title+'">'+
   '<circle r="9" fill="transparent"/><g class="starlight" pointer-events="none">'+
   layer(16,.34,tint)+layer(9,.46,tint)+'<g class="scintillation" style="animation-delay:-'+(i*1.7)+'s">'+layer(5.6,.98,tint)+
   '<path d="M0 -4 .65 -.65 4 0 .65 .65 0 4 -.65 .65 -4 0 -.65 -.65Z" fill="'+memoryTints[record[1]]+'" opacity=".42"/>'+
   layer(2.4,1,'url(#whiteStar)')+'</g></g></g>';
}
function chart(){
 const sky=document.querySelector('#sky');let seed=321;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const wires=[];
 for(const lat of [-.88,-.36,.18,.79])wires.push(Array.from({length:73},(_,k)=>surface(lat,2*Math.PI*k/72,.947)));
 for(let j=0;j<4;j++)wires.push(Array.from({length:73},(_,k)=>surface((k/72-.5)*Math.PI*2,j*Math.PI/4,.947)));
 const dust=Array.from({length:115},()=>surface(Math.asin(2*rand()-1),rand()*Math.PI*2,.55+rand()*.40));
 const gradients=starGradient('whiteStar','#ffffff')+records[who].map((record,i)=>starGradient('tint-'+i,memoryTints[record[1]])).join('');
 const craters=Array.from({length:74},()=>{
   const a=rand()*Math.PI*2, d=Math.sqrt(rand())*29, x=d*Math.cos(a), y=d*Math.sin(a);
   const minor=(.4+rand()*1.9), major=minor*(1+.4*rand());
   return `<ellipse cx="${x}" cy="${y}" rx="${major}" ry="${minor}" fill="#291f40" opacity=".24"/><ellipse cx="${x+.35}" cy="${y+.55}" rx="${major*.74}" ry="${minor*.61}" fill="#eee1f6" opacity=".15"/>`;
 }).join('');
 sky.setAttribute('aria-label','可旋转的记忆天球');
 sky.innerHTML=`<defs>
   <radialGradient id="shell" cx=".39" cy=".35" r=".69"><stop stop-color="#aba2d0" stop-opacity=".06"/><stop offset=".58" stop-color="#241532" stop-opacity=".16"/><stop offset=".81" stop-color="#21152e" stop-opacity=".46"/><stop offset=".95" stop-color="#9675ae" stop-opacity=".29"/><stop offset="1" stop-color="#cab0db" stop-opacity=".52"/></radialGradient>
   <linearGradient id="glassLip" x2=".66" y2="1"><stop stop-color="#fff7ff"/><stop offset=".24" stop-color="#cfa7e8" stop-opacity=".78"/><stop offset=".56" stop-color="#786482" stop-opacity=".32"/><stop offset=".86" stop-color="#ab86c0"/><stop offset="1" stop-color="#e8c9f7"/></linearGradient>
   <radialGradient id="corona"><stop offset=".34" stop-color="#ffead9" stop-opacity=".82"/><stop offset=".48" stop-color="#e6b9f5" stop-opacity=".34"/><stop offset=".7" stop-color="#aa83cd" stop-opacity=".12"/><stop offset="1" stop-color="#a582cc" stop-opacity="0"/></radialGradient>
   <radialGradient id="lunarRock" cx=".20" cy=".19" r=".91"><stop stop-color="#f4e6df"/><stop offset=".31" stop-color="#c4a8c3"/><stop offset=".58" stop-color="#83718f"/><stop offset=".9" stop-color="#51405e"/><stop offset="1" stop-color="#938196"/></radialGradient>
   <radialGradient id="umbra" cx=".88" cy=".79" r=".91"><stop stop-color="#191220" stop-opacity=".96"/><stop offset=".63" stop-color="#22182e" stop-opacity=".94"/><stop offset=".77" stop-color="#382b42" stop-opacity=".84"/><stop offset=".9" stop-color="#7e617f" stop-opacity=".35"/><stop offset="1" stop-color="#ad89a5" stop-opacity="0"/></radialGradient>
   <clipPath id="moonFace"><circle r="29"/></clipPath>
   <mask id="moonOcclusion" maskUnits="userSpaceOnUse" x="0" y="0" width="560" height="460"><rect width="560" height="460" fill="white"/><circle cx="280" cy="230" r="29" fill="black"/></mask>
   ${gradients}</defs>
   <circle cx="280" cy="230" r="195" fill="url(#shell)" stroke="url(#glassLip)" stroke-width="2.4"/>
   <circle cx="280" cy="230" r="188" fill="none" stroke="#c6b1db" opacity=".27"/>
   <path id="rearGrid" fill="none" stroke="#c7b3da" opacity=".19" stroke-width=".58"/>
   <g id="specks">${dust.map((_,i)=>'<circle r="'+(.4+i%5*.15)+'" fill="#eee2fa"/>').join('')}</g>
   <path id="rearThreads" fill="none" stroke="#cfb8dd" stroke-width=".7" opacity=".32"/>
   <g transform="translate(280 230)" pointer-events="none">
     <circle r="66" fill="url(#corona)"/>
     <g transform="rotate(-21)"><ellipse rx="48" ry="9.4" fill="none" stroke="#d9c2d9" stroke-width=".85" opacity=".55"/></g>
     <circle r="29" fill="url(#lunarRock)"/><g clip-path="url(#moonFace)">${craters}<circle r="29" fill="url(#umbra)"/></g>
     <path d="M-28 7 A29 29 0 0 1 8 -27.8" fill="none" stroke="#fff0e1" stroke-width="1.5" stroke-linecap="round"/>
     <path d="M-48 0 A48 9.4 0 0 0 48 0" transform="rotate(-21)" fill="none" stroke="#d9bdd1" stroke-width="1.35"/>
     <circle cx="-42" cy="19" r="1.65" fill="#ffeadf"/>
   </g>
   <path id="frontGrid" fill="none" stroke="#e3d5ed" opacity=".49" stroke-width=".75"/>
   <path id="frontThreads" fill="none" stroke="#e8d6f4" stroke-width=".9" opacity=".53"/>
   ${records[who].map((record,i)=>'<g>'+memoryStar(record,i)+'</g>').join('')}
   <g pointer-events="none" fill="none" stroke-linecap="round">
    <path d="M113 138 A191 191 0 0 1 212 52" stroke="#f4e6ff" opacity=".62" stroke-width="2.1"/>
    <path d="M123 142 A181 181 0 0 1 165 90" stroke="#f3e6ff" opacity=".23" stroke-width="3.8"/>
    <path d="M436 339 A191 191 0 0 1 359 403" stroke="#e9d8ff" opacity=".36" stroke-width="1.4"/>
   </g>`;
 const nameLayer=document.createElementNS(sky.namespaceURI,'g');
 nameLayer.setAttribute('aria-hidden','true');nameLayer.setAttribute('pointer-events','none');
 const labels=records[who].map(record=>{const t=document.createElementNS(sky.namespaceURI,'text');t.classList.add('orbit-name');t.setAttribute('text-anchor','middle');t.setAttribute('dominant-baseline','central');t.textContent=record[0];nameLayer.append(t);return t});
 sky.append(nameLayer);activeMemoryStar=-1;
 document.querySelector('.counter b').textContent=records[who].length;
 const buttons=[...sky.querySelectorAll('[data-star]')];
 buttons.forEach((b,i)=>{b.onclick=()=>{sel=i;memoryFilter='';go('memory')};b.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();b.onclick()}}});
 skyFrame={labels,widths:labels.map(t=>t.getComputedTextLength()),visible:new Set(),compact:innerWidth<=760,wires,dust,specks:[...sky.querySelector('#specks').children],stars:memoryLayout(records[who].length).map(([lat,lon])=>surface(lat,lon,.94)),buttons,front:sky.querySelector('#frontGrid'),rear:sky.querySelector('#rearGrid'),rearLinks:sky.querySelector('#rearThreads'),frontLinks:sky.querySelector('#frontThreads')};placeStars();
}
function placeStars(){
 if(!skyFrame)return;
 const f=skyFrame,c=Math.cos(globeAngle),s=Math.sin(globeAngle),coord=n=>n.toFixed(1);
 const coords=p=>coord(p[0])+','+coord(p[1]);const lines=['',''];
 for(const wire of f.wires){let last=null,prev=-1;for(const body of wire){const p=projectBody(body,c,s),side=p[2]>0?1:0;if(last)lines[side]+=(side===prev?'':'M'+coords(last))+'L'+coords(p);last=p;prev=side}}
 f.front.setAttribute('d',lines[1]);f.rear.setAttribute('d',lines[0]);
 f.dust.forEach((b,i)=>{const p=projectBody(b,c,s),e=f.specks[i];e.setAttribute('cx',coord(p[0]));e.setAttribute('cy',coord(p[1]));e.style.opacity=.55+.35*p[2]});
 const ties=['',''],points=[];
 f.stars.forEach((b,i)=>{
   const p=projectBody(b,c,s),e=f.buttons[i],near=p[2]>=0,scale=1+.25*p[2];
   points.push(p);
   e.setAttribute('transform','translate('+coords(p)+') scale('+scale.toFixed(3)+')');
   e.style.opacity=(.70+.30*p[2]).toFixed(2);
   const wrapper=e.parentNode;
   if(near && wrapper.hasAttribute('mask'))wrapper.removeAttribute('mask');
   if(!near && !wrapper.hasAttribute('mask'))wrapper.setAttribute('mask','url(#moonOcclusion)');
   const dx=p[0]-280,dy=p[1]-230,len=Math.hypot(dx,dy);
   if(i===activeMemoryStar && len>29){
     const start=near?29*Math.sqrt(Math.max(0,1-(p[2]/.94)**2)):29;
     ties[+near]+='M'+coord(280+dx*start/len)+','+coord(230+dy*start/len)+'L'+coords(p);
   }
 });
 positionNames(f,points,activeMemoryStar);
 f.frontLinks.setAttribute('d',ties[1]);f.rearLinks.setAttribute('d',ties[0]);
}
function render(){applyScene(who);document.querySelectorAll('[data-p],[data-id]').forEach(b=>{const on=b.dataset.p?b.dataset.p===page:+b.dataset.id===who;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});$('#home').hidden=page!=='home';$('#desk').hidden=page!=='desk';$('#bookwrap').hidden=page==='home'||page==='desk';if(page==='desk'){renderWorkbench();return}$('#hero').style.backgroundImage='url('+art[who]+')';if(page==='home'){chart();return}const l=$('#left'),r=$('#right');l.replaceChildren();r.replaceChildren();l.append(el('span','VESPER ARCHIVE　/　'+(page==='edit'?'PERSONA':'MEMORIA'),'label'),el('h1',page==='edit'?'人格手记':'记忆手记'));if(page==='edit'){const pic=el('img',null,'portrait');pic.src=port[who];pic.alt=variants[who]+'伊蕾希娅立绘';l.append(pic);r.append(el('span','ELESIA VESPER　/　'+variants[who],'label'),el('h1',variants[who]+' · 人格编辑'));r.append(personaEditor(who),introVoiceSettings(personaIds[who]))}else{appendMemoryShelf(l,r)}l.append(el('span','ELESIA　/　01','folio'));r.append(el('span','VESPER　/　02','folio'))}render();
