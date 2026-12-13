/*
  Live ElitePlex numbers
  ----------------------
  Reads /api/stats (Firebase installs + online users + push subscribers) and
  refreshes the strip in the hero every minute. Values are plain integers so
  they stay easy to read on a phone.
*/
(() => {
  const ENDPOINT = '/api/stats';
  const REFRESH_MS = 60000;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const els = {
    installs: document.getElementById('st-installs'),
    online: document.getElementById('st-online'),
    subscribers: document.getElementById('st-subs')
  };

  function render(el, value) {
    if (!el) return;
    const target = Number(value);
    if (!Number.isFinite(target) || target < 0) return;
    const from = Number(el.dataset.value || 0);
    el.dataset.value = String(target);
    if (reduced || from === target) {
      el.textContent = target.toLocaleString('en-US');
      return;
    }
    const start = performance.now();
    const duration = 700;
    const step = now => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = Math.round(from + (target - from) * eased).toLocaleString('en-US');
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  async function load() {
    try {
      const response = await fetch(ENDPOINT, { cache: 'no-store' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      render(els.installs, data.installs);
      render(els.online, data.online);
      render(els.subscribers, data.subscribers);
    } catch (error) {
      // Keep the last known numbers; the next refresh will try again.
    }
  }

  load();
  setInterval(load, REFRESH_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') load();
  });
})();
