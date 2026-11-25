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
    toggle.textContent = '功能目录';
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
