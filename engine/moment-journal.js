export function openJournalPreview(card, trigger) {
  const dialog = document.createElement('dialog');
  dialog.className = 'journal-preview-dialog';
  dialog.setAttribute('aria-label', '角色预览');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'quiet journal-close';
  close.textContent = '返回编辑';
  close.onclick = () => dialog.close();
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    dialog.close();
  });
  const original = card.parentNode;
  dialog.append(card, close);
  original.parentNode.append(dialog);
  dialog.addEventListener('close', () => {
    original.prepend(card);
    dialog.remove();
    if (trigger.isConnected) trigger.focus();
  }, {once:true});
  dialog.showModal();
  close.focus();
}

export function matchesJournalStatus(record, filter) {
  if (filter === 'review') return ['accepted','unknown','unstable','attempting'].includes(record.status);
  if (filter === 'all') return true;
  return record.status === filter;
}

export function commentDiagnostic(value) {
  const message = String(value || '');
  if (/ENOENT|[a-z]:[\\/]|\\\\|no such file/i.test(message)) return '本机评论组件尚未就绪。';
  return message || '评论通道尚未核验。';
}
