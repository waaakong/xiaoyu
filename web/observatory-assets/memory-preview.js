function memoryLayout(count){
 const turn=Math.PI*(3-Math.sqrt(5));
 return Array.from({length:count},(_,i)=>[Math.asin(1-2*(i+.5)/count),i*turn+.44]);
}

// Work in the SVG coordinate system so collision checks also follow responsive scaling.
function positionNames(frame,points,active){
 const visible=new Set(),boxes=[],small=frame.compact,limit=small?4:7;
 const candidates=points.map(([x,y,z],i)=>({x,y,z,i,priority:(i===active?8:0)+z+(frame.visible.has(i)?.18:0)}))
   .filter(p=>p.i===active||p.z>.16).sort((a,b)=>b.priority-a.priority);
 const hits=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
 for(const {x,y,z,i} of candidates){
   if(visible.size>=limit)break;
   const label=frame.labels[i],width=frame.widths[i],height=small?18:15;
   const positions=[[0,16],[0,-13],[width/2+7,3],[-width/2-7,3]];
   let choice=null;
   for(const [dx,dy] of positions){
     const box={x:x+dx-width/2-3,y:y+dy-height/2-2,w:width+6,h:height+4};
     if(box.x<10||box.x+box.w>550||box.y<12||box.y+box.h>446)continue;
     if(i!==active&&(hits(box,{x:247,y:200,w:66,h:61})||points.some(([px,py,pz],j)=>j!==i&&pz>0&&hits(box,{x:px-3,y:py-3,w:6,h:6}))))continue;
     if(!boxes.some(b=>hits(box,b))){choice={dx,dy,box};break;}
   }
   if(!choice)continue;
   visible.add(i);boxes.push(choice.box);
   label.setAttribute('x',(x+choice.dx).toFixed(1));label.setAttribute('y',(y+choice.dy).toFixed(1));
   label.classList.toggle('tracked',i===active);
 }
 for(const i of frame.visible)if(!visible.has(i))frame.labels[i].classList.remove('shown');
 for(const i of visible)if(!frame.visible.has(i))frame.labels[i].classList.add('shown');
 frame.visible=visible;
}
let memoryFilter='';
function appendMemoryShelf(left,right){
 const data=records[who], item=data[sel];
 left.append(el('p',variants[who]+' · '+data.length+' 条记忆','introcopy'));
 if(!item){right.append(el('span','MEMORIA','label'),el('h1','尚无记忆'),el('p','当前人格的记忆档案为空。','entrytext'),deskButton('返回观测台',()=>go('home'),'back'));return}
 const search=el('input');search.type='search';search.placeholder='查找星名、类型或正文';search.setAttribute('aria-label',search.placeholder);search.value=memoryFilter;
 const list=el('div',null,'entries memory-shelf');
 function fill(){
   list.replaceChildren();const q=memoryFilter.trim().toLowerCase();
   data.forEach((a,i)=>{if(!a.slice(0,3).join(' ').toLowerCase().includes(q))return;
     const b=el('button');b.classList.toggle('on',i===sel);b.setAttribute('aria-current',String(i===sel));b.append(el('i',String(i+1).padStart(2,'0')),el('span',a[0]),el('small',a[1]));b.onclick=()=>{const top=list.scrollTop;sel=i;render();document.querySelector('.memory-shelf').scrollTop=top};list.append(b);
   });if(!list.children.length)list.append(el('p','未找到匹配的记忆','source'));
 }
 search.oninput=()=>{memoryFilter=search.value;fill()};left.append(search,list);fill();
 const selected=list.querySelector('.on');if(selected)list.scrollTop=Math.max(0,selected.offsetTop-list.clientHeight/2);
 right.append(el('span','MEMORIA　/　'+item[1],'label'),el('h1',item[0]),el('hr'),el('p',item[2],'entrytext'),el('p','来源 · '+item[3],'source'));
 const back=el('button','← 回到记忆天球','back');back.onclick=()=>go('home');right.append(back);
}
