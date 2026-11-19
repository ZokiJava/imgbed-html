#!/usr/bin/env node
'use strict';
/*
 * generate-manifest.js
 * 递归扫描指定目录（默认：脚本自身所在目录）及所有子目录中的图片，
 * 生成 manifest.json，供 index.html 读取后为每张图片生成 图床 URL / Markdown / HTML 链接。
 *
 * 直接运行：  node generate-manifest.js
 *             （Windows 也可运行 generate-manifest.ps1）
 * 作为模块复用：const { scan, writeManifest } = require('./generate-manifest.js');
 *               writeManifest(rootDir, outFile);
 */
const fs = require('fs');
const path = require('path');

const IMAGE_EXT = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp',
  '.svg', '.ico', '.avif', '.tif', '.tiff',
]);
const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', '.idea', 'dist', 'thumbs', 'scripts']);

function walk(root, dir) {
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
        result.push(...walk(root, path.join(dir, entry.name)));
      }
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (IMAGE_EXT.has(ext)) {
        const full = path.join(dir, entry.name);
        const rel = path.relative(root, full).split(path.sep).join('/');
        const stats = fs.statSync(full);
        const name = path.basename(entry.name, path.extname(entry.name));
        const folder = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
        result.push({ path: rel, name, size: stats.size, folder });
      }
    }
  }
  return result;
}

// 扫描 rootDir 下所有图片，返回按路径排序的清单数组。
// 若存在对应缩略图（thumbs/<原图去扩展名>.webp），会在每一项上附 thumb 字段。
function scan(rootDir) {
  const list = walk(rootDir, rootDir).sort((a, b) =>
    a.path.localeCompare(b.path, 'zh-Hans-CN', { numeric: true })
  );
  for (const img of list) {
    const dot = img.path.lastIndexOf('.');
    const noExt = dot > -1 ? img.path.slice(0, dot) : img.path;
    const thumbRel = 'thumbs/' + noExt + '.webp';
    if (fs.existsSync(path.join(rootDir, thumbRel))) {
      img.thumb = thumbRel;
    }
  }
  return list;
}

// 把清单写入 outFile，返回图片数组
function writeManifest(rootDir, outFile, onLog) {
  const images = scan(rootDir);
  const manifest = {
    generatedAt: new Date().toISOString(),
    count: images.length,
    images,
  };
  fs.writeFileSync(outFile, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
  if (typeof onLog === 'function') onLog(images);
  return images;
}

if (require.main === module) {
  const ROOT = __dirname;
  writeManifest(ROOT, path.join(ROOT, 'manifest.json'), (list) => {
    console.log(`✔ 已生成 manifest.json，共扫描到 ${list.length} 张图片\n`);
    for (const img of list) console.log(`  - ${img.path}`);
  });
}

module.exports = { scan, writeManifest };
