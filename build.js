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
const outputDirs = ['dist', 'build', 'public', 'out'];

const publicExtensions = new Set([
  '.html', '.js', '.css', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico',
  '.xml', '.txt', '.webmanifest', '.json'
]);
const skipFiles = new Set(['package.json', 'package-lock.json', 'build.js']);
const publicDirs = ['.well-known'];

function copyFile(relativePath, targetDir) {
  const source = path.join(root, relativePath);
  if (!fs.existsSync(source)) return;
  const destination = path.join(targetDir, relativePath);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

function copyDir(relativeDir, targetDir) {
  const sourceDir = path.join(root, relativeDir);
  if (!fs.existsSync(sourceDir)) return;
  for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    const relativePath = path.join(relativeDir, entry.name);
    if (entry.isDirectory()) copyDir(relativePath, targetDir);
    else copyFile(relativePath, targetDir);
  }
}

const publicFiles = fs.readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => entry.name)
  .filter(name => !skipFiles.has(name))
  .filter(name => publicExtensions.has(path.extname(name).toLowerCase()));

for (const dir of outputDirs) {
  const target = path.join(root, dir);
  fs.mkdirSync(target, { recursive: true });
  for (const file of publicFiles) copyFile(file, target);
  for (const dirName of publicDirs) copyDir(dirName, target);
}

console.log('ElitePlex static site prepared for Cloudflare Pages.');
