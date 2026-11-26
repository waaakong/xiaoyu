// These controls belong to the local station. Keep their listeners and form state.
(() => {
  const desktopOrigin = 'vesper://app';
  const report = (type, payload = {}) => parent.postMessage({type, ...payload}, desktopOrigin);
  const pending = new Map();
  function openPanel(kind, key) {
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      pending.set(id, {resolve, reject});
      report('panel', {id, kind, key});
    });
  }
  window.vesperPanels = {
    openDependencyPage: key => openPanel('dependency', key).catch(error => {
      const notice = document.getElementById('notice');
      notice.textContent = error.message;
      notice.hidden = false;
    }),
    openPluginDashboard: () => openPanel('plugin'),
    openServiceDashboard: key => openPanel('service', key)
  };
  window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== desktopOrigin || event.data?.type !== 'panel-result') return;
    const {id, error} = event.data;
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    if (error) request.reject(new Error(error));
    else request.resolve();
  });
  function buildAtlas(aside, finder, nav) {
    const families = ['陪伴', '记忆', '社交', '连接', '维护'];
    const items = [...nav.querySelectorAll('button[data-page]')];
    const groups = new Map();
    let family = 0;
    for (const child of [...nav.children]) {
      if (child.matches('.nav-group')) {
        family = ({'陪伴空间':0, '社交与分享':2, '连接与能力':3, '工作台管理':4})[child.textContent.trim()] ?? family;
      } else if (child.matches('details')) {
        for (const item of [...child.querySelectorAll('[data-page]')]) {
          groups.set(item, 1);
          child.before(item);
        }
        child.hidden = true;
      } else if (items.includes(child)) {
        groups.set(child, /记忆整理/.test(child.textContent) ? 1 : family);
      }
    }
    const title = make('h2', '月相星图', 'atlas-title');
    const close = make('button', '关闭', 'atlas-close');
    close.type = 'button';
    close.onclick = () => aside.hidePopover();
    const map = make('div', '', 'atlas-orbit');
    map.setAttribute('role','group');
    map.setAttribute('aria-label','功能分区');
    const legend = make('h3', '', 'atlas-legend');
    legend.setAttribute('aria-live', 'polite');
    aside.insertBefore(title, finder);
    title.after(close);
    finder.after(map, legend);
    const stars = families.map((name, i) => {
      const star = make('button', name, 'atlas-star');
      star.type = 'button';
      star.onclick = () => {
        selected = i;
        finder.value = '';
        filter();
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !window.xyMotionDisabled?.()) {
          nav.animate([{opacity:.6, transform:'translateY(3px)'}, {opacity:1, transform:'none'}], {duration:180,easing:'ease-out'});
        }
      };
      map.append(star);
      return star;
    });
    let selected = 0;
    function filter() {
      const query = finder.value.trim().toLowerCase();
      let count = 0;
      for (const item of items) {
        const visible = query ? (item.dataset.title + ' ' + item.textContent).toLowerCase().includes(query) : groups.get(item) === selected;
        item.hidden = !visible;
        if (visible) count++;
      }
      nav.scrollTop = 0;
      nav.querySelector('.finder-empty').hidden = count > 0;
      legend.textContent = (query ? '搜索结果' : families[selected]) + ' · ' + count;
      stars.forEach((star, i) => star.setAttribute('aria-pressed', String(!query && selected === i)));
    }
    finder.oninput = filter;
    finder.onkeydown = event => {
      if (event.key === 'Enter' && finder.value.trim()) {
        event.preventDefault();
        items.find(item => !item.hidden)?.click();
      }
      if (event.key === 'Escape' && finder.value) {
        event.preventDefault();
        finder.value = '';
        filter();
      }
    };
    aside.addEventListener('beforetoggle', event => {
      if (event.newState !== 'open') return;
      const current = items.find(item => item.getAttribute('aria-current') === 'page');
      selected = groups.get(current) ?? selected;
      finder.value = '';
      filter();
    });
    filter();
  }

  function make(tag, text, className) {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function buildDesk(nav) {
    const byId = id => document.getElementById(id);
    const go = page => nav.querySelector('[data-page="' + page + '"]')?.click();
    const overview = byId('overview');
    const stats = overview.querySelector('.stats');
    const strip = document.querySelector('.connection-strip');
    const header = byId('workspace').querySelector('header');
    const task = make('section', '', 'watch-task');
    const title = make('h2', '');
    const hint = make('p', '');
    const action = make('button', '', 'primary watch-action');
    action.type = 'button';
    task.append(title, hint, action);
    const status = make('section', '', 'watch-status');
    status.append(make('h2', '连接状态'));
    const lead = make('div', '', 'watch-lead');
    lead.append(task, status);
    stats.before(lead);
    const details = make('details', '', 'watch-connections');
    const panels = overview.querySelector('.workspace-overview');
    panels.before(details);
    details.append(make('summary', '通道与引擎详情'), panels);
    const recent = overview.querySelector('.workspace-recent');
    recent.after(details);

    const chats = byId('chats');
    const emptyDesk = make('section', '', 'watch-empty');
    const emptyTitle = make('h2', '');
    const emptyHint = make('p', '');
    const controls = make('div', '', 'watch-actions');
    const connect = make('button', '', 'primary');
    const manual = make('button', '手动添加', 'secondary');
    manual.onclick = () => byId('manualContact').click();
    controls.append(connect, manual);
    emptyDesk.append(emptyTitle, emptyHint, controls);
    chats.querySelector('.chat-layout').before(emptyDesk);
    function refresh() {
      const listingReady = !!byId('contactList').firstElementChild;
      const count = Number(byId('contactCount').textContent);
      const enabled = Number(byId('enabledCount').textContent);
      const online = byId('headerWechat').dataset.online === 'true';
      const ready = byId('headerWechat').dataset.online !== undefined && listingReady;
      const empty = listingReady && count === 0;
      chats.classList.toggle('watch-no-contacts', empty);
      emptyDesk.hidden = !empty;
      const sync = online && !byId('syncContacts').disabled;
      emptyTitle.textContent = '添加第一位联系人';
      emptyHint.textContent = sync ? '从已连接的微信同步好友或群聊，也可以按账号手动添加。' : '请先在微信接入页核验账号，再同步好友与群聊，或按账号手动添加。';
      connect.textContent = sync ? '同步联系人' : '前往微信接入';
      connect.onclick = () => sync ? byId('syncContacts').click() : go('wechatConnection');
      let next = 'wechatConnection';
      let heading = '接入微信', caption = '完成账号核验后，即可同步联系人并逐一设置聊天授权。', label = '前往微信接入';
      if (!ready) {
        heading = '正在读取工作台状态'; caption = '正在检查微信通道与本机联系人。'; label = '读取中';
      } else if (online) {
        next = 'chats';
        if (!count) { heading = '添加第一位联系人'; caption = '同步好友或群聊，选择要开启陪伴的聊天。'; label = '管理联系人'; }
        else if (!enabled) { heading = '选择要开启陪伴的聊天'; caption = '已有联系人，可以分别设置回复权限、人格和模型。'; label = '前往聊天授权'; }
        else { next = 'usage'; heading = '查看最近运行'; caption = '已有 ' + enabled + ' 个聊天开启授权，可以查看回复记录与运行用量。'; label = '查看运行与用量'; }
      }
      title.textContent = heading;
      hint.textContent = caption;
      action.disabled = !ready;
      action.textContent = label;
      action.onclick = () => go(next);
      if (!overview.hidden && strip.parentNode !== status) status.append(strip);
      if (overview.hidden && strip.parentNode === status) header.after(strip);
    }
    const changes = new MutationObserver(refresh);
    for (const id of ['contactCount','enabledCount','contactList','headerWechat','syncContacts']) {
      changes.observe(byId(id), {childList:true, attributes:true, attributeFilter:['disabled','data-online']});
    }
    changes.observe(overview, {attributes:true, attributeFilter:['hidden']});
    refresh();
  }
  function fitShell() {
    const aside = document.querySelector('.shell > aside');
    const header = document.querySelector('#workspace > header');
    const finder = aside?.querySelector('.page-finder');
    if (!finder || !header || !document.querySelector('#primaryNavigation')) return false;
    aside.id = 'vesperDirectory';
    aside.popover = 'auto';
    aside.setAttribute('aria-label','工作台功能目录');
    const toggle = document.createElement('button');
    toggle.id = 'directoryToggle';
    toggle.type = 'button';
    toggle.textContent = '月相星图';
    toggle.popoverTargetElement = aside;
    toggle.setAttribute('aria-controls', aside.id);
    toggle.setAttribute('aria-expanded','false');
    header.prepend(toggle);
    aside.addEventListener('toggle', event => {
      const open = event.newState === 'open';
      toggle.setAttribute('aria-expanded',String(open));
      if (open) finder.focus();
    });
    aside.addEventListener('click', event => {
      const item = event.target.closest('button[data-page], #showWizard, #quit');
      if (!item) return;
      aside.hidePopover();
      if (item.id === 'quit') {
        event.preventDefault();
        event.stopImmediatePropagation();
        report('request-quit');
      }
    }, true);
    buildAtlas(aside, finder, document.querySelector('#primaryNavigation'));
    buildDesk(document.querySelector('#primaryNavigation'));
    // shell-ui retains the platform selector for cross-platform links.
    document.body.classList.add('vesper-ready');
    return true;
  }
  const observer = new MutationObserver(() => {
    if (document.documentElement.classList.contains('app-boot-failed')) {
      observer.disconnect();
      report('error', {message:'工作台初始化失败。'});
    } else if (fitShell()) observer.disconnect();
  });
  observer.observe(document.documentElement, {subtree:true, childList:true, attributeFilter:['class']});
})();
