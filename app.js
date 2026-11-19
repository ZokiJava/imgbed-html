'use strict';

/**
 * 静态图床 - 页面逻辑
 * 读取同目录下 manifest.json 中的图片清单，为每张图片生成并支持一键复制：
 *   1) 图床 URL        https://域名/图片路径
 *   2) Markdown 链接   ![alt](url)
 *   3) HTML 链接       <img src="url" alt="alt">
 */
(function () {
  /* ---------------- DOM 引用 ---------------- */
  const gallery = document.getElementById('gallery');
  const emptyEl = document.getElementById('empty');
  const statsEl = document.getElementById('stats');
  const searchEl = document.getElementById('search');
  const folderEl = document.getElementById('folderFilter');
  const copyAllUrlEl = document.getElementById('copyAllUrl');
  const copyAllMdEl = document.getElementById('copyAllMd');
  const copyAllHtmlEl = document.getElementById('copyAllHtml');
  const lightbox = document.getElementById('lightbox');
  const lbImg = document.getElementById('lbImg');
  const lbCaption = document.getElementById('lbCaption');

  /* ---------------- 状态 ---------------- */
  const manifest = { images: [] };
  let searchText = '';
  let currentFolder = '';
  let filtered = [];
  let lbIndex = 0;

  /* ---------------- 工具函数 ---------------- */

  // index.html 所在目录的绝对 URL（以 / 结尾）
  function getBaseUrl() {
    let href = location.href.split('#')[0].split('?')[0];
    if (!href.endsWith('/')) {
      href = href.substring(0, href.lastIndexOf('/') + 1);
    }
    return href;
  }

  // 相对路径 -> 可安全访问的 URL 路径（保留 / 分隔符，逐段编码）
  function encodePath(p) {
    return String(p).split('/').map(encodeURIComponent).join('/');
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Markdown alt 文本中的 [ 和 ] 需要反斜杠转义
  function escapeMdAlt(s) {
    return String(s).replace(/[\\[\]]/g, (c) => '\\' + c);
  }

  function formatSize(bytes) {
    if (bytes === null || bytes === undefined) return '';
    const units = ['B', 'KB', 'MB', 'GB'];
    let v = bytes;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return v.toFixed(i === 0 || v >= 10 ? 0 : 1) + ' ' + units[i];
  }

  /* ---------------- 链接生成 ---------------- */
  function buildLinks(img) {
    const url = getBaseUrl() + encodePath(img.path);
    const alt = img.folder ? img.folder + '/' + img.name : img.name;
    const markdown = '![' + escapeMdAlt(alt) + '](' + url + ')';
    const html = '<img src="' + escapeHtml(url) + '" alt="' + escapeHtml(alt) + '">';
    return { url, markdown, html };
  }

  // 卡片缩略图优先使用压缩缩略图（thumb），无缩略图时回退到原图（配合懒加载）
  function thumbSrc(img) {
    const rel = img.thumb || img.path;
    return getBaseUrl() + encodePath(rel);
  }

  /* ---------------- 筛选 ---------------- */
  function filteredImages() {
    const kw = searchText.trim().toLowerCase();
    return manifest.images.filter((img) => {
      if (currentFolder && img.folder !== currentFolder) return false;
      if (kw) {
        const hay = (img.path + '\u0000' + img.name).toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }

  /* ---------------- 渲染 ---------------- */
  function render() {
    filtered = filteredImages();
    gallery.innerHTML = filtered.map(cardHTML).join('');
    emptyEl.hidden = filtered.length > 0;
    updateStats();
    updateCopyAllState();
  }

  function updateStats() {
    const total = manifest.images.length;
    const bytes = manifest.images.reduce((s, img) => s + (img.size || 0), 0);
    const parts = ['共 ' + total + ' 张图片', '总大小 ' + formatSize(bytes)];
    if (filtered.length !== total) parts.push('当前显示 ' + filtered.length + ' 张');
    statsEl.textContent = parts.join(' · ');
  }

  function updateCopyAllState() {
    const dis = filtered.length === 0;
    copyAllUrlEl.disabled = dis;
    copyAllMdEl.disabled = dis;
    copyAllHtmlEl.disabled = dis;
  }

  function cardHTML(img, idx) {
    const { url, markdown, html } = buildLinks(img);
    const folderName = img.folder || '根目录';
    return (
      '<div class="card">' +
        '<button class="thumb" data-action="preview" data-idx="' + idx + '" title="点击查看原图">' +
          '<img src="' + escapeHtml(thumbSrc(img)) + '" alt="' + escapeHtml(img.name) +
            '" loading="lazy" decoding="async" />' +
        '</button>' +
        '<div class="info">' +
          '<div class="path" title="' + escapeHtml(img.path) + '">' +
            '<span class="badge">' + escapeHtml(folderName) + '</span>' +
            '<span class="fname">' + escapeHtml(img.name) + '</span>' +
            '<span class="fsize">' + formatSize(img.size) + '</span>' +
          '</div>' +
          linkRow('URL', url, 'url', idx) +
          linkRow('Markdown', markdown, 'markdown', idx) +
          linkRow('HTML', html, 'html', idx) +
        '</div>' +
      '</div>'
    );
  }

  function linkRow(label, value, type, idx) {
    return (
      '<div class="row">' +
        '<div class="row-label">' + label + '</div>' +
        '<div class="row-value" title="' + escapeHtml(value) + '">' +
          escapeHtml(value) +
        '</div>' +
        '<button class="copy" data-action="copy" data-idx="' + idx + '" data-type="' + type + '">复制</button>' +
      '</div>'
    );
  }

  /* ---------------- 复制 ---------------- */
  // 复制文本到剪贴板。
  // 关键：优先在「用户点击手势」的同步栈内执行 execCommand('copy')，
  // 这是不依赖 HTTPS、兼容性最好的方式；仅当同步方式失败时才兜底
  // 尝试 navigator.clipboard（要求 HTTPS 或 localhost）。
  function copyText(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.width = '2em';
    ta.style.height = '2em';
    ta.style.padding = '0';
    ta.style.border = '0';
    ta.style.outline = 'none';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    ta.style.zIndex = '-1';
    document.body.appendChild(ta);
    ta.focus({ preventScroll: true });
    ta.select();
    ta.setSelectionRange(0, text.length);

    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);

    if (ok) return Promise.resolve(true);
    // 同步方式失败时的最后兜底
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(
        () => true,
        () => false
      );
    }
    return Promise.resolve(false);
  }

  function flashCopyButton(btn, ok) {
    if (!btn) return;
    const orig = btn.textContent;
    btn.textContent = ok ? '✓ 已复制' : '复制失败';
    btn.classList.remove('ok', 'fail');
    btn.classList.add(ok ? 'ok' : 'fail');
    setTimeout(() => {
      btn.textContent = orig;
      btn.classList.remove('ok', 'fail');
    }, 1600);
  }

  function aggregate(type) {
    return filtered.map((img) => buildLinks(img)[type]).join('\n');
  }
  /* ---------------- 大图预览 ---------------- */
  function openLightbox(idx) {
    if (!filtered.length) return;
    lbIndex = (idx + filtered.length) % filtered.length;
    showLbImage();
    lightbox.hidden = false;
    document.body.classList.add('no-scroll');
  }

  function showLbImage() {
    const img = filtered[lbIndex];
    const { url } = buildLinks(img);
    lbImg.src = url;
    lbImg.alt = img.name;
    lbCaption.textContent = img.path + '  (' + (lbIndex + 1) + ' / ' + filtered.length + ')';
  }

  function closeLightbox() {
    lightbox.hidden = true;
    lbImg.removeAttribute('src');
    document.body.classList.remove('no-scroll');
  }

  function stepLb(dir) {
    lbIndex = (lbIndex + dir + filtered.length) % filtered.length;
    showLbImage();
  }

  /* ---------------- 事件绑定 ---------------- */
  searchEl.addEventListener('input', () => {
    searchText = searchEl.value;
    render();
  });

  folderEl.addEventListener('change', () => {
    currentFolder = folderEl.value;
    render();
  });

  gallery.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const idx = Number(btn.dataset.idx);
    if (btn.dataset.action === 'preview') { openLightbox(idx); return; }
    if (btn.dataset.action === 'copy') {
      const img = filtered[idx];
      if (!img) return;
      const text = buildLinks(img)[btn.dataset.type];
      copyText(text).then((ok) => flashCopyButton(btn, ok));
    }
  });

  [
    [copyAllUrlEl, 'url'],
    [copyAllMdEl, 'markdown'],
    [copyAllHtmlEl, 'html'],
  ].forEach(([btn, type]) => {
    btn.addEventListener('click', () => {
      const text = aggregate(type);
      if (!text) return;
      copyText(text).then((ok) => flashCopyButton(btn, ok));
    });
  });

  document.addEventListener('keydown', (e) => {
    if (lightbox.hidden) return;
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowLeft') stepLb(-1);
    else if (e.key === 'ArrowRight') stepLb(1);
  });
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  document.querySelector('.lb-close').addEventListener('click', closeLightbox);
  document.querySelector('.lb-prev').addEventListener('click', (e) => {
    e.stopPropagation();
    stepLb(-1);
  });
  document.querySelector('.lb-next').addEventListener('click', (e) => {
    e.stopPropagation();
    stepLb(1);
  });

  /* ---------------- 初始化 ---------------- */
  function showError(msg) {
    document.getElementById('errorBox').hidden = false;
    document.getElementById('errorBox').textContent = '⚠️ ' + (msg || '未知错误');
    statsEl.textContent = '加载失败';
    emptyEl.hidden = false;
    emptyEl.querySelector('.detail').textContent =
      '请确认已运行 node generate-manifest.js 生成 manifest.json；' +
      '且通过 HTTP(S) 访问本页（本地可用 python -m http.server 8080 或 npx serve）。';
  }

  function initFolders() {
    const folders = Array.from(
      new Set(manifest.images.map((img) => img.folder).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
    folders.forEach((f) => {
      const opt = document.createElement('option');
      opt.value = f;
      opt.textContent = f;
      folderEl.appendChild(opt);
    });
  }

  (async function init() {
    try {
      const res = await fetch('./manifest.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('manifest.json 加载失败（HTTP ' + res.status + '）');
      const data = await res.json();
      if (!data || !Array.isArray(data.images)) {
        throw new Error('manifest.json 格式不正确，请重新运行生成脚本');
      }
      manifest.images = data.images || [];
      if (!manifest.images.length) {
        emptyEl.hidden = false;
        emptyEl.querySelector('.detail').textContent =
          '当前目录（含子目录）没有找到图片。请先放入图片，再运行 node generate-manifest.js。';
      }
      initFolders();
      render();
    } catch (e) {
      showError(e.message);
    }
  })();
})();
