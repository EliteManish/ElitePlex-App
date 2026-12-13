import { json } from './push/_lib.js';

/*
  GET /api/stats
  Live community numbers for the site:
  - installs    : Firebase RTDB stats/totalDownloads (incremented once per app install)
  - online      : children under stats/online (app presence)
  - subscribers : number of Web Push subscriptions in KV

  Cached at the edge for 60 seconds; a new subscriber clears the cache.
*/

const RTDB = 'https://elite-plex-cf59e-default-rtdb.firebaseio.com';
const CACHE_SECONDS = 60;

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json' },
      cf: { cacheTtl: 0 },
      signal: controller.signal
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function countSubscriptions(env) {
  if (!env.PUSH_KV) return null;
  let total = 0;
  let cursor;
  do {
    const page = await env.PUSH_KV.list({ prefix: 'sub:', cursor, limit: 1000 });
    total += page.keys.length;
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return total;
}

export async function onRequestGet({ request, env }) {
  const cacheKey = new Request(new URL('/api/stats', request.url).toString(), { method: 'GET' });
  const cache = typeof caches !== 'undefined' ? caches.default : null;

  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }

  const [installsResult, onlineResult, subscribersResult] = await Promise.allSettled([
    fetchJson(RTDB + '/stats/totalDownloads.json'),
    fetchJson(RTDB + '/stats/online.json?shallow=true'),
    countSubscriptions(env)
  ]);

  const installsRaw = installsResult.status === 'fulfilled' ? Number(installsResult.value) : NaN;
  const installs = Number.isFinite(installsRaw) ? installsRaw : null;

  const onlineRaw = onlineResult.status === 'fulfilled' && onlineResult.value && typeof onlineResult.value === 'object'
    ? Object.keys(onlineResult.value).length
    : NaN;
  const online = Number.isFinite(onlineRaw) ? onlineRaw : null;

  const subscribers = subscribersResult.status === 'fulfilled' ? subscribersResult.value : null;

  const response = json(
    { installs, online, subscribers, updatedAt: new Date().toISOString() },
    200,
    { 'cache-control': 'public, max-age=' + CACHE_SECONDS }
  );

  if (cache) {
    try {
      await cache.put(cacheKey, response.clone());
    } catch (error) {
      // A cache failure must never break the response.
    }
  }

  return response;
}
