export async function installAppearance({api,notice}) {
  const opener=document.createElement('button');
  opener.id='openAppearance';
  opener.type='button';
  opener.title='工作台显示';
  opener.setAttribute('aria-label','工作台显示');
  opener.setAttribute('aria-haspopup','dialog');
  opener.innerHTML='<svg class="icon" aria-hidden="true"><use href="/icons.svg#appearance"></use></svg><span>显示</span>';
  document.querySelector('.topbar-actions').append(opener);

  const dialog=document.createElement('dialog');
  dialog.className='appearance-dialog station-display';
  dialog.setAttribute('aria-labelledby','appearanceTitle');
  dialog.innerHTML=`<form>
    <h2 id="appearanceTitle">工作台显示</h2>
    <fieldset class="display-theme"><legend>配色</legend>
      <label><input type="radio" name="theme" value="dark">深色</label>
      <label><input type="radio" name="theme" value="light">浅色</label>
    </fieldset>
    <label class="display-check"><span>减少动效<small id="motionHint">减少工作台切页和星仪动画</small></span><input type="checkbox" name="reduceMotion"></label>
    <label class="display-check"><span>低特效模式<small>使用实色面板，同时减少动效</small></span><input type="checkbox" name="lowEffects"></label>
    <details><summary>玻璃材质</summary>
      <fieldset class="display-sliders">
        <label>面板不透明度 <output for="displayOpacity"></output><input id="displayOpacity" name="opacity" type="range" min="45" max="96"></label>
        <label>玻璃磨砂 <output for="displayBlur"></output><input id="displayBlur" name="blur" type="range" min="0" max="32"></label>
      </fieldset>
    </details>
    <p class="display-error" role="alert" hidden></p>
    <footer><button type="button" class="quiet" id="cancelAppearance">取消</button><button type="submit" class="primary" id="saveAppearance">保存</button></footer>
  </form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'), fields=form.elements;
  const system=matchMedia('(prefers-reduced-motion: reduce)');
  const error=dialog.querySelector('.display-error');
  let saved, saving=false;

  function apply(p) {
    window.xyTheme.set(p.theme);
    const style=document.documentElement.style;
    style.setProperty('--glass-opacity',p.opacity/100);
    style.setProperty('--glass-blur',p.blur+'px');
    document.body.classList.toggle('low-effects',p.lowEffects);
    document.body.classList.toggle('reduced-motion',p.reduceMotion||p.lowEffects||system.matches);
  }
  window.xyMotionDisabled=()=>document.body.classList.contains('reduced-motion');
  function values() {
    return {theme:fields.theme.value,opacity:fields.opacity.valueAsNumber,blur:fields.blur.valueAsNumber,
      reduceMotion:fields.reduceMotion.checked,lowEffects:fields.lowEffects.checked};
  }
  function preview() {
    const p=values();
    apply(p);
    dialog.querySelector('output[for=displayOpacity]').value=p.opacity+'%';
    dialog.querySelector('output[for=displayBlur]').value=p.blur+' px';
    dialog.querySelector('.display-sliders').disabled=p.lowEffects;
    fields.reduceMotion.disabled=system.matches||p.lowEffects;
    dialog.querySelector('#motionHint').textContent=system.matches?'系统已开启减少动效':p.lowEffects?'低特效模式已减少动效':'减少工作台切页和星仪动画';
  }
  function fill() {
    fields.theme.value=saved.theme;
    for(const key of ['opacity','blur'])fields[key].value=saved[key];
    for(const key of ['reduceMotion','lowEffects'])fields[key].checked=saved[key];
    preview();
  }
  opener.disabled=true;
  opener.onclick=()=>{
    fill();
    error.hidden=true;
    dialog.querySelector('details').open=false;
    dialog.showModal();
  };
  form.oninput=preview;
  system.addEventListener('change',()=>{if(dialog.open)preview();else if(saved)apply(saved);});
  dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
  dialog.addEventListener('close',()=>apply(saved));
  dialog.querySelector('#cancelAppearance').onclick=()=>dialog.close();
  form.onsubmit=async event=>{
    event.preventDefault();
    if(saving)return;
    saving=true;
    form.inert=true;
    try {
      saved=await api('appearance',values());
      dialog.close();
      notice('工作台显示已保存。');
    } catch(e) {
      error.textContent=e.message;
      error.hidden=false;
    } finally {
      saving=false;
      form.inert=false;
    }
  };
  saved=await api('appearance');
  apply(saved);
  opener.disabled=false;
}
