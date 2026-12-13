# Update notifications

ElitePlex can notify visitors when a new APK is published, in two ways:

1. **Web Push** — a real system notification on the phone/desktop, delivered
   even when the site is closed (Chrome / Edge / Firefox on Android and PC,
   Safari on iOS 16.4+ **only after the site is added to the Home Screen**).
2. **In-site banner** — when someone opens the site and the published
   `versionCode` is newer than the last one that browser saw, a banner offers
   the new download. No permission and no backend needed.

Both are driven by the same `version.json` the app already uses.

## Files

| File | Purpose |
| --- | --- |
| `sw.js` | Service worker: receives push messages and opens `/#timeline` on tap. |
| `push-client.js` | Asks permission, subscribes with the VAPID public key, calls the API. |
| `stats.js` | Refreshes the hero strip (installs, online, alert subscribers) every minute. |
| `functions/api/stats.js` | Aggregates Firebase installs/online + KV subscribers, cached 60s. |
| `functions/api/push/subscribe.js` | Stores a subscription in Cloudflare KV. |
| `functions/api/push/unsubscribe.js` | Removes a subscription. |
| `functions/api/push/broadcast.js` | Sends a message to every subscription (secret protected). |
| `functions/api/push/_lib.js` | Shared helpers (not routed because of the `_`). |

Subscriptions are stored in Cloudflare KV under `sub:<sha256(endpoint)>`, so the
whole endpoint never appears in a key. Endpoints that return `404`/`410` are
deleted automatically during a broadcast.

## Cloudflare Pages setup (one time)

In **Cloudflare dashboard → Workers & Pages → ElitePlex-App → Settings**:

1. **Functions → KV namespace bindings → Add binding**
   - Variable name: `PUSH_KV`
   - KV namespace: create one called `eliteplex-push` (free plan is fine)
2. **Environment variables → Production → Add**
   - `VAPID_PUBLIC_KEY` = `BErwoji6aNxrm5sZ3aCrI85rZf4fiUiJ9S9cmwMmXDn9tgsyPXgD9h3AaKHCjX3Go0RnfuI73wnsiqLPsOVAq8w`
   - `VAPID_PRIVATE_KEY` = **the private key generated with this public key** (kept out of git)
   - `VAPID_SUBJECT` = `mailto:217383839+EliteManish@users.noreply.github.com`
   - `PUSH_BROADCAST_SECRET` = a long random string (same value as the GitHub secret)
3. **Deployments → Retry deployment** (or push any commit) so the bindings and
   variables reach the running Functions.

The public key is also embedded in `push-client.js`; if keys are ever rotated,
update both places.

## Automatic broadcast on release

`.github/workflows/notify-push.yml` in
[`EliteManish/ElitePlex-updates`](https://github.com/EliteManish/ElitePlex-updates)
runs whenever `version.json` changes on `main`. It builds a notification from
the changelog and calls:

```
POST https://eliteplex.pages.dev/api/push/broadcast
Authorization: Bearer <PUSH_BROADCAST_SECRET>
```

Add these **repository secrets** to `ElitePlex-updates` (Settings → Secrets and
variables → Actions):

| Secret | Value |
| --- | --- |
| `PUSH_BROADCAST_URL` | `https://eliteplex.pages.dev/api/push/broadcast` |
| `PUSH_BROADCAST_SECRET` | same random string as the Cloudflare variable |

The workflow can also be started manually from the Actions tab.

## Testing

```sh
# Is everything wired? (returns the subscriber count)
curl -H "authorization: Bearer $PUSH_BROADCAST_SECRET" \
  https://eliteplex.pages.dev/api/push/broadcast

# Count only, send nothing
curl -X POST https://eliteplex.pages.dev/api/push/broadcast \
  -H "authorization: Bearer $PUSH_BROADCAST_SECRET" \
  -H "content-type: application/json" \
  -d '{"title":"Test","body":"Push test","dryRun":true}'

# Real test message
curl -X POST https://eliteplex.pages.dev/api/push/broadcast \
  -H "authorization: Bearer $PUSH_BROADCAST_SECRET" \
  -H "content-type: application/json" \
  -d '{"title":"ElitePlex test","body":"Notifications are working.","url":"https://eliteplex.pages.dev/#timeline","tag":"test"}'
```

On the site: tap **🔔 Get update alerts** → allow notifications → send the test
command above. The notification should appear and open the release section.

## Live numbers on the site

The hero shows three auto-updating values from `GET /api/stats` (refreshed
every 60 seconds):

- **Installs** — Firebase RTDB `stats/totalDownloads`, which the app increments
  once per installation.
- **Online now** — number of children under `stats/online`, maintained by the
  app's presence listener.
- **Update alerts** — number of push subscriptions stored in KV.

The endpoint caches for 60 seconds and the cache is cleared as soon as someone
subscribes or unsubscribes, so the alert count stays current.

## Notification icon

`icon-192.png` (large icon), `badge-72.png` (white monochrome status-bar badge),
`icon-512.png` and `icon-maskable-512.png` (PWA / Add to Home Screen) are used by
`sw.js`, `broadcast.js` and `manifest.webmanifest`. Replace those four files to
rebrand notifications.

## Notes

- Permission must be requested from a tap (browser rule), which is why the
  alerts button exists. The site never asks on page load.
- Users can turn alerts off from the same button (it shows **🔔 Alerts on**).
- If permission was blocked, the button shows **🔔 Alerts blocked** and the
  user has to re-enable it in the browser’s site settings.
- Web Push cannot be delivered to iOS Safari unless the site is installed via
  **Add to Home Screen**; everywhere else regular browser notifications work.
- The banner uses `localStorage` (`ep-seen-vc`) and never uses cookies.
