// Keep the SVG nodes as the accessible input surface above the optical layer.
const orbit = document.querySelector('.orbit');
const stage = document.querySelector('.stage');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let focus = -1, frame = 0, renderer, material, scene, camera, textures = [], transition;
const mouse = {x:0,y:0}, aim = {x:0,y:0};
function highlight(i){
  if(i===focus)return;
  const previous=focus;focus=i;activeMemoryStar=i;placeStars();
  if(window.gsap&&!reduced.matches) {
    for(const index of [previous,i]){const light=skyFrame.buttons[index]?.querySelector('.starlight');if(light)gsap.to(light,{scale:index===i?1.5:1,transformOrigin:'50% 50%',duration:.25,overwrite:true})}
  }
  drawOnce();
}
for(const [on,off] of [['pointerover','pointerout'],['focusin','focusout']]){
  orbit.addEventListener(on,e=>{const b=e.target.closest('[data-star]');if(b)highlight(+b.dataset.star)});
  orbit.addEventListener(off,e=>{if(e.target.closest('[data-star]')&&!e.relatedTarget?.closest?.('[data-star]'))highlight(-1)});
}
stage.addEventListener('pointermove',e=>{if(reduced.matches)return;const r=stage.getBoundingClientRect();aim.x=(e.clientX-r.left)/r.width-.5;aim.y=(e.clientY-r.top)/r.height-.5});
stage.addEventListener('pointerleave',()=>{aim.x=0;aim.y=0});
function makeLens(){
 if(!window.THREE)return;
 try{
   renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
   renderer.setClearColor(0,0);renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
   renderer.domElement.setAttribute('aria-hidden','true');orbit.prepend(renderer.domElement);
   scene=new THREE.Scene();camera=new THREE.Camera();
   textures=wallpaperNames.map((names,p)=>names.map((_,i)=>new THREE.TextureLoader().load(wallURL(p,i),()=>{resize();drawOnce()})));
   const vec=(x=0,y=0)=>new THREE.Vector2(x,y);
   material=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,uniforms:{
     turn:{value:0},sz:{value:vec(1,1)},radius:{value:100},pointer:{value:vec()},
     photo:{value:textures[who][wallChoices[who]]},uv0:{value:vec()},uvSize:{value:vec(1,1)}},
   vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`varying vec2 v;uniform float turn;uniform vec2 sz,pointer,uv0,uvSize;uniform float radius;uniform sampler2D photo;
void main(){vec2 p=(v-.5)*sz/radius;float d=length(p); if(d>1.045)discard;
float z=sqrt(max(0.,1.-d*d));float rim=pow(1.-z,3.);
float a=atan(p.y,p.x);float crescent=pow(max(0.,cos(a-2.15-pointer.x*.18)),6.);
float glint=exp(-abs(d-.965)*100.)*crescent;float edge=exp(-abs(d-1.)*130.);
vec2 uv=clamp(uv0+v*uvSize+p*(.016+.085*rim),.002,.998);vec3 backdrop=texture2D(photo,uv).rgb;
vec3 normal=normalize(vec3(p,z));vec3 light=normalize(vec3(-.62,.75,.52));
float illumination=.5+.5*dot(normal,light);
vec3 glass=mix(vec3(.075,.055,.115),backdrop,.42+.19*illumination);
// Rotate a faint belt of dust in sphere space; the glass rim stays anchored to the light.
vec3 inner=vec3(normal.x*cos(turn)-normal.z*sin(turn),normal.y,normal.x*sin(turn)+normal.z*cos(turn));
float belt=inner.y*.9+inner.x*.42+.13*sin(4.*inner.z);
float cloud=exp(-18.*abs(belt))*(.50+.25*sin(9.*inner.x+4.*inner.z)+.19*sin(16.*inner.z));
glass+=vec3(.32,.22,.43)*cloud*z;
float reflection=dot(normal,normalize(vec3(-.54+pointer.x*.12,.62+pointer.y*.09,.56)));
glass+=vec3(.80,.77,1.)*(.13*pow(max(0.,reflection),11.)+.23*pow(max(0.,reflection),82.));
glass+=vec3(.43,.30,.58)*rim+vec3(.96,.82,1.)*(glint*.7+edge*.5);
gl_FragColor=vec4(glass,(1.-smoothstep(.997,1.028,d))*.91);}`});
   scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),material));
   orbit.classList.add('ready');
 }catch{renderer?.dispose();renderer=null;orbit.classList.remove('ready')}
}
function resize(){
 if(page==='home' && skyFrame){skyFrame.compact=innerWidth<=760;skyFrame.widths=skyFrame.labels.map(t=>t.getComputedTextLength());placeStars()}
 if(!renderer||!material||page!=='home')return;
 const r=orbit.getBoundingClientRect(), h=document.querySelector('#hero').getBoundingClientRect();
 if(!r.width||!r.height)return;
 const s=Math.min(r.width/560,r.height/460);
 renderer.setSize(r.width,r.height,false);
 const u=material.uniforms;u.sz.value.set(r.width,r.height);u.radius.value=195*s;
 const tex=textures[who][wallChoices[who]];u.photo.value=tex;if(tex?.image){const scale=Math.max(h.width/tex.image.width,h.height/tex.image.height),w=tex.image.width*scale,hh=tex.image.height*scale;u.uvSize.value.set(r.width/w,r.height/hh);u.uv0.value.set((r.left-h.left+(w-h.width)*.58)/w,1-(r.bottom-h.top+(hh-h.height)*.36)/hh)}
 drawOnce();
}
let last=0;
function drawOnce(){
 if(page!=='home'||document.hidden)return;
 mouse.x+=(aim.x-mouse.x)*.12;mouse.y+=(aim.y-mouse.y)*.12;
 const px=reduced.matches?0:mouse.x,py=reduced.matches?0:mouse.y;
 if(!renderer||!material)return;
 const u=material.uniforms;u.pointer.value.set(px,-py);u.turn.value=globeAngle;
 renderer.render(scene,camera);
}
function tick(now){frame=0;if(page!=='home'||immersive||document.hidden||reduced.matches)return;
 if(now-last>=32){if(activeMemoryStar<0 && !dragState && !coast){const dt=Math.min(.12,(now-last)*.001);globeAngle=(globeAngle+dt*Math.PI*2/fullTurnSeconds)%(Math.PI*2)}last=now;placeStars();drawOnce()}frame=requestAnimationFrame(tick)}
function sync(){cancelAnimationFrame(frame);frame=0;resize();if(page==='home'&&!immersive&&!document.hidden&&!reduced.matches){last=performance.now();frame=requestAnimationFrame(tick)}}
let dragState=null,coast=null;
let prevPage='',prevWho=-1;
const baseRender=render;
render=function(){
 baseRender();focus=-1;document.querySelector('.bookwrap').style.setProperty('--scene','url('+art[who]+')');
 const changed=page!==prevPage||who!==prevWho;prevPage=page;prevWho=who;sync();
 if(changed && window.gsap&&!reduced.matches){transition?.progress(1).kill();transition=gsap.timeline();
 if(page==='desk'){transition.fromTo('.desk-body',{opacity:.72,y:8},{opacity:1,y:0,duration:.24,clearProps:'opacity,transform'})}
 else if(page==='home'){transition.fromTo('.world',{opacity:.62},{opacity:1,duration:.6})}
 else if(page!=='desk'){transition.fromTo('#right',{rotationY:-11,x:-4,opacity:.64},{rotationY:0,x:0,opacity:1,duration:.48,ease:'power3.out',clearProps:'transform,opacity'}).fromTo('#left',{opacity:.75},{opacity:1,duration:.38},0)}}
};
if(location.hash==='#desk')page='desk';
makeLens();render();new ResizeObserver(resize).observe(orbit);document.addEventListener('visibilitychange',sync);reduced.addEventListener('change',()=>{transition?.progress(1);sync()});

