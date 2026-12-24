#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const requested = process.argv[2]?.replace(/^v/, '');
if (!requested || !/^\d+\.\d+\.\d+$/.test(requested)) {
  console.error('Kullanım: npm run version:bump -- 0.2.0');
  process.exit(1);
}

const root = process.cwd();
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const write = (relative, content) => fs.writeFileSync(path.join(root, relative), content);

function bumpJson(relative, mutate) {
  const data = JSON.parse(read(relative));
  mutate(data);
  write(relative, `${JSON.stringify(data, null, 2)}\n`);
}

bumpJson('package.json', (data) => {
  data.version = requested;
});
bumpJson('package-lock.json', (data) => {
  data.version = requested;
  if (data.packages?.['']) data.packages[''].version = requested;
});
bumpJson('src-tauri/tauri.conf.json', (data) => {
  data.version = requested;
});

function bumpCargoToml(relative) {
  const source = read(relative);
  const pattern = /(\[package\][\s\S]*?\nversion = ")[^"]+(")/;
  if (!pattern.test(source)) throw new Error(`${relative}: [package] version bulunamadı`);
  const updated = source.replace(pattern, `$1${requested}$2`);
  write(relative, updated);
}
bumpCargoToml('src-tauri/Cargo.toml');
bumpCargoToml('linux-launcher/Cargo.toml');

function bumpCargoLock(relative, packageName) {
  const source = read(relative);
  const pattern = new RegExp(`(name = "${packageName}"\\nversion = ")[^"]+(")`);
  if (!pattern.test(source)) throw new Error(`${relative}: ${packageName} sürümü bulunamadı`);
  const updated = source.replace(pattern, `$1${requested}$2`);
  write(relative, updated);
}
bumpCargoLock('src-tauri/Cargo.lock', 'kitaplik');
bumpCargoLock('linux-launcher/Cargo.lock', 'kitaplik-linux');

console.log(`Sürüm ${requested} olarak güncellendi.`);
console.log('Şimdi commit edip `v' + requested + '` etiketini push edin.');
