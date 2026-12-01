const windowStates = {
  login: ['等待登录', '请在微信完成登录或手机确认，然后打开目标聊天。'],
  minimized: ['窗口已最小化', '恢复微信窗口后，重新检查。'],
  'no-window': ['未找到主窗口', '从系统托盘打开已登录的微信，然后重新检查。'],
  'multiple-windows': ['发现多个窗口', '保留需要使用的微信主窗口，然后重新检查。'],
  'choose-chat': ['等待选择聊天', '在桌面微信中打开目标聊天，然后重新检查。'],
  input: ['已找到输入框', '可以向当前打开的聊天手动发送文字。'],
  'controls-unavailable': ['无法识别控件', '打开目标聊天，确认输入框可见后重新检查。'],
  'probe-failed': ['检查失败', '确认桌面微信可以响应，再检查一次。'],
};

function openSendSheet({edit, api, onSent}) {
  let sending = false;
  edit('发送到当前会话', [
    {name:'recipient', label:'微信中已打开的会话名称', required:true, max:100},
    {name:'text', label:'发送内容', type:'textarea', required:true, max:2000, rows:3},
    {name:'confirm', label:'我已核对会话名称和发送内容', type:'checkbox', required:true},
  ], async values => {
    if (sending || !values.confirm || !values.recipient.trim() || !values.text.trim()) return;
    sending = true;
    submit.disabled = close.disabled = true;
    recipient.readOnly = message.readOnly = confirm.disabled = true;
    submit.textContent = '正在提交…';
    try {
      await api('wechat/window-send', values);
      onSent();
    } catch (error) {
      confirm.checked = false;
      feedback.textContent = error.message;
      throw error;
    } finally {
      sending = false;
      close.disabled = recipient.readOnly = message.readOnly = confirm.disabled = false;
      submit.textContent = '确认发送';
      sync();
    }
  }, '', '确认发送');
  const dialog = document.getElementById('editor');
  const form = document.getElementById('editorForm');
  const recipient = form.elements.recipient, message = form.elements.text, confirm = form.elements.confirm;
  const submit = document.getElementById('editorSave'), close = document.getElementById('closeEditor');
  const target = document.getElementById('editorHint');
  const feedback = document.createElement('p');
  feedback.className = 'wx-send-feedback';
  feedback.setAttribute('role','status');
  document.getElementById('editorFields').append(feedback);
  const sync = () => {
    target.textContent = '发送至　' + (recipient.value.trim() || '待填写会话');
    target.title = target.textContent;
    submit.disabled = sending || !recipient.value.trim() || !message.value.trim() || !confirm.checked;
  };
  const update = event => {
    if (event.target !== confirm) confirm.checked = false;
    feedback.textContent = '';
    sync();
  };
  const hold = event => {
    if (sending) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  dialog.classList.add('wx-send-sheet');
  form.addEventListener('input', update);
  dialog.addEventListener('cancel', hold, true);
  const afterClose = () => { if (!dialog.open) cleanup(); };
  const cleanup = () => {
    dialog.classList.remove('wx-send-sheet');
    form.removeEventListener('input', update);
    dialog.removeEventListener('cancel', hold, true);
    dialog.removeEventListener('close', afterClose);
    target.removeAttribute('title');
    submit.disabled = false;
    form._scheduledCleanup = null;
  };
  form._scheduledCleanup = cleanup;
  dialog.addEventListener('close', afterClose);
  sync();
  recipient.focus();
}

export async function renderWeChatSetup({container, api, node, button, edit, notice, refresh, showChats}) {
  const state = await api('wechat');
  const executable = state.config.executable;
  const desk = node('article','wx-desk');
  const makeRow = (title, symbol, status, detail) => {
    const row = node('section','wx-row');
    const mark = node('span','wx-mark',symbol);
    mark.setAttribute('aria-hidden','true');
    const body = node('div','wx-copy');
    const heading = node('div','wx-row-heading');
    const badge = node('span','wx-badge',status);
    heading.append(node('h2','',title),badge);
    const note = node('p','',detail);
    note.setAttribute('role','status');
    body.append(heading,note);
    const controls = node('div','wx-controls');
    row.append(mark,body,controls);
    desk.append(row);
    return {row,badge,note,controls};
  };
  const client = makeRow('桌面客户端','☾',executable?'已选择':'待选择',
    executable || '检测本机安装的桌面微信，选择用于接入的客户端。');
  const chat = makeRow('当前聊天窗口','◐','未检查',
    executable?'打开目标聊天后，检查窗口和输入框。':'选择客户端后可检查微信窗口。');
  const channel = makeRow('消息通道','◎',state.connected?'已连接':state.running?'等待连接':'未连接',
    state.connected?'前往聊天授权，选择允许自动回复的会话。':'自动收信及聊天授权取决于消息通道的连接状态。');
  function rowAction(row, label, perform, primary=false) {
    const control = button(label, async () => {
      if (control.disabled) return;
      control.disabled = true;
      try { await perform(); }
      catch (error) { row.note.textContent = error.message; }
      finally { control.disabled = false; }
    }, primary?'wx-primary':'wx-quiet');
    row.controls.append(control);
    return control;
  }
  rowAction(client,executable?'更换客户端':'检测桌面微信', async () => {
    client.note.textContent = '正在检测本机微信…';
    const {clients} = await api('wechat/detect',{});
    const signed = clients.filter(c => c.signatureValid && c.coreSignatureValid);
    if (!signed.length) throw Error('未找到签名有效的微信客户端。请安装桌面微信后重试。');
    client.note.textContent = executable || '请选择用于接入的客户端。';
    edit('选择微信客户端', [{name:'executable',label:'本机微信',type:'select',required:true,
      value:signed.find(c=>c.executable===executable)?.executable ?? signed[0].executable,
      options:signed.map(c=>[c.executable,c.version+' · '+c.executable])}], async values => {
      await api('wechat/use-system',values);
      notice('已保存微信客户端');
      await refresh();
    });
  },!executable);
  if (executable) {
    rowAction(client,'打开微信',async () => {
      await api('wechat/open',{});
      client.note.textContent = '已请求打开桌面微信。';
    });
    rowAction(chat,'检查聊天窗口',async () => {
      send.disabled = true;
      chat.badge.textContent = '检查中';
      chat.note.textContent = '正在核验微信窗口和输入框…';
      try {
        const check = await api('wechat/window-check',{});
        const [label,detail] = windowStates[check.status] ?? ['待核验','请重新检查当前微信窗口。'];
        chat.badge.textContent = label;
        chat.note.textContent = detail;
        send.disabled = check.status !== 'input';
      } catch (error) {
        chat.badge.textContent = '检查失败';
        throw error;
      }
    },true);
  }
  if (state.connected) rowAction(channel,'聊天授权',showChats);
  const manual = node('section','wx-manual');
  const copy = node('div','wx-copy');
  const hint = node('p','','找到输入框后，可向打开的会话发送一条文字。');
  hint.setAttribute('role','status');
  copy.append(node('h2','','手动发送'),hint);
  const send = button('发送到当前会话',()=>openSendSheet({edit,api,onSent:()=>{
    hint.textContent = '已提交给微信，请在会话中核对。';
  }}),'wx-quiet');
  send.disabled = true;
  manual.append(copy,send);
  container.append(desk,manual);
}
