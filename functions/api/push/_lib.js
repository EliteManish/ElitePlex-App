/*
  Shared helpers for the ElitePlex push API (Cloudflare Pages Functions).
  Files starting with "_" are not routed, so this is import-only.
*/

export const DEFAULT_VAPID_SUBJECT = 'mailto:217383839+EliteManish@users.noreply.github.com';

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json;charset=utf-8',
      'cache-control': 'no-store',
      ...headers
    }
  });
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqual(a, b) {
  const left = new TextEncoder().encode(String(a || ''));
  const right = new TextEncoder().encode(String(b || ''));
  let diff = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    diff |= (left[i] || 0) ^ (right[i] || 0);
  }
  return diff === 0;
}

export function isAuthorized(request, secret) {
  if (!secret) return false;
  const header = request.headers.get('authorization') || '';
  const provided = /^bearer\s+/i.test(header)
    ? header.replace(/^bearer\s+/i, '')
    : (request.headers.get('x-push-secret') || '');
  return constantTimeEqual(provided.trim(), secret.trim());
}

export function cleanText(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function validSubscription(sub) {
  if (!sub || typeof sub !== 'object') return false;
  if (typeof sub.endpoint !== 'string' || !/^https:\/\/[^\s]+$/i.test(sub.endpoint)) return false;
  if (!sub.keys || typeof sub.keys.p256dh !== 'string' || typeof sub.keys.auth !== 'string') return false;
  return sub.keys.p256dh.length > 0 && sub.keys.auth.length > 0;
}

export function vapidKeys(env) {
  return {
    subject: env.VAPID_SUBJECT || DEFAULT_VAPID_SUBJECT,
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY
  };
}

export function pushConfigured(env) {
  return Boolean(env.PUSH_KV && env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
}

// Drop the cached /api/stats response so the public subscriber count updates
// as soon as someone turns alerts on or off.
export async function clearStatsCache(request) {
  try {
    if (typeof caches === 'undefined') return;
    await caches.default.delete(new Request(new URL('/api/stats', request.url).toString(), { method: 'GET' }));
  } catch (error) {
    // Cache is best effort only.
  }
}
