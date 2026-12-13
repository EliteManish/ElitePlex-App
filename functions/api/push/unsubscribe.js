import { json, sha256Hex, pushConfigured, clearStatsCache } from './_lib.js';

// POST /api/push/unsubscribe
// Body: { endpoint: "https://..." }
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

  const endpoint = body && (body.endpoint || (body.subscription && body.subscription.endpoint));
  if (typeof endpoint !== 'string' || !/^https:\/\//i.test(endpoint)) {
    return json({ ok: false, error: 'invalid_endpoint' }, 400);
  }

  await env.PUSH_KV.delete('sub:' + await sha256Hex(endpoint));
  await clearStatsCache(request);
  return json({ ok: true });
}
