'use strict';
/*
 * scripts/build.js
 * 构建脚本：把项目打包成可直接部署的 dist/ 目录，
 * 并自动生成 dist/manifest.json 以及压缩缩略图 dist/thumbs/。
 * 适用于 EdgeOne Pages 等平台的「Git 仓库 + 自动构建」流程。
 *
 * 用法： node scripts/build.js   （或 npm run build）
 * 部署： 发布目录 = dist/，入口 = index.html
 */
const fs = require('fs');
const path = require('path');
const { scan, writeManifest } = require('../generate-manifest.js');

// sharp 用于生成压缩缩略图；未安装时自动跳过（页面回退为懒加载原图）
let sharp = null;
try {
  sharp = require('sharp');
} catch (e) {
  /* 可选依赖，缺失时静默降级，不影响构建 */
}

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist');
const THUMB_WIDTH = 360;   // 缩略图最大宽度（保证页面缩略清晰且体积小）
const THUMB_QUALITY = 72;  // webp 压缩质量

const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', '.idea', 'dist', 'thumbs', 'scripts']);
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

const noExtOf = (rel) => {
  const dot = rel.lastIndexOf('.');
  return dot > -1 ? rel.slice(0, dot) : rel;
};

// 为每张图片生成一张 webp 缩略图到 dist/thumbs/（镜像原相对结构）
async function genThumbs(images) {
  let count = 0;
  for (const img of images) {
    const thumbRel = path.join('thumbs', noExtOf(img.path) + '.webp');
    const outFull = path.join(OUT, thumbRel);
    fs.mkdirSync(path.dirname(outFull), { recursive: true });
    try {
      await sharp(path.join(ROOT, img.path))
        .rotate() // 修正手机等设备的 EXIF 方向
        .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
        .webp({ quality: THUMB_QUALITY })
        .toFile(outFull);
      count++;
    } catch (err) {
      console.warn('  缩略图生成失败（跳过）：' + img.path);
      console.warn('    ' + err.message);
    }
  }
  return count;
}

const main = async () => {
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

  // 生成压缩缩略图
  const srcImages = scan(ROOT);
  if (sharp && srcImages.length) {
    const n = await genThumbs(srcImages);
    console.log(`✔ 已生成 ${n}/${srcImages.length} 张压缩缩略图 → dist/thumbs/`);
  } else if (!sharp) {
    console.log('⚠ 未安装 sharp，跳过缩略图压缩（页面将懒加载原图）。可执行 npm install');
  }

  // 在 dist 内自动生成最新清单（基于 dist 扫描，使每项带上 thumb 字段）
  const images = writeManifest(OUT, path.join(OUT, 'manifest.json'));

  console.log('✔ 构建完成：' + OUT);
  console.log('  已生成 dist/manifest.json，共 ' + images.length + ' 张图片');
};

main().catch((err) => {
  console.error('构建失败：' + err.message);
  process.exit(1);
});
