const dock = document.querySelector('.moon-dock');
const light = document.createElement('i');
light.className = 'dock-light'; light.setAttribute('aria-hidden','true'); dock.prepend(light);
function alignDock(animate) {
  const tab = dock.querySelector('.on');
  if(!tab) return;
  const coords = {x:tab.offsetLeft, width:tab.offsetWidth};
  if(animate && !reduced.matches) gsap.to(light,{...coords,duration:.24,ease:'power3.out',overwrite:true});
  else gsap.set(light,coords);
}
new MutationObserver(()=>alignDock(true)).observe(dock,{subtree:true,attributes:true,attributeFilter:['aria-pressed']});
new ResizeObserver(()=>alignDock(false)).observe(dock);
alignDock(false);

function stopCoast() { coast?.kill(); coast=null; }
function setAngle(angle) {globeAngle=angle;placeStars();drawOnce();}
orbit.addEventListener('pointerdown',event=>{
  if(event.button!==0 || !event.isPrimary || event.target.closest('[data-star]')) return;
  stopCoast();
  dragState={id:event.pointerId,x:event.clientX,time:event.timeStamp,velocity:0};
  orbit.setPointerCapture(event.pointerId);
});
orbit.addEventListener('pointermove',event=>{
  if(dragState?.id!==event.pointerId)return;
  const delta=(event.clientX-dragState.x)*Math.PI/Math.max(180,orbit.clientWidth*.6);
  dragState.velocity=delta/Math.max(12,event.timeStamp-dragState.time);
  dragState.x=event.clientX;dragState.time=event.timeStamp;
  setAngle(globeAngle+delta);
});
function release(event){
  if(dragState?.id!==event.pointerId)return;
  const velocity=event.type==='pointerup' && event.timeStamp-dragState.time<90 ? dragState.velocity:0;
  dragState=null;
  if(Math.abs(velocity)<.0001 || reduced.matches)return;
  const motion={angle:globeAngle};
  coast=gsap.to(motion,{angle:globeAngle+gsap.utils.clamp(-.55,.55,velocity*90),duration:.36,ease:'power3.out',onUpdate:()=>setAngle(motion.angle),onComplete:()=>{coast=null}});
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])orbit.addEventListener(type,release);
orbit.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();stopCoast();setAngle(globeAngle+(event.key==='ArrowLeft'?-.16:.16));
});
reduced.addEventListener('change',()=>{stopCoast();alignDock(false)});

const modalOpen=new MutationObserver(()=>{
  if(collection.open && !reduced.matches) gsap.fromTo(collection,{opacity:.55,y:8},{opacity:1,y:0,duration:.2,ease:'power3.out',overwrite:true,clearProps:'opacity,transform'});
});
modalOpen.observe(collection,{attributes:true,attributeFilter:['open']});
