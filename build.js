/*
  Cloudflare Pages build step.
  The site is plain static HTML, so there is nothing to compile. This only
  copies the public files into the usual output folders, which keeps the
  deploy working whether the Pages output directory is dist, build, public,
  out or the repository root.
*/
const fs = require('fs');
const path = require('path');

const root = __dirname;
const publicFiles = [
  'index.html',
  'download.html',
  'version.js',
  'logo.png',
  'Home.png',
  'LiveTV.png',
  'Movies.png',
  'Series.png',
  'Video_Player.png',
  'google5d3a41196d6adc6c.html'
];

const outputDirs = ['dist', 'build', 'public', 'out'];

for (const dir of outputDirs) {
  const target = path.join(root, dir);
  fs.mkdirSync(target, { recursive: true });
  for (const file of publicFiles) {
    const source = path.join(root, file);
    if (fs.existsSync(source)) {
      fs.copyFileSync(source, path.join(target, file));
    }
  }
}

console.log('ElitePlex static site prepared for Cloudflare Pages.');
