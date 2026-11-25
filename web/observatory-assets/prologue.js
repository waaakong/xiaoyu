const splash=document.getElementById('arrival');
const skip=document.getElementById('arrival-skip');
const grant=document.getElementById('access-grant');
const surfaces=[dock,document.querySelector('.window-tools'),document.querySelector('main')];
const archiveName=profiles[who].name || '伊蕾希娅';
const editionName=variants[who]+' · '+titles[who];
const $film=selector=>splash.querySelector(selector);
let introTimeline,finished=false,confirmed=false,embers,exposure;
const soundToggle=document.getElementById('arrival-sound');
const arrivalSound=createArrivalSound(soundToggle);
let accessStep=0;
surfaces.forEach(surface=>surface.inert=true);
const accessPane = document.getElementById('archive-gate');
const gateSkip = document.getElementById('access-skip');
splash.dataset.edition = who === 0 ? 'eclipse' : 'campus';
const gatePhases = [
  {step:'access', title:'申请访问', label:'ACCESS REQUEST', log:'等待申请', hint:'调阅当前人格的本机档案。'},
  {step:'verify', title:'核验进行中', label:'IDENTITY VERIFICATION', log:'核对中', hint:''},
  {step:'open', title:'权限已开放', label:'ACCESS GRANTED', log:'已开放', hint:'本机档案已就绪。'}
];
function showGateStep(index) {
  accessStep = index;
  const phase = gatePhases[index];
  accessPane.dataset.step = phase.step;
  $film('.gate-mode').textContent = phase.label;
  $film('#access-title').textContent = phase.title;
  $film('#gate-phase').textContent = '0'+(index+1)+' / 03';
  $film('#gate-log-state').textContent = phase.log;
  $film('#gate-prompt').textContent = editionName;
  $film('#gate-invite').textContent = phase.hint;
  $film('#gate-identity').hidden = index!==1;
  grant.hidden = index!==0;
  for(const [i,item] of accessPane.querySelectorAll('.gate-chain li').entries()){
    item.classList.toggle('is-done',i<index);
    if(i===index)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');
  }
}
let strokeData={width:2120,height:1194,paths:[]};
async function prepareStrokes(){
  const response=await fetch('media/arrival/'+who+'-'+wallChoices[who]+'-strokes.json');
  if(response.ok)strokeData=await response.json();
}
function createEmbers(host){
  const dust=Array.from({length:52},(_,i)=>[
    ((i*.618034+.17)%1)*2-1,((i*.414214+.23)%1)*2-1,(i*.754878+.4)%1
  ]);
  let gl,geom,material;
  try{
    if(!window.THREE)throw new Error();
    gl=new THREE.WebGLRenderer({alpha:true,antialias:false,powerPreference:'low-power'});
    gl.setClearColor(0,0);host.prepend(gl.domElement);
    geom=new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.Float32BufferAttribute(dust.flat(),3));
    material=new THREE.ShaderMaterial({
      transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{clock:{value:0},ratio:{value:1}},
      vertexShader:`uniform float clock,ratio;varying float heat;void main(){heat=position.z;
        float y=mod(position.y+1.+clock*(.025+heat*.05),2.2)-1.1;
        float x=position.x+.038*sin(2.4*y+heat*24.+clock*.37);
        gl_Position=vec4(x,y,0.,1.);gl_PointSize=(3.+heat*5.)*ratio;}`,
      fragmentShader:`varying float heat;void main(){vec2 p=(gl_PointCoord-.5)*vec2(1.3,1.);
        float d=length(p)*2.;float glow=pow(max(0.,1.-d),2.);
        gl_FragColor=vec4(mix(vec3(1.,.43,.19),vec3(1.,.89,.63),heat),glow*(.5+.5*heat));}`
    });
    const scene=new THREE.Scene();const particles=new THREE.Points(geom,material);particles.frustumCulled=false;scene.add(particles);
    const camera=new THREE.Camera();
    function resize(){const ratio=Math.min(devicePixelRatio,1.5);gl.setPixelRatio(ratio);gl.setSize(host.clientWidth,host.clientHeight,false);material.uniforms.ratio.value=ratio}
    resize();const observer=new ResizeObserver(resize);observer.observe(host);
    return {draw(time){material.uniforms.clock.value=time;gl.render(scene,camera)},dispose(){observer.disconnect();geom.dispose();material.dispose();gl.dispose();gl.forceContextLoss();gl.domElement.remove()}};
  }catch{
    geom?.dispose();material?.dispose();gl?.dispose();gl?.domElement.remove();
    const canvas=document.createElement('canvas');host.prepend(canvas);const ctx=canvas.getContext('2d');
    return {draw(t){if(!ctx)return;const w=host.clientWidth,h=host.clientHeight;if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}ctx.clearRect(0,0,w,h);ctx.fillStyle='#ffd69c';for(const [x,y,k] of dust){ctx.globalAlpha=.45+.5*k;ctx.beginPath();ctx.arc((x+1+.03*Math.sin(t+k*12))*w/2,(1-((y+1+t*(.025+k*.05))%2)/2)*h,1+k,0,2*Math.PI);ctx.fill()}},dispose(){canvas.remove()}};
  }
}

function renderEmbers(time){embers?.draw(time)}

function finishArrival(){
  if(finished)return;
  finished=true;arrivalSound.dispose();stopIntroAudio();introTimeline?.kill();gsap.ticker.remove(renderEmbers);embers?.dispose();exposure?.dispose();splash.hidden=true;
  surfaces.forEach(surface=>surface.inert=false);loadStars(who);
  document.removeEventListener('keydown',arrivalKeys);
  dock.querySelector('.on')?.focus({preventScroll:true});
}
function arrivalKeys(event){
  if(document.querySelector('#close-sheet[open]'))return;
  if(event.key==='Escape'){event.preventDefault();finishArrival()}
  else if((event.key==='Enter'||event.code==='Space')&&!confirmed&&event.target!==soundToggle&&event.target!==gateSkip){event.preventDefault();if(!event.repeat)confirmArchive().catch(finishArrival)}
}

function speakStage(stage){
  if(finished || !introVoiceEnabled(personaIds[who]))return Promise.resolve();
  return playIntroVoice(personaIds[who],stage,active=>arrivalSound.voice(active)).catch(()=>{});
}
function playFilm(){
  if(finished)return;
  $film('#film-greeting').textContent='欢迎回来，'+$film('#access-name').textContent;
  let welcomeDone=Promise.resolve();
  const iris={radius:105},filmClock={time:0};
  const canvas=$film('#archive-film');
  exposure=createArchiveFilm(canvas,strokeData,images[2],$film('.gate-instrument'));
  exposure.draw(0);
  introTimeline=gsap.timeline({defaults:{ease:'power2.inOut'},onComplete:finishArrival});
  arrivalSound.cue('assemble');
  introTimeline.set('.film-art',{opacity:1},0)
    .to(accessPane,{autoAlpha:0,duration:.62,onComplete:()=>{accessPane.hidden=true}},0)
    .to(filmClock,{time:3.05,duration:3.05,ease:'none',onUpdate:()=>exposure.draw(filmClock.time)},0)
    .addLabel('inkSettled',3.05)
    .addLabel('develop','inkSettled+=0.46')
    .call(()=>arrivalSound.cue('color'),[],'develop')
    .to('.film-drawing',{maskPosition:'0% 50%',duration:1.78,ease:'sine.inOut'},'develop')
    .to('.film-underpaint',{maskPosition:'0% 50%',duration:1.72,ease:'sine.inOut'},'develop+=0.32')
    .addLabel('painted','develop+=2.04')
    .set('.film-drawing,.film-underpaint',{visibility:'hidden'},'painted')
    .call(()=>{
      if(embers)return;
      embers=createEmbers($film('#ember-field'));
      gsap.ticker.add(renderEmbers);
    },[],'painted-=0.4')
    .to('#ember-field',{opacity:1,duration:1},'painted-=0.35')
    .fromTo('.sword-ray',{xPercent:-15,yPercent:0,opacity:.14},{xPercent:15,y:-35,opacity:.88,ease:'sine.inOut',duration:1.9},'painted-=0.2')
    .to('.sword-ray',{opacity:.12,duration:1.45},'painted+=1.7')
    .to('.film-shade',{opacity:1,duration:.8},'painted+=1.5')
    .addLabel('welcome','painted+=1.75')
    .call(()=>{welcomeDone=speakStage('welcome')},[],'welcome')
    .fromTo('.film-end',{opacity:0},{opacity:1,duration:.85},'welcome')
    .addLabel('welcomeVisible','>')
    .addPause('welcomeVisible+=2.8',()=>{welcomeDone.then(()=>{if(!finished)introTimeline.play()})})
    .addLabel('exit','welcomeVisible+=4')
    .to('.film-end, #arrival-skip',{opacity:0,duration:.47},'exit')
    .call(()=>arrivalSound.cue('close'),[],'exit+=0.07')
    .to('.iris-rim',{opacity:1,duration:.18},'exit+=0.07')
    .to(iris,{radius:0,duration:1.18,ease:'power2.inOut',onUpdate:()=>{
      splash.style.clipPath='circle('+iris.radius+'vmax at 50% 50%)';
      $film('.iris-rim').style.transform='translate(-50%,-50%) scale('+iris.radius/105+')';
    }},'exit+=0.07');
}

async function confirmArchive(){
  if(finished || confirmed)return;
  confirmed=true;
  arrivalSound.unlock();arrivalSound.cue('request');
  gateSkip.focus({preventScroll:true});
  showGateStep(1);
  try{
    await Promise.all([images[0].decode(),images[1].decode(),new Promise(resolve=>setTimeout(resolve,2200))]);
  }catch{
    if(finished)return;
    confirmed=false;
    showGateStep(0);
    $film('#gate-invite').textContent='档案图像未能载入，可以重试或跳过开场。';
    grant.focus({preventScroll:true});
    return;
  }
  if(finished)return;
  showGateStep(2);arrivalSound.cue('granted');
  await Promise.all([
    speakStage('granted'),
    new Promise(resolve=>setTimeout(resolve,1450)),
    Promise.race([Promise.allSettled([images[2].decode(),strokeReady]),new Promise(resolve=>setTimeout(resolve,1450))])
  ]);
  if(finished)return;
  skip.hidden=false;
  accessPane.inert=true;
  skip.focus({preventScroll:true});
  playFilm();
}
const images=[$film('#film-color'),$film('#film-avatar'),$film('#film-graphite')];
images[2].src='media/arrival/'+who+'-'+wallChoices[who]+'-ink.webp';
images[0].src=art[who];images[1].src='media/arrival/avatar-'+who+'.webp';
splash.style.setProperty('--startup-wall','url('+images[0].src+')');
$film('#access-name').textContent=archiveName;
$film('#access-id').textContent = who === 0 ? 'EV–0001' : 'EV–0002';
$film('#gate-edition-title').textContent = titles[who];
$film('#gate-archive').textContent = titles[who];
$film('#gate-avatar').src = images[1].src;
skip.hidden = true;
document.addEventListener('keydown',arrivalKeys);
skip.onclick=gateSkip.onclick=finishArrival;
grant.onclick=()=>confirmArchive().catch(finishArrival);
reduced.addEventListener('change',()=>{if(reduced.matches)finishArrival()});
syncProfiles().then(()=>{if(!finished&&accessStep<2)$film('#access-name').textContent=profiles[who].name}).catch(()=>{});
const strokeReady = reduced.matches ? Promise.resolve() : prepareStrokes().catch(()=>null);
if(reduced.matches)finishArrival();
else {
  showGateStep(0);
  // Native button focus stays available without painting a focus ring on first launch.
  grant.focus({preventScroll:true,focusVisible:false});
}
