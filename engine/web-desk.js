const engineNames = {codex: 'Codex', dsh: 'DSH'};
const toolNames = {search: '搜索网页', openPage: '读取网页', open_page: '读取网页', findInPage: '页内查找', find_in_page: '页内查找'};
const toolStates = {ok: '成功', failed: '失败', running: '进行中'};

function modelName(id) {
  if (!id) return '引擎默认模型';
  try {
    const pair = JSON.parse(id);
    if (Array.isArray(pair) && pair.length === 2) return pair.join(' / ');
  } catch { /* Codex model IDs are plain text. */ }
  return id;
}

function elapsed(ms) {
  if (!Number.isFinite(ms)) return '';
  return ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' 秒';
}

function verdict(web) {
  const status = web?.status;
  if (status === 'partial' || (status === 'ok' && web.operations?.some(op => op.status === 'failed'))) {
    return ['warn', '已调用联网工具，部分操作失败'];
  }
  if (status === 'ok') return ['ok', '已调用联网工具'];
  if (status === 'failed') return ['error', '联网工具执行失败'];
  if (['unused', 'not_used', 'disabled'].includes(status)) return ['warn', '模型已回答，未调用联网工具'];
  return ['warn', '尚未取得完整的联网执行记录'];
}

export function createWebUI({$, api, node, run}) {
  const form = $('webProbeForm'), input = $('webProbeQuery'), submit = $('webSearchProbe');
  const panel = $('webProbeResult'), trace = $('webTrace'), setup = $('webSetup');
  let target, account, busy = false, remoteBusy = false, recentKey;

  function syncControls() {
    const running = busy || remoteBusy;
    const needsAccount = account && !account.accountId;
    const needsEngine = target && (!target.connected || (target.engine === 'dsh' && !target.model));
    const waiting = !target || !account;
    input.readOnly = running;
    submit.disabled = Boolean(running || waiting || needsAccount || needsEngine || !input.value.trim());
    submit.textContent = running ? '自检进行中…' : '运行联网自检';
    $('web').dataset.running = String(running);
    $('webHelp').hidden = !needsAccount && !needsEngine;
    $('webHint').textContent = needsAccount ? '先核验微信账号，才能在此空间运行自检。'
      : needsEngine ? (target.connected ? '请先为 DSH 选择模型。' : '请先连接当前默认引擎。') : '';
    setup.textContent = needsAccount ? '前往微信接入' : '前往引擎与额度';
    setup.dataset.pageTarget = needsAccount ? 'wechatConnection' : 'engines';
  }

  function renderRows(list, operations, recent) {
    list.replaceChildren(...operations.map(op => {
      const li = node('li', 'web-row');
      const at = new Date(op.at);
      if (recent && op.at != null && Number.isFinite(at.getTime())) li.append(node('time', '', at.toLocaleTimeString('zh-CN', {hour12:false})));
      li.append(node('span', 'web-tool', toolNames[op.kind] ?? op.kind ?? '联网操作'));
      if (recent) li.append(node('span', '', engineNames[op.engine] ?? op.provider ?? ''));
      const outcome = node('span', 'web-outcome', toolStates[op.status] ?? op.status ?? '未知');
      outcome.dataset.state = op.status;
      li.append(outcome, node('span', 'web-duration', elapsed(op.durationMs)));
      return li;
    }));
  }

  function result(tone, title, meta, reply, operations = []) {
    panel.dataset.tone = tone;
    $('webVerdict').textContent = title;
    for (const [id, text] of [['webResultMeta', meta], ['webAnswer', reply]]) {
      $(id).textContent = text || '';
      $(id).hidden = !text;
    }
    trace.open = false;
    trace.hidden = !operations.length;
    renderRows($('webTraceRows'), operations, false);
  }

  input.oninput = syncControls;
  setup.onclick = () => document.querySelector('#primaryNavigation [data-page="' + setup.dataset.pageTarget + '"]')?.click();
  form.onsubmit = event => {
    event.preventDefault();
    if (submit.disabled || busy) return;
    const query = input.value.trim();
    if (!query) return;
    const engine = target.engine;
    return run(submit, async () => {
      busy = true;
      syncControls();
      result('pending', '正在等待引擎返回联网记录…', query);
      try {
        const response = await api('web/diagnostic', {query});
        const [tone, title] = verdict(response.web);
        const meta = [engineNames[response.engine ?? engine], response.model && modelName(response.model), elapsed(response.totalMs)].filter(Boolean).join(' · ');
        result(tone, title, meta + '\n' + query, response.reply, response.web?.operations);
      } catch (error) {
        result('error', '本次自检未完成', query, error.message);
      } finally {
        busy = false;
        syncControls();
      }
    });
  };

  function paint(web, wechat, maintenance) {
    target = web?.target;
    account = wechat;
    remoteBusy = maintenance?.includes('web-diagnostic') ?? false;
    const model = target?.engine === 'dsh' && !target.model ? '尚未选择模型' : modelName(target?.model);
    $('webTarget').textContent = target ? (engineNames[target.engine] ?? target.engine) + ' · ' + model : '正在读取默认引擎…';
    $('webConnection').textContent = target ? (target.connected ? '引擎已连接' : '引擎未连接') : '读取中';
    $('webConnection').dataset.online = String(!!target?.connected);
    syncControls();
    const ops = web?.operations ?? [];
    const key = JSON.stringify(ops);
    if (key !== recentKey) {
      renderRows($('webOperations'), [...ops].reverse(), true);
      $('webEmpty').hidden = !!ops.length;
      recentKey = key;
    }
  }
  return {paint};
}
