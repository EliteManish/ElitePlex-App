/*
  ElitePlex version loader
  ------------------------
  Reads the same version.json the app itself uses for update checks, so the
  website always shows the latest changelog and APK download link.

  Both mirrors are tried in parallel and the highest versionCode wins, so the
  site picks up a new release as soon as version.json is updated in the
  ElitePlex-updates repo.

  Exposes: window.ElitePlexVersion.load() -> Promise<version|null>
*/
(() => {
  const SOURCES = [
    'https://cdn.jsdelivr.net/gh/EliteManish/ElitePlex-updates@main/version.json',
    'https://raw.githubusercontent.com/EliteManish/ElitePlex-updates/main/version.json'
  ];

  const versionCode = value => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  };

  async function fetchVersion(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      if (!data || !data.versionName || !data.downloadUrl) throw new Error('Invalid version data');
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  async function load() {
    const results = await Promise.allSettled(SOURCES.map(fetchVersion));
    const versions = results
      .filter(result => result.status === 'fulfilled')
      .map(result => result.value)
      .sort((a, b) => versionCode(b.versionCode) - versionCode(a.versionCode));
    return versions[0] || null;
  }

  window.ElitePlexVersion = { load };
})();
