/*
  ElitePlex release history loader
  --------------------------------
  Reads every published release from the ElitePlex-updates repository so the
  website can show details (changelog + APK link) for old versions as well as
  the latest one. Falls back to the bundled static list when GitHub is offline.
*/
(() => {
  const API = 'https://api.github.com/repos/EliteManish/ElitePlex-updates/releases?per_page=100';

  const fallback = [
    {
      tag_name: 'v6.1.7',
      published_at: '2026-12-08T00:00:00Z',
      body: 'ElitePlex v6.1.7\n• Fixed HTTP 429 download failures with retry/backoff\n• Downloads still support pause, resume and cancel\n• Share links open the same movie/series in the same provider\n• New EP play logo and TV detail scrolling fixes',
      assets: [{ name: 'ElitePlex.apk', browser_download_url: 'https://github.com/EliteManish/ElitePlex-updates/releases/download/v6.1.7/ElitePlex.apk' }]
    },
    {
      tag_name: 'v6.1.5',
      published_at: '2026-12-08T00:00:00Z',
      body: 'ElitePlex v6.1.5\n• Live TV now goes truly full-screen on Android TV, Google TV & Fire TV\n• TV playback no longer forces portrait or traps the Back button\n• Picture-in-Picture is hidden on TVs and guarded on Android 7.x\n• Better Fire TV detection and remote-friendly nav focus',
      assets: [{ name: 'ElitePlex.apk', browser_download_url: 'https://github.com/EliteManish/ElitePlex-updates/releases/download/v6.1.5/ElitePlex.apk' }]
    },
    {
      tag_name: 'v6.1.4',
      published_at: '2026-12-07T00:00:00Z',
      body: 'ElitePlex v6.1.4\n• Full Android TV, Google TV & Fire TV support\n• Leanback launcher entry and dedicated TV banner\n• D-pad navigation rail with remote-friendly focus rings\n• Live TV remote channel and playback controls',
      assets: [{ name: 'ElitePlex.apk', browser_download_url: 'https://github.com/EliteManish/ElitePlex-updates/releases/download/v6.1.4/ElitePlex.apk' }]
    }
  ];

  async function load() {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(API, {
        cache: 'no-store',
        signal: controller.signal,
        headers: { Accept: 'application/vnd.github+json' }
      });
      clearTimeout(timer);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      if (!Array.isArray(data) || !data.length) throw new Error('No releases');
      return data
        .filter(r => !r.draft && r.tag_name)
        .sort((a, b) => new Date(b.published_at || 0) - new Date(a.published_at || 0));
    } catch (error) {
      return fallback;
    }
  }

  window.ElitePlexReleases = { load };
})();
