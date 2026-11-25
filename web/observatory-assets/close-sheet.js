// The main process owns the close decision; this dialog only returns the user's choice.
window.showVesperCloseSheet = function(kind) {
  const dialog=document.getElementById('close-sheet');
  const panel=dialog.querySelector('form');
  const draft=kind==='draft';
  dialog.querySelector('#close-heading').textContent=draft?'有未保存的修改':'关闭观测台窗口？';
  dialog.querySelector('.close-options').hidden=draft;
  dialog.querySelector('.draft-description').hidden=!draft;
  dialog.querySelector('.close-foot label').hidden=draft;
  dialog.querySelector('.close-discard').hidden=!draft;
  dialog.querySelector('.close-cancel').textContent=draft?'继续编辑':'取消';
  const remember=dialog.querySelector('#remember-close');
  remember.checked=false;
  dialog.returnValue='cancel';
  const previous=document.activeElement;
  const finish=(value)=>{
    if(dialog.dataset.leaving)return;
    dialog.dataset.leaving='true';
    const end=()=>{if(dialog.open)dialog.close(value)};
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){end();return}
    panel.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(5px)'}],{duration:110,easing:'ease-in'}).finished.then(end,end);
  };
  panel.onsubmit=e=>{e.preventDefault();finish(e.submitter?.value||'cancel')};
  dialog.oncancel=e=>{e.preventDefault();finish('cancel')};
  dialog.onclick=e=>{if(e.target===dialog)finish('cancel')};
  dialog.onkeydown=e=>{e.stopPropagation()};
  return new Promise(resolve=>{
    dialog.addEventListener('close',()=>{
      delete dialog.dataset.leaving;
      if(previous?.isConnected)previous.focus({preventScroll:true});
      resolve({action:dialog.returnValue,remember:remember.checked});
    },{once:true});
    dialog.showModal();
    (draft?dialog.querySelector('.close-cancel'):dialog.querySelector('[value=tray]')).focus({preventScroll:true});
  });
};
