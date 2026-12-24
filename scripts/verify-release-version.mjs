#!/usr/bin/env node
import fs from 'node:fs';

const tag = process.argv[2] ?? '';
const version = tag.replace(/^v/, '');
if (!/^v\d+\.\d+\.\d+$/.test(tag)) {
  console.error(`Geçersiz sürüm etiketi: "${tag}". Beklenen biçim: v0.2.0`);
  process.exit(1);
}

const packageVersion = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
const tauriVersion = JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json', 'utf8')).version;

function cargoVersion(relative) {
  const source = fs.readFileSync(relative, 'utf8');
  const match = source.match(/\[package\][\s\S]*?\nversion = "([^"]+)"/);
  return match?.[1];
}

const versions = {
  'package.json': packageVersion,
  'src-tauri/tauri.conf.json': tauriVersion,
  'src-tauri/Cargo.toml': cargoVersion('src-tauri/Cargo.toml'),
  'linux-launcher/Cargo.toml': cargoVersion('linux-launcher/Cargo.toml'),
};
const mismatches = Object.entries(versions).filter(([, value]) => value !== version);
if (mismatches.length > 0) {
  console.error(`Etiket sürümü ${version}, ancak dosya sürümleri uyuşmuyor:`);
  for (const [file, value] of mismatches) {
    console.error(`  ${file}: ${value ?? 'bulunamadı'}`);
  }
  console.error('Önce `npm run version:bump -- ' + version + '` çalıştırın.');
  process.exit(1);
}
console.log(`Sürüm etiketi doğrulandı: ${tag}`);
