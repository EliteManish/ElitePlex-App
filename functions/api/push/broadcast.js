import { buildPushPayload } from '@block65/webcrypto-web-push';
import {
  json,
  cleanText,
  isAuthorized,
  pushConfigured,
  vapidKeys,
  clearStatsCache
} from './_lib.js';

/*
  POST /api/push/broadcast
  Header: Authorization: Bearer <PUSH_BROADCAST_SECRET>
  Body: { title, body, url?, tag?, dryRun? }

  Sends the message to every stored subscription and removes endpoints that
  the push service reports as gone (404 / 410).
*/

const BATCH_SIZE = 20;
const GONE_STATUSES = new Set([404, 410]);

async function loadSubscriptions(env) {
  const subscriptions = [];
  let cursor;

  do {
    const page = await env.PUSH_KV.list({ prefix: 'sub:', cursor, limit: 1000 });
    for (const key of page.keys) {
      const raw = await env.PUSH_KV.get(key.name);
      if (!raw) continue;
      try {
        const record = JSON.parse(raw);
        if (record && record.endpoint && record.keys) {
          subscriptions.push({ key: key.name, ...record });
        }
      } catch (error) {
        // Ignore malformed records; they cannot be delivered to anyway.
      }
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);

  return subscriptions;
}

async function sendOne(subscription, message, vapid) {
  const payload = await buildPushPayload(
    message,
    {
      endpoint: subscription.endpoint,
      expirationTime: subscription.expirationTime || null,
      keys: subscription.keys
    },
    vapid
  );

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(subscription.endpoint, { ...payload, signal: controller.signal });
    return response.status;
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequestPost({ request, env }) {
  if (!isAuthorized(request, env.PUSH_BROADCAST_SECRET)) {
    return json({ ok: false, error: 'unauthorized' }, 401);
  }
  if (!pushConfigured(env)) {
    return json({ ok: false, error: 'push_not_configured' }, 503);
  }

  let input;
  try {
    input = await request.json();
  } catch (error) {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }

  const title = cleanText(input.title, 90) || 'ElitePlex update';
  const body = cleanText(input.body, 260) || 'A new ElitePlex update is available.';
  const tag = cleanText(input.tag, 60) || 'eliteplex-update';
  let url = typeof input.url === 'string' ? input.url.trim() : '/#timeline';
  if (!/^(https?:\/\/|\/[^\s]*$)/i.test(url)) url = '/#timeline';

  const subscriptions = await loadSubscriptions(env);
  if (input.dryRun) {
    return json({ ok: true, dryRun: true, total: subscriptions.length });
  }

  const vapid = vapidKeys(env);
  const message = {
    data: { title, body, url, tag, icon: '/icon-192.png' },
    options: { ttl: 86400, urgency: 'normal', topic: tag.slice(0, 32) }
  };

  let sent = 0;
  let failed = 0;
  let removed = 0;

  for (let i = 0; i < subscriptions.length; i += BATCH_SIZE) {
    const batch = subscriptions.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map(subscription => sendOne(subscription, message, vapid))
    );

    for (let j = 0; j < results.length; j += 1) {
      const result = results[j];
      const subscription = batch[j];
      if (result.status === 'fulfilled') {
        if (GONE_STATUSES.has(result.value)) {
          await env.PUSH_KV.delete(subscription.key);
          removed += 1;
        } else if (result.value >= 200 && result.value < 300) {
          sent += 1;
        } else {
          failed += 1;
        }
      } else {
        failed += 1;
      }
    }
  }

  if (removed > 0) await clearStatsCache(request);

  return json({ ok: true, total: subscriptions.length, sent, failed, removed });
}

// GET /api/push/broadcast (secret required) — quick setup check.
export async function onRequestGet({ request, env }) {
  if (!isAuthorized(request, env.PUSH_BROADCAST_SECRET)) {
    return json({ ok: false, error: 'unauthorized' }, 401);
  }
  if (!env.PUSH_KV) {
    return json({ ok: false, configured: false, error: 'kv_not_bound' }, 503);
  }
  const subscriptions = await loadSubscriptions(env);
  return json({
    ok: true,
    configured: pushConfigured(env),
    subscriptions: subscriptions.length
  });
}
