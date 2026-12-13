/*
  ElitePlex update alerts (client side)
  -------------------------------------
  Registers /sw.js, asks for notification permission and stores the push
  subscription through /api/push/subscribe. The VAPID public key is safe to
  ship in the page; the private key only lives in Cloudflare secrets.

  Exposes: window.ElitePlexPush = { supported, state, enable, disable }
*/
(() => {
  const PUBLIC_KEY = 'BErwoji6aNxrm5sZ3aCrI85rZf4fiUiJ9S9cmwMmXDn9tgsyPXgD9h3AaKHCjX3Go0RnfuI73wnsiqLPsOVAq8w';
  const SUBSCRIBE_URL = '/api/push/subscribe';
  const UNSUBSCRIBE_URL = '/api/push/unsubscribe';
  const SW_URL = '/sw.js';

  let swPromise = null;

  function supported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  }

  function base64ToBytes(base64) {
    const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4))
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    const raw = atob(padded);
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  }

  async function registration() {
    if (!swPromise) {
      swPromise = navigator.serviceWorker
        .register(SW_URL, { scope: '/' })
        .then(() => navigator.serviceWorker.ready);
    }
    return swPromise;
  }

  async function state() {
    if (!supported()) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    if (Notification.permission !== 'granted') return 'off';
    try {
      const reg = await registration();
      const sub = await reg.pushManager.getSubscription();
      if (sub && Notification.permission === 'granted') return 'subscribed';
      return 'off';
    } catch (error) {
      return 'off';
    }
  }

  async function enable() {
    if (!supported()) return { ok: false, reason: 'unsupported' };
    if (Notification.permission === 'denied') return { ok: false, reason: 'denied' };

    const permission = Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();
    if (permission !== 'granted') return { ok: false, reason: 'denied' };

    const reg = await registration();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64ToBytes(PUBLIC_KEY)
      });
    }

    const response = await fetch(SUBSCRIBE_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subscription: sub.toJSON() })
    });
    if (!response.ok) {
      const message = await response.text().catch(() => '');
      throw new Error('subscribe failed (' + response.status + ') ' + message);
    }
    return { ok: true };
  }

  async function disable() {
    if (!supported()) return { ok: false, reason: 'unsupported' };
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return { ok: true };
    const endpoint = sub.endpoint;
    await fetch(UNSUBSCRIBE_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ endpoint })
    }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
    return { ok: true };
  }

  window.ElitePlexPush = { supported, state, enable, disable };
})();
