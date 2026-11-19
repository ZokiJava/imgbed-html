#!/usr/bin/env node
'use strict';
/*
 * generate-manifest.js
 * 递归扫描本脚本同目录及所有子目录中的图片文件，生成 manifest.json，
 * 供 index.html 读取后为每张图片生成 图床 URL / Markdown / HTML 链接。
 *
 * 用法:  node generate-manifest.js
 *        （Windows 也可运行 generate-manifest.ps1）
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname; // 脚本所在目录，即与 index.html 同级
const IMAGE_EXT = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp',
  '.svg', '.ico', '.avif', '.tif', '.tiff',
]);
const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '.hg']);

function walk(dir) {
  const result = [];
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    return result;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
        result.push(...walk(path.join(dir, entry.name)));
      }
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (IMAGE_EXT.has(ext)) {
        const full = path.join(dir, entry.name);
        const rel = path.relative(ROOT, full).split(path.sep).join('/');
        const stats = fs.statSync(full);
        const name = path.basename(entry.name, path.extname(entry.name));
        const folder = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
        result.push({ path: rel, name, size: stats.size, folder });
      }
    }
  }
  return result;
}

const images = walk(ROOT).sort((a, b) =>
  a.path.localeCompare(b.path, 'zh-Hans-CN', { numeric: true })
);

const manifest = {
  generatedAt: new Date().toISOString(),
  count: images.length,
  images,
};

fs.writeFileSync(
  path.join(ROOT, 'manifest.json'),
  JSON.stringify(manifest, null, 2) + '\n',
  'utf-8'
);

console.log(`✔ 已生成 manifest.json，共扫描到 ${images.length} 张图片\n`);
for (const img of images) console.log(`  - ${img.path}`);
