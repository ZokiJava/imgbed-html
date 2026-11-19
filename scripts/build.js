'use strict';
/*
 * scripts/build.js
 * 构建脚本：把项目打包成可直接部署的 dist/ 目录，
 * 并在 dist/ 内自动生成 manifest.json。
 * 适用于 EdgeOne Pages 等平台的「Git 仓库 + 自动构建」流程。
 *
 * 用法： node scripts/build.js   （或 npm run build）
 * 部署： 发布目录 = dist/，入口 = index.html
 */
const fs = require('fs');
const path = require('path');
const { writeManifest } = require('../generate-manifest.js');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist');

const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', '.idea', 'dist', 'scripts']);
const ROOT_FILES = ['index.html', 'app.js', 'style.css', 'README.md'];

function copyTree(src, dest) {
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
        fs.mkdirSync(path.join(dest, entry.name), { recursive: true });
        copyTree(path.join(src, entry.name), path.join(dest, entry.name));
      }
    } else if (entry.isFile()) {
      fs.copyFileSync(path.join(src, entry.name), path.join(dest, entry.name));
    }
  }
}

// 清空并重建 dist
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// 复制根目录站点文件
for (const f of ROOT_FILES) {
  const src = path.join(ROOT, f);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(OUT, f));
}

// 复制全部图片目录（images / assets 等，递归）
for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
  if (entry.isDirectory() && !SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
    fs.mkdirSync(path.join(OUT, entry.name), { recursive: true });
    copyTree(path.join(ROOT, entry.name), path.join(OUT, entry.name));
  }
}

// 在 dist 内自动生成最新的 manifest.json
const images = writeManifest(ROOT, path.join(OUT, 'manifest.json'));

console.log('✔ 构建完成：' + OUT);
console.log('  已生成 dist/manifest.json，共 ' + images.length + ' 张图片');
