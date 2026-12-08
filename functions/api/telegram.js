// Cloudflare Pages Function: /api/telegram?url=https://t.me/ElitePlex/6
// Reads only publicly accessible t.me pages. No login, no private-channel access.
const H = { 'user-agent': 'Mozilla/5.0 (compatible; ElitePlexInspector/1.0)', 'accept-language': 'en' };
const HOSTS = new Set(['t.me', 'www.t.me', 'telegram.me', 'telegram.dog']);
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json;charset=utf-8', 'cache-control': 'no-store' } });
const dec = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const txt = h => dec((h || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim();
const m1 = (h, re) => { const m = h.match(re); return m ? m[1] : null; };
const meta = (h, p) => { const m = h.match(new RegExp('<meta property="' + p + '" content="([^"]*)"', 'i')); return m ? dec(m[1]) : null; };

async function get(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
  try {
    const r = await fetch(url, { headers: H, redirect: 'follow', signal: c.signal, cf: { cacheTtl: 0 } });
    return { status: r.status, url: r.url, retryAfter: r.headers.get('retry-after'), html: r.status === 429 ? '' : await r.text() };
  } catch (e) { return { error: e.name === 'AbortError' ? 'timeout' : 'network_error' }; }
  finally { clearTimeout(t); }
}

function parseCount(h) {
  const x = m1(h, /class="tgme_page_extra">([^<]*)</);
  if (!x) return { count: null, unit: null, extra: null };
  const raw = dec(x).replace(/\u00a0/g, ' ').trim();
  const m = raw.match(/(\d[\d\s,.]*)\s*(members?|subscribers?)/i);
  return m ? { count: parseInt(m[1].replace(/[\s,.]/g, ''), 10), unit: m[2].toLowerCase().replace(/s$/, ''), extra: raw } : { count: null, unit: null, extra: raw };
}

// Fetches a public preview page. Never assumes a missing count is zero (count stays null).
async function lookup(url) {
  const at = new Date().toISOString(), r = await get(url);
  if (r.error) return { status: r.error, fetchedAt: at };
  if (r.status === 429) return { status: 'rate_limited', retryAfter: r.retryAfter, fetchedAt: at };
  if (r.status >= 400) return { status: 'http_error', httpStatus: r.status, fetchedAt: at };
  const h = r.html;
  const name = txt(m1(h, /class="tgme_page_title"[^>]*>([\s\S]*?)<\/div>/) || '') || null;
  const redirectedTo = r.url && r.url.split('?')[0] !== url ? r.url : null;
  if (!name) return { status: 'unavailable', note: 'No public preview. The link may be expired, revoked or invalid.', redirectedTo, fetchedAt: at };
  const c = parseCount(h);
  return {
    status: c.count != null ? 'ok' : 'partial', name,
    photo: m1(h, /class="tgme_page_photo_image"[^>]*src="([^"]+)"/) || meta(h, 'og:image'),
    description: txt(m1(h, /class="tgme_page_description"[^>]*>([\s\S]*?)<\/div>/) || '') || null,
    count: c.count, unit: c.unit, extra: c.extra, redirectedTo, fetchedAt: at
  };
}

const OTHER = new Set(['addstickers', 'addemoji', 'proxy', 'socks', 'share', 'login', 'setlanguage', 'addtheme', 'boost', 'giftcode', 'invoice', 'addlist', 'contact', 'm', 'iv']);
function classify(u) {
  const p = u.pathname.split('/').filter(Boolean);
  if (!p.length) return { kind: 'other', type: 'Telegram link' };
  if (p[0][0] === '+' || p[0] === 'joinchat') return { kind: 'invite', type: 'Private invite link' };
  if (p[0] === 'c') return { kind: 'private_post', type: 'Private channel post link' };
  if (OTHER.has(p[0])) return { kind: 'other', type: p[0] === 'addlist' ? 'Chat folder link' : 'Other Telegram link' };
  if (p[1] && /^\d+$/.test(p[1])) return { kind: 'post', type: 'Public post link', username: p[0] };
  return { kind: 'public', type: 'Public username link', username: p[0] };
}

async function linkRecord(raw) {
  const u = new URL(raw), c = classify(u);
  const link = 'https://t.me' + u.pathname;
  const rec = { url: link, ...c };
  if (c.kind === 'private_post' || c.kind === 'other') return { ...rec, status: 'not_previewable', note: 'This link type has no public channel preview.', fetchedAt: new Date().toISOString() };
  const target = c.kind === 'post' ? 'https://t.me/' + c.username : link;
  const l = await lookup(target);
  if (l.status === 'ok' || l.status === 'partial') {
    if (l.unit === 'subscriber') rec.type = c.kind === 'invite' ? 'Channel invite link' : 'Public channel';
    else if (l.unit === 'member') rec.type = c.kind === 'invite' ? 'Group invite link' : 'Public group';
    else if (c.kind === 'public' && /^@/.test(l.extra || '')) rec.type = /bot$/i.test(c.username) ? 'Bot' : 'User or other profile';
  }
  return { ...rec, ...l };
}

export async function onRequest({ request }) {
  const input = new URL(request.url).searchParams.get('url') || '';
  const m = input.trim().match(/^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\/(?:s\/)?([A-Za-z][A-Za-z0-9_]{4,31})\/(\d+)/);
  if (!m) return J({ error: 'Enter a public Telegram post link such as https://t.me/ElitePlex/6' }, 400);
  const [, user, id] = m;

  const [e, ch] = await Promise.all([get(`https://t.me/${user}/${id}?embed=1&mode=tme`), lookup('https://t.me/' + user)]);
  if (e.error) return J({ error: 'Could not reach Telegram (' + e.error + '). Try again shortly.' }, 502);
  if (e.status === 429) return J({ error: 'Telegram is rate limiting requests. Retry after ' + (e.retryAfter || 'a short while') + '.' }, 429);
  const h = e.html || '';
  if (e.status >= 400 || !/tgme_widget_message/.test(h)) return J({ error: 'Post not found, or it is not publicly embeddable.' }, 404);

  const textHtml = m1(h, /class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/) || '';
  const text = txt(textHtml) || null;
  const found = new Set();
  const cand = [...textHtml.matchAll(/href="([^"]+)"/g)].map(x => dec(x[1])).concat(text ? text.match(/(?:https?:\/\/)?(?:t\.me|telegram\.me|telegram\.dog)\/[^\s"'<>)]+/g) || [] : []);
  for (let s of cand) {
    try { if (!/^https?:/i.test(s)) s = 'https://' + s; const u = new URL(s); if (HOSTS.has(u.hostname)) found.add('https://t.me' + u.pathname.replace(/[.,;:!?]+$/, '')); } catch {}
  }
  const reactions = [...h.matchAll(/<span class="tgme_reaction[^"]*"[^>]*>([\s\S]*?)<\/span>/g)].map(x => {
    const t = txt(x[1]), c = t.match(/(\d[\d.,]*[KkMm]?)\s*$/);
    return { emoji: t.replace(/(\d[\d.,]*[KkMm]?)\s*$/, '').trim() || null, count: c ? c[1] : null };
  });
  const links = await Promise.all([...found].slice(0, 15).map(linkRecord));

  return J({
    fetchedAt: new Date().toISOString(),
    original: {
      postUrl: `https://t.me/${user}/${id}`, channelUrl: 'https://t.me/' + user, username: user, postId: id,
      post: {
        author: txt(m1(h, /tgme_widget_message_owner_name[^>]*>([\s\S]*?)<\/a>/) || '') || null,
        photo: m1(h, /tgme_widget_message_user_photo[^>]*>\s*<img[^>]*src="([^"]+)"/),
        text, views: txt(m1(h, /class="tgme_widget_message_views">([\s\S]*?)<\/span>/) || '') || null,
        time: m1(h, /<time[^>]*datetime="([^"]+)"/), reactions: reactions.length ? reactions : null
      },
      channel: ch
    },
    links
  });
}
