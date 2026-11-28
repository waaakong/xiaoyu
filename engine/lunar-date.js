const cnDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'});
export const localDay=()=>cnDay.format(new Date());
const iso=d=>d.toISOString().slice(0,10);
const utc=value=>new Date(value+'T12:00:00Z');
const monthNames=Array.from({length:12},(_,i)=>(i+1)+' 月');
const formatDay=s=>s.replace(/^(\d+)-(\d+)-(\d+)$/,(_,y,m,d)=>y+'年'+Number(m)+'月'+Number(d)+'日');

export function lunarDateButton({node,api,value,choose,range,title='选择日期',optional=false}){
  const trigger=node('button','ld-trigger');
  trigger.type='button';trigger.setAttribute('aria-haspopup','dialog');
  function label(){
    trigger.replaceChildren(node('span','ld-mark','☾'),node('span','',value?formatDay(value):title),node('span','ld-chevron','⌄'));
    trigger.setAttribute('aria-label',title+'，'+(value?formatDay(value):'未选择'));
  }
  label();
  trigger.onclick=()=>{
    if(trigger.getAttribute('aria-expanded')==='true')return;
    const current=localDay();let cursor=utc(value||current),shown='',sequence=0;
    const dialog=node('dialog','ld-dialog'),head=node('header','ld-heading'),h=node('h2','',title);
    const controls=node('div','ld-month'),week=node('div','ld-week'),grid=node('div','ld-grid'),foot=node('footer','ld-foot');
    dialog.setAttribute('aria-label',title);
    function action(text,fn,name=text){
      const b=node('button','quiet',text);b.type='button';b.title=name;b.setAttribute('aria-label',name);b.onclick=fn;return b;
    }
    function pick(date){
      value=date;label();dialog.close();choose(date);
    }
    head.append(h,action('×',()=>dialog.close(),'关闭日历'));
    const year=node('input'),month=node('select');
    year.type='number';year.min=1;year.max=9999;year.setAttribute('aria-label','年份');month.setAttribute('aria-label','月份');month.dataset.nativeSelect='true';
    monthNames.forEach((m,i)=>{const o=node('option','',m);o.value=i;month.append(o);});
    function moveMonth(delta){
      const day=cursor.getUTCDate();cursor.setUTCDate(1);cursor.setUTCMonth(cursor.getUTCMonth()+delta);
      if(cursor.getUTCFullYear()<1||cursor.getUTCFullYear()>9999){cursor.setUTCMonth(cursor.getUTCMonth()-delta);return;}
      const end=new Date(cursor);end.setUTCMonth(end.getUTCMonth()+1,0);
      cursor.setUTCDate(Math.min(day,end.getUTCDate()));draw();
    }
    year.onchange=()=>{if(!year.value||!year.checkValidity()){year.value=cursor.getUTCFullYear();return;}cursor.setUTCDate(1);cursor.setUTCFullYear(Number(year.value));draw();};
    month.onchange=()=>{cursor.setUTCDate(1);cursor.setUTCMonth(Number(month.value));draw();};
    controls.append(action('‹',()=>moveMonth(-1),'上个月'),year,month,action('›',()=>moveMonth(1),'下个月'));
    for(const day of '一二三四五六日')week.append(node('span','',day));
    function draw(focus=false){
      const active=iso(cursor),prefix=active.slice(0,7),oldMonth=shown;shown=prefix;
      year.value=cursor.getUTCFullYear();month.value=cursor.getUTCMonth();grid.replaceChildren();
      const start=utc(prefix+'-01'),count=new Date(start);count.setUTCMonth(count.getUTCMonth()+1,0);
      const blanks=(start.getUTCDay()+6)%7;
      for(let i=0;i<blanks;i++)grid.append(node('span'));
      for(let day=1;day<=count.getUTCDate();day++){
        const date=prefix+'-'+String(day).padStart(2,'0'),cell=action(String(day),()=>pick(date),formatDay(date));
        cell.dataset.date=date;cell.tabIndex=date===active?0:-1;cell.setAttribute('aria-pressed',String(date===value));
        if(date===current)cell.setAttribute('aria-current','date');grid.append(cell);
      }
      if(focus)grid.querySelector('[tabindex="0"]')?.focus();
      if(prefix!==oldMonth)loadMarks(prefix);
      else paintMarks();
    }
    let marks=new Set();
    function paintMarks(){
      for(const cell of grid.querySelectorAll('button')){
        const has=marks.has(cell.dataset.date);cell.classList.toggle('ld-has',has);
        cell.setAttribute('aria-label',formatDay(cell.dataset.date)+(has?'，有日记':''));
      }
    }
    const legend=node('small','ld-legend','有日记');
    async function loadMarks(prefix){
      marks=new Set();const request=++sequence;legend.hidden=true;
      if(!range)return;
      try{
        const rows=await api('notebook/dates?'+new URLSearchParams({month:prefix,...range()}));
        if(request!==sequence||!dialog.open)return;
        marks=new Set(rows);legend.hidden=!marks.size;paintMarks();
      }catch{ /* Date selection is available when the index cannot be read. */ }
    }
    grid.onkeydown=e=>{
      const key=e.key,day=e.target.dataset.date;if(!day)return;
      const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-((utc(day).getUTCDay()+6)%7),End:6-(utc(day).getUTCDay()+6)%7}[key];
      if(delta===undefined&&!['PageUp','PageDown'].includes(key))return;
      e.preventDefault();cursor=utc(day);
      if(delta===undefined){moveMonth(key==='PageUp'?-1:1);grid.querySelector('[tabindex="0"]')?.focus();}
      else {cursor.setUTCDate(cursor.getUTCDate()+delta);if(cursor.getUTCFullYear()<1||cursor.getUTCFullYear()>9999)cursor=utc(day);draw(true);}
    };
    foot.append(legend);if(optional)foot.append(action('清除',()=>pick('')));
    foot.append(action('今天',()=>pick(current),'选择今天'));
    dialog.append(head,controls,week,grid,foot);
    document.body.append(dialog);trigger.setAttribute('aria-expanded','true');dialog.showModal();draw(true);
    dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}};
    dialog.onclose=()=>{sequence++;trigger.setAttribute('aria-expanded','false');dialog.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});};
  };
  return trigger;
}
