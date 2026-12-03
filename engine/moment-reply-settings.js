const limits = [
  ['maxPerDay', '24 小时发送上限', '条', 1, 500, 50],
  ['maxPerPerson', '每人每条动态上限', '条', 1, 20, 5],
  ['cooldownSeconds', '两次回复间隔', '秒', 0, 86400, 60],
  ['maxAgeHours', '评论有效期', '小时', 1, 720, 72],
  ['maxChain', '连续回复层数', '层', 1, 10, 3],
  ['maxCallsPerDay', '24 小时模型调用', '次', 1, 500, 50],
  ['maxTokensPerDay', '24 小时模型预算', 'Token', 500, 100000, 16000]
];

export function openMomentReplySettings({data, personas, edit, node, save}) {
  const policy = data?.policy ?? {};
  const ready = data?.transport?.ready === true;
  const fields = [
    {name:'enabled', label:'自动回复新评论', type:'checkbox', value:policy.enabled === true},
    {name:'scope', label:'回复哪些动态', type:'select', value:policy.scope ?? 'selected',
      options:[['selected','仅逐条开启的本人动态'],['allOwn','所有已核验的本人动态']]},
    {name:'defaultPersonaId', label:'新动态默认人格', type:'select', value:policy.defaultPersonaId ?? '',
      options:[['','逐条指定'], ...personas.map(p => [p.id,p.name])]},
    {name:'allowedAuthors', label:'指定评论人', value:(policy.allowedAuthors ?? []).join(', ')},
    ...limits.map(([name,label,unit,min,max,fallback]) => ({
      name, label, type:'number', min, max, required:true, value:policy[name] ?? fallback
    }))
  ];
  const initial = Object.fromEntries(fields.map(f => [f.name, f.type === 'checkbox' ? f.value : String(f.value)]));
  const error = node('span','reply-policy-error');
  error.setAttribute('role','alert');
  edit('朋友圈评论自动回复', fields, async values => {
    if (Object.keys(initial).every(k => initial[k] === values[k])) return;
    const button = document.getElementById('editorSave');
    button.disabled = true;
    try { await save(values); }
    catch (e) { error.textContent = e.message; throw e; }
    finally { button.disabled = false; }
  }, '保存更改会取消已有的排队回复。', '保存设置');

  const body = document.getElementById('editorFields');
  const control = name => document.getElementById('edit-' + name);
  const label = name => control(name).closest('label');
  const main = node('div','reply-policy');
  const enabled = control('enabled');
  const switchRow = label('enabled');
  switchRow.className = 'reply-policy-switch';
  enabled.setAttribute('role','switch');
  enabled.setAttribute('aria-label','自动回复新评论');
  enabled.setAttribute('aria-describedby','reply-policy-channel');
  enabled.disabled = !ready && !enabled.checked;
  const copy = node('span','reply-policy-switch-copy');
  const channel = node('small','');
  channel.id = 'reply-policy-channel';
  function updateChannel() {
    channel.textContent = ready
      ? '仅处理本人动态的新评论，首次开启会跳过已有评论。'
      : enabled.checked ? '评论通道尚未核验，可关闭当前策略。' : '评论通道尚未核验，可先保存下方规则。';
  }
  enabled.addEventListener('change', updateChannel);
  updateChannel();
  copy.append(node('strong','','自动回复新评论'), channel);
  switchRow.replaceChildren(copy,enabled);

  const audience = node('div','reply-policy-audience');
  const author = control('allowedAuthors');
  const authorLabel = label('allowedAuthors');
  authorLabel.className = 'reply-policy-authors';
  const authorHint = node('small','','留空允许所有评论人，多个微信 ID 用逗号分隔。');
  authorHint.id = 'reply-policy-authors-hint';
  author.placeholder = '输入微信 ID（可选）';
  author.setAttribute('aria-label','指定评论人');
  author.setAttribute('aria-describedby',authorHint.id);
  authorLabel.append(authorHint);
  audience.append(label('scope'),label('defaultPersonaId'),authorLabel);

  const advanced = node('details','reply-policy-limits');
  const summary = node('summary','');
  const digest = node('small','');
  summary.append(node('strong','','频率与预算'),digest);
  advanced.append(summary);
  const makeGroup = (title,items) => {
    const section = node('fieldset','reply-policy-group');
    section.append(node('legend','',title));
    for (const [name,text,unit] of items) {
      const input = control(name), field = label(name);
      const measure = node('span','reply-policy-measure');
      input.setAttribute('aria-label',text+'（'+unit+'）');
      measure.append(input,node('span','',unit));
      field.append(measure);
      section.append(field);
    }
    return section;
  };
  advanced.append(makeGroup('回复频率',limits.slice(0,5)),makeGroup('模型用量',limits.slice(5)));
  const summarize = () => {
    digest.textContent = '24 小时 ' + (control('maxPerDay').value || '—') + ' 条 · 间隔 ' + (control('cooldownSeconds').value || '—') + ' 秒';
  };
  main.append(switchRow,audience,advanced);
  body.replaceChildren(main);
  summarize();
  advanced.addEventListener('input',summarize);
  advanced.addEventListener('invalid',() => { advanced.open = true; },true);
  const hint = document.getElementById('editorHint');
  hint.append(error);
  main.addEventListener('input',() => { error.textContent = ''; });
}
