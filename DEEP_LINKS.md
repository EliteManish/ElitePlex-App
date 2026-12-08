# ElitePlex share deep links

Sharing a movie or series from the app creates a link like:

```
https://eliteplex.pages.dev/share.html?provider=moviebox&id=<id>&name=<title>&tv=0&poster=<url>
```

Optional `season` and `episode` parameters are included when an episode is selected.

## How it works

1. `share.html` is the public landing page. It shows the shared title/provider and
   offers an **Open in ElitePlex** button.
2. The button opens `eliteplex://open?...` with the same parameters. The app has an
   intent filter for this custom scheme, so it works even before Android App Links
   verification is active.
3. On Android 12+ the verified HTTPS link (`https://eliteplex.pages.dev/share...`)
   opens the app directly. Verification uses `.well-known/assetlinks.json` with the
   release signing certificate of `com.eliteplex.app`.
4. The app reads the parameters and restores the same provider, then opens the
   shared movie/series (and episode, when supplied).

## Files

- `share.html` — share landing page + custom-scheme launcher.
- `.well-known/assetlinks.json` — Android App Links verification file.
- `build.js` — copies both files into the Pages output folders (`dist`, `build`,
  `public`, `out`).

Keep `assetlinks.json` in sync if the release signing certificate changes.
