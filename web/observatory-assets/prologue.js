const splash=document.getElementById('arrival');
const skip=document.getElementById('arrival-skip');
const grant=document.getElementById('access-grant');
const surfaces=[dock,document.querySelector('.window-tools'),document.querySelector('main')];
const archiveName=profiles[who].name || '伊蕾希娅';
const $film=selector=>splash.querySelector(selector);
let introTimeline,finished=false,confirmed=false,embers,exposure;
const soundToggle=document.getElementById('arrival-sound');
const arrivalSound=createArrivalSound(soundToggle);
surfaces.forEach(surface=>surface.inert=true);
const accessPane = document.getElementById('archive-gate');
const gateSkip = document.getElementById('access-skip');
splash.dataset.edition = who === 0 ? 'eclipse' : 'campus';
const calibrationStatus = document.getElementById('cal-status');
const calibrationMarks = accessPane.querySelectorAll('.cal-mark');
let calibrationTimeline;

function lockIndex(index) {
  calibrationMarks[index].classList.add('is-locked');
  calibrationStatus.textContent = index === 2 ? '月蚀对齐' : '星位对齐　' + (index + 1) + ' / 3';
  if (index === 2) arrivalSound.cue('detent');
}

const instrument = accessPane.querySelector('.gate-instrument');

const outerRing = instrument.querySelector('.cal-outer');
const outerLockAngle = -60;
const vernierValue = accessPane.querySelector('.vernier-value');
const moveVernier = gsap.quickSetter('.vernier-carriage', 'xPercent');

function syncVernier() {
  const error = Number(gsap.getProperty(outerRing, 'rotation')) - outerLockAngle;
  moveVernier(error / 30 * 100);
  const tenths = Math.round(error * 10) / 10;
  vernierValue.textContent = (tenths > 0 ? '+' : '') + tenths.toFixed(1) + '°';
}
syncVernier();

function calibrateInstrument(click) {
  const dial = instrument.getBoundingClientRect();
  const pointer = click && click.detail > 0;
  const x = pointer ? (click.clientX - dial.left) / dial.width - .5 : 0;
  const y = pointer ? (click.clientY - dial.top) / dial.height - .5 : 0;
  const timeline = gsap.timeline({defaults:{ease:'power2.inOut'}});
  calibrationTimeline = timeline;
  timeline
    .fromTo('.seal-wave', {xPercent:x*100,yPercent:y*100,scale:.025,opacity:.95},
      {xPercent:0,yPercent:0,scale:.98,duration:.96,ease:'power1.out'}, 0)
    .to('.seal-wave', {opacity:0,duration:.52}, .44)
    .to('.seal-engraving,.seal-label', {opacity:0,duration:.32}, .08)
    .to('.cal-inner', {rotation:0,duration:.88}, .24)
    .to('.cal-middle', {rotation:120,duration:1.2}, .56)
    .to(outerRing, {rotation:outerLockAngle - 1.4,duration:1.18,onUpdate:syncVernier}, .82)
    .to(outerRing, {rotation:outerLockAngle,duration:.36,ease:'power2.out',onUpdate:syncVernier}, 2.06)
    .fromTo('.cal-shadow', {x:0,y:0,xPercent:17,yPercent:-7},
      {xPercent:0,yPercent:0,duration:1.1,immediateRender:false}, 1.32)
    .to('.cal-corona', {opacity:.95,duration:.8}, 1.62);
  [1.12,1.76,2.42].forEach((time,index) => {
    timeline.call(() => lockIndex(index), [], time);
  });
  timeline
    .call(() => { void speakStage('granted'); }, [], 2.42)
    .to('.cal-console', {opacity:.50,duration:.44}, 2.45)
    .to('.cal-ring,.cal-mark,.cal-limb,.cal-orbit,.cal-corona,#access-grant',
      {opacity:.26,duration:.55}, 2.68)
    .to('.seal-nib', {opacity:1,scaleY:.5,duration:.24}, 2.8)
    .to('.seal-nib', {x:9,y:-16,rotation:20,scaleY:1.15,duration:.66}, 2.98);
  return timeline;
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
  finished=true;calibrationTimeline?.kill();arrivalSound.dispose();stopIntroAudio();introTimeline?.kill();gsap.ticker.remove(renderEmbers);embers?.dispose();exposure?.dispose();splash.hidden=true;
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
  exposure=createArchiveFilm(canvas,strokeData,graphitePlate,$film('.gate-instrument'));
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

async function confirmArchive(click){
  if (finished || confirmed) return;
  confirmed = true;
  accessPane.dataset.step = 'calibrating';
  grant.disabled = true;
  calibrationStatus.textContent = '正在校准';
  gateSkip.focus({preventScroll:true});
  arrivalSound.unlock();
  arrivalSound.cue('engage');
  const alignment = calibrateInstrument(click);
  try {
    await Promise.all([alignment.then(), colorPlate.decode()]);
  } catch {
    if (finished) return;
    alignment.kill();
    gsap.set('.cal-ring,.cal-mark,.cal-limb,.cal-orbit,#access-grant,.cal-shadow,.cal-corona,.cal-console,.seal-wave,.seal-nib,.seal-engraving,.seal-label', {clearProps:'transform,opacity'});
    syncVernier();
    calibrationMarks.forEach(mark => mark.classList.remove('is-locked'));
    accessPane.dataset.step = 'ready';
    calibrationStatus.textContent = '壁纸载入失败，可重试或跳过开场。';
    grant.disabled = false;
    confirmed = false;
    grant.focus({preventScroll:true});
    return;
  }
  if (finished) return;
  skip.hidden = false;
  accessPane.inert = true;
  skip.focus({preventScroll:true});
  playFilm();
}
const colorPlate = $film('#film-color');
const graphitePlate = $film('#film-graphite');
graphitePlate.src = 'media/arrival/'+who+'-'+wallChoices[who]+'-ink.webp';
colorPlate.src = art[who];
splash.style.setProperty('--startup-wall','url('+colorPlate.src+')');
$film('#access-name').textContent=archiveName;
$film('#access-id').textContent = who === 0 ? 'EV–0001' : 'EV–0002';
$film('#gate-edition-title').textContent = titles[who];
skip.hidden = true;
document.addEventListener('keydown',arrivalKeys);
skip.onclick=gateSkip.onclick=finishArrival;
grant.onclick=event=>confirmArchive(event).catch(finishArrival);
reduced.addEventListener('change',()=>{if(reduced.matches)finishArrival()});
syncProfiles().then(()=>{if(!finished)$film('#access-name').textContent=profiles[who].name}).catch(()=>{});
if (!reduced.matches) {
  void prepareStrokes().catch(()=>{});
  void graphitePlate.decode().catch(()=>{});
}
if(reduced.matches)finishArrival();
else {
  accessPane.dataset.step = 'ready';
  // Native button focus stays available without painting a focus ring on first launch.
  grant.focus({preventScroll:true,focusVisible:false});
}
