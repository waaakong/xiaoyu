let introPlayer, introPlayback=0, cancelIntroPlayback;
function introVoiceEnabled(id) {
  return localStorage.getItem('vesper.intro-voice.' + id) !== 'off';
}
function stopIntroAudio() {
  introPlayback++;
  cancelIntroPlayback?.();
}
async function playIntroVoice(id, stage='preview', voiceState) {
  stopIntroAudio();
  const attempt=introPlayback;
  const bytes=await window.observatory.readIntroVoice(id,stage);
  if(!bytes || attempt!==introPlayback)return;
  const url=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));
  const player=new Audio(url);
  introPlayer=player;
  return new Promise((resolve,reject)=>{
    const settle=error=>{
      clearTimeout(timeout);
      player.onended=player.onerror=player.onplaying=null;
      cancelIntroPlayback=undefined;
      introPlayer=null;
      player.pause();player.removeAttribute('src');player.load();
      URL.revokeObjectURL(url);
      voiceState?.(false);
      if(error)reject(error);else resolve();
    };
    // A failed audio device must never hold the launch screen indefinitely.
    const timeout=setTimeout(()=>{if(introPlayer===player)settle();},Math.max(4000,bytes.length/48+3500));
    cancelIntroPlayback=()=>settle();
    player.onplaying=()=>voiceState?.(true);
    player.onended=()=>settle();
    player.onerror=()=>settle(Error('缓存音频播放失败'));
    player.play().catch(error=>{if(introPlayer===player)settle(error);});
  });
}
function introVoiceSettings(id) {
  const section = el('details', null, 'intro-voice-settings');
  const summary = el('summary','开场语音');
  const line = el('blockquote');
  const status = el('p','正在读取本地缓存…');
  status.setAttribute('role','status');
  const controls = el('div',null,'intro-voice-controls');
  const enabled = el('input');
  enabled.type = 'checkbox';
  enabled.checked = introVoiceEnabled(id);
  const label = el('label');
  label.append(enabled,document.createTextNode('启动时播放'));
  enabled.onchange = () => {
    localStorage.setItem('vesper.intro-voice.' + id, enabled.checked ? 'on' : 'off');
    if (!enabled.checked) stopIntroAudio();
  };
  const button = text => { const b=el('button',text); b.type='button'; return b; };
  const preview = button('试听缓存');
  const generate = button('生成语音');
  const confirm = button('确认使用 BreezeBlue 额度合成');
  const cancel = button('取消');
  const confirmation = el('div',null,'intro-voice-confirm');
  confirmation.append(el('p','确认后将分别合成放行提示和片尾欢迎语，共两次 BreezeBlue 合成请求，可能消耗账号额度。两句都成功后更新本机缓存。'),confirm,cancel);
  confirmation.hidden = true;
  preview.disabled = generate.disabled = true;
  generate.onclick = () => { confirmation.hidden = false; generate.disabled = true; confirm.focus(); };
  cancel.onclick = () => { confirmation.hidden = true; generate.disabled = false; generate.focus(); };
  function show(state) {
    line.textContent = state.text;
    status.textContent = state.cached ? '已缓存 · 启动和试听均从本机播放' : '尚未生成。请先在工作台「语音与音色」中配置 BreezeBlue 并绑定当前人格。';
    generate.textContent = state.cached ? '重新生成语音' : '生成语音';
    preview.disabled = !state.cached;
    generate.disabled = false;
  }
  confirm.onclick = async () => {
    confirm.disabled = cancel.disabled = true;
    status.textContent = '正在合成，请稍候…';
    try { show(await window.observatory.generateIntroVoice(id,true)); }
    catch (error) { status.textContent = '合成失败：' + String(error.message).replace(/^.*?Error: /,''); }
    finally {
      confirm.disabled = cancel.disabled = generate.disabled = false;
      confirmation.hidden = true;
      if (section.isConnected) generate.focus();
    }
  };
  preview.onclick = () => playIntroVoice(id).catch(()=>{status.textContent='缓存音频播放失败。'});
  controls.append(label,preview,generate);
  section.append(summary,line,status,controls,confirmation);
  window.observatory.introVoiceState(id).then(show).catch(()=>{ status.textContent='无法读取本机语音缓存。'; });
  return section;
}
