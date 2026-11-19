'use strict';
/*
 * serve.js
 * 本地开发 / 预览服务器。
 * 启动时会【自动重新生成 manifest.json】（复用 generate-manifest.js），
 * 然后提供静态文件服务，做到"打开页面即可看到最新图片"，无需手动跑脚本。
 *
 * 用法：  node serve.js [端口]
 *         node serve.js 8080
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { writeManifest } = require('./generate-manifest.js');

// 启动时自动扫描并刷新图片清单（生成到 index.html 同级目录）
writeManifest(__dirname, path.join(__dirname, 'manifest.json'), (list) =>
  console.log(`✔ 已自动生成 manifest.json，共 ${list.length} 张图片`)
);

const ROOT = __dirname;
const PORT = Number(process.argv[2]) || 8080;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const filePath = urlPath === '/' ? '/index.html' : urlPath;
  const full = path.normalize(path.join(ROOT, filePath));

  // 防止目录穿越
  if (!full.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Forbidden');
  }

  fs.readFile(full, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
    });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`✔ manifest.json 已自动重新生成`);
  console.log(`✔ 静态服务器已启动：http://localhost:${PORT}`);
  console.log('  按 Ctrl+C 停止');
});
