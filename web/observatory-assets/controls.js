function makeDeskField(field,value,changed) {
  const toggle = field.options.length===2 && ['关闭','停用'].includes(field.options[1]) && ['图片理解','反思方式'].includes(field.name);
  const wrapper=el('div',null,'desk-control');
  const input=el(toggle?'input':field.kind==='='?'select':field.kind==='~'?'textarea':'input');
  const label=el('label',field.name);
  input.id='control-'+field.name;label.htmlFor=input.id;
  if(toggle){
    input.type='checkbox';input.checked=value===field.options[0];
    const line=el('label',null,'check-line');
    line.htmlFor=input.id;
    const caption=el('span',input.checked?field.options[0]:field.options[1]);
    input.oninput=()=>{const v=field.options[input.checked?0:1];caption.textContent=v;changed(v)};
    line.append(input,caption);wrapper.append(label,line);return wrapper;
  }
  if(input.tagName==='SELECT')for(const option of field.options)input.append(new Option(option,option));
  if(field.name==='日期')input.type='date';
  if(field.name==='时间')input.type='time';
  input.value=value;input.oninput=()=>changed(input.value);wrapper.append(label,input);
  if(input.type==='date')addCalendar(wrapper,input);
  return wrapper;
}

function addCalendar(wrapper,input) {
  const trigger=deskButton('▦',()=>calendar.togglePopover(),'date-trigger');
  trigger.setAttribute('aria-label','打开日历');trigger.setAttribute('aria-haspopup','dialog');
  const calendar=el('div',null,'moon-calendar');calendar.popover='auto';
  calendar.setAttribute('role','dialog');calendar.setAttribute('aria-label','选择日期');
  const row=el('div',null,'date-line');row.append(input,trigger);wrapper.append(row,calendar);
  let month;
  const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  function pick(date){input.value=date?dateKey(date):'';input.dispatchEvent(new Event('input',{bubbles:true}));calendar.hidePopover();trigger.focus()}
  function shift(delta){month=new Date(month.getFullYear(),month.getMonth()+delta,1);draw();calendar.querySelector(delta<0?'[aria-label="上个月"]':'[aria-label="下个月"]').focus()}
  function draw(){
    const head=el('div',null,'calendar-head'),prev=deskButton('‹',()=>shift(-1)),next=deskButton('›',()=>shift(1));
    prev.setAttribute('aria-label','上个月');next.setAttribute('aria-label','下个月');
    head.append(prev,el('b',month.getFullYear()+' 年 '+(month.getMonth()+1)+' 月'),next);
    const grid=el('div',null,'calendar-grid');for(const day of '一二三四五六日')grid.append(el('small',day));
    const first=new Date(month.getFullYear(),month.getMonth(),1);
    const last=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
    for(let i=0;i<(first.getDay()+6)%7;i++)grid.append(el('span'));
    for(let day=1;day<=last;day++){
      const date=new Date(month.getFullYear(),month.getMonth(),day),iso=dateKey(date);
      const b=deskButton(String(day),()=>pick(date));b.setAttribute('aria-label',iso);b.setAttribute('aria-pressed',String(iso===input.value));
      if(iso===dateKey(new Date()))b.setAttribute('aria-current','date');grid.append(b);
    }
    const foot=el('div',null,'calendar-actions');foot.append(deskButton('清空',()=>pick(null)),deskButton('今天',()=>pick(new Date())));
    calendar.replaceChildren(head,grid,foot);
  }
  calendar.addEventListener('beforetoggle',event=>{
    const open=event.newState==='open';trigger.setAttribute('aria-expanded',String(open));if(!open)return;
    month=input.value?new Date(input.value+'T12:00:00'):new Date();draw();
    const box=row.getBoundingClientRect();
    calendar.style.left=Math.max(8,Math.min(innerWidth-268,box.right-260))+'px';
    calendar.style.top=Math.max(8,box.bottom+302<innerHeight?box.bottom+5:box.top-296)+'px';
  });
  calendar.addEventListener('toggle',()=>{if(calendar.matches(':popover-open'))(calendar.querySelector('[aria-pressed=true]')||calendar.querySelector('[aria-current=date]')||calendar.querySelector('.calendar-grid button')).focus()});
  calendar.onkeydown=e=>{if(e.key==='Escape')trigger.focus();if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)&&e.target.parentElement.className==='calendar-grid'){e.preventDefault();const days=[...calendar.querySelectorAll('.calendar-grid button')],step={ArrowRight:1,ArrowLeft:-1,ArrowUp:-7,ArrowDown:7}[e.key];days[Math.max(0,Math.min(days.length-1,days.indexOf(e.target)+step))].focus()}};
}
