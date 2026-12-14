// Run from the repository root in a fresh Cloudflare Pages checkout.
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

// Prevent publishing a model with broken walking routes or a corrupt transfer.
execFileSync(process.execPath, ['--test', 'tests/walk-physics.test.mjs'], { stdio: 'inherit' });
const revision = process.env.CF_PAGES_COMMIT_SHA || execFileSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8'}).trim();
assert.match(revision, /^[a-f0-9]{40}$/);
const repo = 'itzaiguy/Goldenray-3d-model';
const model = 'files/golden-ray-villa.glb';
cpSync('site', 'dist', {
  recursive: true,
  filter: file => !file.endsWith('.zip') && file !== 'site/' + model
});

const bytes = readFileSync('site/' + model);
assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
assert.equal(bytes.readUInt32LE(8), bytes.length);
const parts = [];
// Each gzip member is independent and smaller than the 25 MiB asset limit.
const chunk = 20 * 1024 * 1024;
for (let start = 0; start < bytes.length; start += chunk) {
  const data = gzipSync(bytes.subarray(start, start + chunk));
  const hash = createHash('sha256').update(data).digest('hex').slice(0, 20);
  const file = 'files/villa-' + hash + '.bin';
  writeFileSync('dist/' + file, data);
  assert(gunzipSync(readFileSync('dist/' + file)).equals(bytes.subarray(start, start + chunk)));
  parts.push('./' + file);
}
const manifest = JSON.stringify({parts, size: bytes.length});
for (const page of ['index.html', 'inspect.html']) {
  const html = readFileSync('site/' + page, 'utf8');
  assert(html.includes('<head>'));
  const withDownloads = html.replace('<div class="files">', `<div class="files">\n<a href="https://github.com/${repo}/archive/${revision}.zip">Download project</a>`);
  writeFileSync('dist/' + page, withDownloads.replace('<head>', `<head>\n<meta name="villa-parts" content='${manifest}'>`));
}
writeFileSync('dist/_redirects', `/${model} https://raw.githubusercontent.com/${repo}/${revision}/site/${model} 302\n`);
writeFileSync('dist/_headers', '/files/villa-*.bin\n  Cache-Control: public, max-age=31536000, immutable\n');
writeFileSync('dist/revision.txt', revision + '\n');
console.log('Built Golden Ray Villa', revision, parts.length, 'parts');
