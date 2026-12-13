import { json, sha256Hex, validSubscription, pushConfigured, clearStatsCache } from './_lib.js';

// POST /api/push/subscribe
// Body: { subscription: { endpoint, expirationTime, keys: { p256dh, auth } } }
export async function onRequestPost({ request, env }) {
  if (!pushConfigured(env)) {
    return json({ ok: false, error: 'push_not_configured' }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch (error) {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }

  const subscription = body && (body.subscription || body);
  if (!validSubscription(subscription)) {
    return json({ ok: false, error: 'invalid_subscription' }, 400);
  }

  const id = await sha256Hex(subscription.endpoint);
  const record = {
    endpoint: subscription.endpoint,
    expirationTime: subscription.expirationTime || null,
    keys: {
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth
    },
    userAgent: request.headers.get('user-agent') || null,
    createdAt: new Date().toISOString()
  };

  await env.PUSH_KV.put('sub:' + id, JSON.stringify(record));
  await clearStatsCache(request);
  return json({ ok: true });
}
