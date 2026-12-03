const destinations = {
  wechat: ['微信接入', 'wechatConnection'],
  codex: ['引擎与额度', 'engines'],
  dsh: ['引擎与额度', 'engines'],
  voice: ['语音与音色', 'voice']
};
const components = {python: 'basic', speech: 'speech'};
const engineNames = {codex: 'Codex', dsh: 'DSH'};
const descriptions = {
  node: '观测台随附的运行时',
  wechat: '桌面客户端与聊天通道',
  dsh: '在引擎与额度中配置本机 DSH 桥接。',
  codex: '使用本机 Codex 登录',
  edge: '视频浏览使用独立的浏览器资料目录。',
  voice: '云端语音合成，使用服务商额度。'
};
const $ = id => document.getElementById(id);
function element(tag, cls, text) {
  const el = document.createElement(tag);
  el.className = cls;
  if (text) el.textContent = text;
  return el;
}
function setReading(el, text, tone = '') {
  if (el.textContent !== text) el.textContent = text;
  el.dataset.tone = tone;
}
function connection(value) {
  return value == null ? '待检测' : value ? '已连接' : '未连接';
}

export function createDependencyUI({api, notice, run}) {
  const page = $('dependencies'), task = $('envTask'), rows = new Map();
  let report = {}, state = {}, job, localError, pending = '', scanning = false, indexLoaded = false;
  let cancelRequested = false, generation = 0;
  const index = $('dependencyIndex'), scanButton = $('dependencyRefresh');

  function connections() {
    const live = state.connections, engine = state.web?.target?.engine ?? state.modelEngines?.defaultEngine;
    const wechat = live?.wechat ?? state.wechat;
    const online = {wechat: wechat?.connected, codex: live?.codex?.connected, dsh: live?.engines?.dsh?.connected ?? state.modelEngines?.dsh?.connected};
    if (engine && state.web?.target) online[engine] = state.web.target.connected;
    return {engine, online, verified: wechat?.accountVerified};
  }

  function createRow(item) {
    const row = element('article', 'env-row'), line = element('div', 'env-line');
    const label = element('div', 'env-label'), name = element('strong', ''), detail = element('p', '');
    const states = element('div', 'env-states'), installed = element('span', ''), live = element('span', '');
    const actions = element('div', 'env-actions'), start = element('button', '');
    label.append(name, detail);
    states.append(installed, live);
    const component = components[item.id], destination = destinations[item.id];
    if (component) {
      start.onclick = () => startJob(component);
      actions.append(start);
    }
    if (destination) {
      const go = element('button', '', destination[0]);
      go.onclick = () => document.querySelector('#primaryNavigation [data-page="' + destination[1] + '"]')?.click();
      actions.append(go);
    }
    if (item.url) {
      const link = element('a', '', '官方说明');
      link.href = item.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', item.name + '官方说明');
      link.onclick = event => {
        if (!window.vesperPanels) return;
        event.preventDefault();
        window.vesperPanels.openDependencyPage(item.id);
      };
      actions.append(link);
    }
    row.dataset.component = item.id;
    line.append(label, states, actions);
    row.append(line);
    $(item.group === 'optional' ? 'envOptionalRows' : 'envCoreRows').append(row);
    return {row, name, detail, installed, live, start};
  }

  function paintTask(current) {
    if (!current) { task.hidden = true; return; }
    const id = current.component === 'speech' ? 'speech' : 'python';
    const owner = rows.get(id)?.row ?? page;
    const key = current.component + '/' + current.started;
    if (task.dataset.key !== key) $('envDetails').open = false;
    if (task.parentElement !== owner) owner.append(task);
    task.dataset.key = key;
    task.hidden = false;
    const running = current.state === 'running', failed = current.state === 'failed';
    const captions = {succeeded: '准备完成', cancelled: '已取消准备', failed: '准备失败'};
    setReading($('envTaskState'), running ? current.stage || '正在准备…' : captions[current.state] ?? current.stage,
      failed ? 'warn' : current.state === 'succeeded' ? 'good' : '');
    $('dependencyCancel').hidden = !running;
    $('dependencyCancel').disabled = cancelRequested;
    const progress = $('dependencyProgress');
    progress.hidden = !running;
    if (current.totalBytes > 0) { progress.max = current.totalBytes; progress.value = current.bytes ?? 0; }
    else progress.removeAttribute('value');
    const size = n => (n / 1048576).toFixed(1) + ' MiB';
    $('envBytes').textContent = running && current.bytes > 0 ? size(current.bytes) + (current.totalBytes ? ' / ' + size(current.totalBytes) : '') : '';
    $('envTaskError').textContent = failed ? current.error || current.stage : '';
    $('envTaskError').hidden = !failed;
    $('envDetails').hidden = !current.log?.length;
    const log = (current.log ?? []).join('\n');
    if ($('dependencyLog').textContent !== log) $('dependencyLog').textContent = log;
  }

  function render() {
    const {engine, online, verified} = connections();
    const summary = report.summary, scanned = Boolean(report.checkedAt && summary?.required);
    const busy = Boolean(pending || job?.state === 'running');
    page.dataset.working = String(scanning || busy);
    scanButton.disabled = scanning || busy;
    scanButton.textContent = scanning ? '检测中…' : '重新检测';
    index.disabled = busy;
    $('dependencyDiagnose').disabled = !report.checkedAt;
    $('envChecked').textContent = report.checkedAt ? '上次检测 ' + new Date(report.checkedAt).toLocaleString('zh-CN', {hour12:false}) : '等待读取检测结果';
    const ready = scanned && summary.requiredReady === summary.required;
    setReading($('envRuntime'), !scanned ? '待检测' : ready ? '已就绪' : '缺少 ' + (summary.required - summary.requiredReady) + ' 项', scanned ? ready ? 'good' : 'warn' : '');
    const wx = online.wechat && verified === false ? '已连接 · 待核验' : connection(online.wechat);
    setReading($('envWechat'), wx, online.wechat && verified !== false ? 'good' : '');
    setReading($('envEngine'), engine ? (engineNames[engine] ?? engine) + ' · ' + connection(online[engine]) : '待检测', online[engine] ? 'good' : '');
    const items = report.items ?? [];
    $('envCore').hidden = !items.some(item => item.group !== 'optional');
    $('envOptional').hidden = !items.some(item => item.group === 'optional');
    const current = localError ?? job;
    for (const item of items) {
      if (!rows.has(item.id)) rows.set(item.id, createRow(item));
      const ui = rows.get(item.id), present = item.state === 'ready';
      const standby = Boolean(engine && engineNames[item.id] && item.id !== engine);
      ui.row.dataset.standby = String(standby);
      ui.name.textContent = item.name;
      const detail = item.id === 'node' && !present ? '需要 Node.js 24 或更高版本，请检查观测台随附的运行时。' : descriptions[item.id] ?? item.detail;
      ui.detail.textContent = [item.version, detail].filter(Boolean).join(' · ');
      const installed = item.id === 'voice' ? (present ? '已配置' : '待配置') : (present ? '本机已检出' : '本机未检出');
      setReading(ui.installed, installed);
      const hasConnection = Object.hasOwn(online, item.id);
      ui.live.hidden = !hasConnection;
      if (hasConnection) {
        const role = engineNames[item.id] && engine ? (standby ? '备用 · ' : '默认 · ') : '';
        setReading(ui.live, role + (item.id === 'wechat' ? wx : connection(online[item.id])), online[item.id] ? 'good' : '');
      }
      if (components[item.id]) {
        const own = current?.component === components[item.id];
        ui.start.textContent = own && ['failed','cancelled'].includes(current.state) ? '重新准备'
          : pending === components[item.id] || (own && current.state === 'running') ? '准备中…' : present ? '校验环境' : '准备组件';
        ui.start.disabled = busy || scanning;
      }
    }
    const selected = rows.get(engine)?.row, standby = rows.get(engine === 'codex' ? 'dsh' : 'codex')?.row;
    if (selected && standby && selected.nextElementSibling !== standby) standby.before(selected);
    paintTask(current);
  }

  function paint(dependencies, app) {
    if (app) state = app;
    if (dependencies) {
      report = dependencies;
      job = dependencies.job;
      if (job?.state === 'running') localError = null;
      else cancelRequested = false;
      if (!indexLoaded && dependencies.index) { index.value = dependencies.index; indexLoaded = true; }
    }
    render();
  }

  async function refresh() {
    scanning = true;
    $('envScanError').hidden = true;
    render();
    try {
      const next = await api('dependencies');
      paint(next);
      return next;
    } catch (error) {
      $('envScanError').textContent = '检测未完成 · ' + error.message;
      $('envScanError').hidden = false;
      throw error;
    } finally {
      scanning = false;
      render();
    }
  }

  async function startJob(component) {
    if (pending || scanning || job?.state === 'running') return;
    pending = component;
    localError = null;
    render();
    try {
      paint(await api('dependencies/install', {component, index:index.value}));
    } catch (error) {
      localError = {component, started:++generation, state:'failed', error:error.message};
    } finally {
      pending = '';
      render();
    }
  }

  $('dependencyCancel').onclick = () => run($('dependencyCancel'), async () => {
    if (cancelRequested || job?.state !== 'running') return;
    cancelRequested = true;
    render();
    try { paint(await api('dependencies/cancel', {})); }
    catch (error) { cancelRequested = false; render(); throw error; }
  });
  scanButton.onclick = () => run(scanButton, refresh);
  $('dependencyDiagnose').onclick = () => run($('dependencyDiagnose'), async () => {
    const lines = ['月蚀观测台 · 环境诊断', $('envChecked').textContent, navigator.userAgent,
      '基础环境 ' + $('envRuntime').textContent, '微信通道 ' + $('envWechat').textContent, '默认引擎 ' + $('envEngine').textContent];
    for (const {name, detail, installed, live} of rows.values()) {
      lines.push([name.textContent, installed.textContent, !live.hidden && live.textContent, detail.textContent].filter(Boolean).join(' · '));
    }
    const current = localError ?? job;
    if (current) lines.push([current.component, $('envTaskState').textContent, current.error].filter(Boolean).join(' · '));
    const text = lines.join('\n');
    try { await navigator.clipboard.writeText(text); }
    catch {
      const area = element('textarea', 'env-copy');
      area.value = text;
      page.append(area);
      try { area.select(); if (!document.execCommand('copy')) throw Error('未能复制诊断'); }
      finally { area.remove(); $('dependencyDiagnose').focus(); }
    }
    notice('环境诊断已复制');
  });
  render();
  return {paint, refresh};
}
