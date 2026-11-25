export async function renderWeChatSetup({container, api, node, button, edit, notice, refresh, showChats}) {
  const state = await api('wechat');
  const panel = node('article', 'cognition-panel');
  const actions = node('div', 'actions');
  const result = node('p', 'diagnostic');
  result.setAttribute('role', 'status');
  result.textContent = state.connected ? '微信消息通道已连接' : '微信消息通道未连接';
  function action(title, operation) {
    const control = button(title, async () => {
      control.disabled = true;
      try { await operation(); }
      catch (error) { result.textContent = error.message; }
      finally { control.disabled = false; }
    }, 'secondary');
    actions.append(control);
  }
  action('检测系统微信', async () => {
    const {clients} = await api('wechat/detect', {});
    const signed = clients.filter(c => c.signatureValid && c.coreSignatureValid);
    if (!signed.length) throw Error('未检测到签名有效的微信客户端。请安装并打开桌面微信后重试。');
    edit('选择微信客户端', [{name:'executable', label:'本机微信', type:'select', required:true,
      value:signed.find(c => c.executable===state.config.executable)?.executable ?? signed[0].executable,
      options:signed.map(c => [c.executable, c.version+' · '+c.executable])}], async values => {
      await api('wechat/use-system', values);
      notice('已保存微信客户端');await refresh();
    });
  });
  action('打开微信', async () => { await api('wechat/open', {}); result.textContent='已请求打开桌面微信'; });
  action('检查聊天窗口', async () => {
    result.textContent = '正在检查桌面微信的聊天控件…';
    const check = await api('wechat/window-check', {});
    const descriptions = {
      login:'当前是微信登录页。请完成登录或手机确认，再打开目标聊天。',
      minimized:'微信窗口已最小化。请恢复窗口并打开目标聊天。',
      'no-window':'未找到微信主窗口。请从托盘打开已登录的微信。',
      'multiple-windows':'检测到多个微信窗口。请保留用于测试的主窗口后重新检查。',
      'choose-chat':'已找到搜索框。请打开目标聊天，再检查输入框。',
      input:'已找到聊天输入框。可测试当前会话发送，收信状态仍需单独核验。',
      'controls-unavailable':'微信窗口可见，但未提供可核验的聊天输入框或搜索框。',
      'probe-failed':'读取窗口状态失败。请确认桌面微信已响应，再重新检查。',
    };
    result.textContent = '微信 '+check.version+' · '+(descriptions[check.status]??'窗口状态待核验');
  });
  if (state.connected) action('聊天授权', showChats);
  action('发送到当前会话', () => edit('发送微信文字', [
    {name:'recipient',label:'已打开的微信会话名称',required:true,max:100},
    {name:'text',label:'发送内容',type:'textarea',required:true,max:2000},
    {name:'confirm',label:'确认向这个会话发送以上内容',type:'checkbox',value:false},
  ], async values => {
    await api('wechat/window-send',values);
    result.textContent='文字已提交给微信，请在会话中核对。';
  },'请先在微信打开目标会话。提交时会核对窗口标题和输入框。'));
  panel.append(node('h2','','桌面微信'),node('p','',state.config.executable || '尚未选择客户端'),actions,result);
  container.append(panel);
}
