// Keep the original buttons usable while the eclipse loads and if it is unavailable.
(() => {
  const buttons = [...document.querySelectorAll('button.theme-toggle, .ft-head button#theme')];
  if (!buttons.length) return;

  const root = document.documentElement;
  const key = 'ss-theme';
  // Blog and press pages may have adopted the system preference before first paint.
  const defaultDark = root.dataset.theme === 'dark';
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'dark' || saved === 'light') root.dataset.theme = saved;
  } catch {}

  function syncButtons() {
    for (const button of buttons) {
      button.hidden = false;
      button.setAttribute('aria-label', 'Dark mode');
      button.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));
    }
  }
  function toggle() {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(key, root.dataset.theme); } catch {}
    syncButtons();
  }
  syncButtons();
  for (const button of buttons) button.addEventListener('click', toggle);

  // A failed request can leave an unreadable stylesheet object in the DOM.
  try {
    if (!document.querySelector('link[href^="/eclipse.css"]')?.sheet?.cssRules.length) return;
  } catch { return; }

  import('/eclipse.js?v=1').then(({ mountEclipse }) => {
    for (const button of buttons) {
      button.classList.remove('theme-toggle');
      button.removeAttribute('aria-pressed');
      button.removeEventListener('click', toggle);
    }
    mountEclipse(buttons, key, defaultDark);
  }, () => { /* The basic switch remains active if the module cannot load. */ });
})();
