const flagFields = {defaultImages:'images', defaultStickers:'stickers', defaultWeb:'webSearch', defaultSummary:'autoSummary'};
const chatFields = {
  defaultPersona:'personaId', defaultModel:'model', wakeWords:'wakeWords', keywordMatch:'keywordMatch',
  followupSeconds:'followupSeconds', historyMessages:'historyMessages', historyChars:'historyChars', memoryChars:'memoryChars', ...flagFields
};
const runtimeFields = ['codexPath','timeoutSeconds','allowedUsers','allowedGroups'];
const ids = [...Object.keys(chatFields), ...runtimeFields];
const split = value => value.trim().split(/[\s,，;；]+/u).filter(Boolean);

export function createSpacePreferences({$, options, modelOptions, personaOptions, config, account, state, saved, reload, refreshState, markDirty, notice, api}) {
  const form = $('settingsForm');
  let baseline = null, spaceAccount, modelEngine, submitting = false, changedBefore;

  function engine() {
    return state()?.web?.target?.engine ?? config()?.defaults?.engine ?? state()?.modelEngines?.defaultEngine ?? 'codex';
  }
  function value(id) {
    const field = $(id);
    return field.type === 'checkbox' ? field.checked : field.value;
  }
  function changes() {
    return baseline ? ids.filter(id => baseline[id] !== value(id)) : [];
  }
  function models(selected) {
    modelEngine = engine();
    const name = modelEngine === 'dsh' ? 'DSH' : 'Codex';
    options($('defaultModel'), [['','沿用引擎默认模型'], ...modelOptions(modelEngine).filter(([id]) => id)], selected ?? '');
    $('prefEngine').textContent = '当前默认引擎 · ' + name;
  }
  function fill(force = false) {
    const c = config();
    if (!c || (!force && (submitting || changes().length))) return;
    const d = c.defaults ?? {};
    spaceAccount = account();
    options($('defaultPersona'), personaOptions(), d.personaId ?? 'default');
    models(d.model ?? (engine() === 'codex' ? c.model : ''));
    $('wakeWords').value = (d.wakeWords ?? c.wakeWords ?? []).join('，');
    $('keywordMatch').value = d.keywordMatch ?? 'contains';
    for (const id of ['followupSeconds','historyMessages','memoryChars']) $(id).value = d[id] ?? c[id];
    $('historyChars').value = d.historyChars ?? 14000;
    for (const [id, key] of Object.entries(flagFields)) $(id).checked = d[key] ?? (key !== 'webSearch');
    for (const id of ['allowedUsers','allowedGroups']) $(id).value = (c[id] ?? []).join('\n');
    $('codexPath').value = c.codexPath;
    $('timeoutSeconds').value = c.timeoutSeconds;
    baseline = Object.fromEntries(ids.map(id => [id,value(id)]));
    paint();
  }

  function paint() {
    const s = state(), changed = changes();
    if (baseline && !submitting && engine() !== modelEngine && !changed.includes('defaultModel')) {
      models(config().defaults?.model ?? (engine() === 'codex' ? config().model : ''));
      baseline.defaultModel = value('defaultModel');
    }
    let reason = '';
    if (!s?.connections) reason = '等待读取微信空间状态。';
    else if (!s.connections.wechat?.accountId) reason = '请先在微信接入页核验账号。';
    else if (s.connections.wechat.accountId !== spaceAccount) reason = '微信空间已切换，请撤销旧空间的更改后再编辑。';
    else if (s.running) reason = '请先停止微信接收服务，再保存偏好。';
    else if (s.busy || s.maintenance?.length) reason = '请等待当前任务结束，再保存偏好。';
    else if (modelEngine !== engine()) reason = '默认引擎已切换，请撤销模型更改后重新选择。';
    $('prefFields').disabled = submitting;
    $('prefSaveBar').hidden = !changed.length && !submitting;
    $('prefCount').textContent = submitting ? (changed.length ? '正在保存偏好…' : '偏好已保存，正在检查引擎连接…') : '已修改 ' + changed.length + ' 项';
    $('prefReason').textContent = reason;
    $('prefUndo').disabled = submitting;
    $('saveSettings').disabled = submitting || !changed.length || !!reason;
    if (changedBefore !== Boolean(changed.length)) {
      changedBefore = Boolean(changed.length);
      markDirty(changedBefore);
    }
  }

  function fieldValue(id) {
    const v = value(id);
    if (['allowedUsers','allowedGroups','wakeWords'].includes(id)) return split(v);
    if ($(id).type === 'number') return Number(v);
    if (id === 'defaultModel') return v || null;
    return typeof v === 'string' ? v.trim() : v;
  }
  form.oninput = form.onchange = paint;
  form.addEventListener('invalid', e => {
    const fold = e.target.closest('details');
    if (fold) fold.open = true;
  }, true);
  $('prefUndo').onclick = () => fill(true);
  $('prefDisplay').onclick = () => $('openAppearance')?.click();
  const navigate = id => document.querySelector('#primaryNavigation [data-page="' + id + '"]')?.click();
  $('prefBackup').onclick = () => navigate('maintenance');
  $('prefChats').onclick = () => navigate('chats');
  form.onsubmit = async event => {
    event.preventDefault();
    if ($('saveSettings').disabled || !form.reportValidity()) return;
    if (changes().includes('wakeWords') && !fieldValue('wakeWords').length) {
      notice('请输入至少一个唤醒昵称。', true);
      $('wakeWords').focus();
      return;
    }
    const patch = {}, defaults = {};
    for (const id of changes()) {
      if (Object.hasOwn(chatFields,id)) defaults[chatFields[id]] = fieldValue(id);
      else patch[id] = fieldValue(id);
    }
    submitting = true;
    paint();
    try {
      await api('settings', {config:patch, defaultChanges:defaults, forEngine:modelEngine, spaceAccount});
    } catch (error) {
      submitting = false;
      paint();
      notice('偏好未保存 · ' + error.message, true);
      return;
    }
    saved(patch,defaults);
    fill(true);
    let message = '微信空间偏好已保存。';
    try { await api('connect', {}); }
    catch (error) { message += ' 引擎重连未完成 · ' + error.message; }
    try { await reload(); }
    catch { message += ' 工作台数据待刷新。'; }
    finally {
      submitting = false;
      fill(true);
      notice(message);
      await refreshState().catch(() => {});
    }
  };
  return {fill,paint};
}
