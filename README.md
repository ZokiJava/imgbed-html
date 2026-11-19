# 静态HTML图床 by Kirinchew

一个纯静态的图床网站：自动遍历 `index.html` 同目录及**所有子目录**中的图片，为每张图片生成三种格式的链接并支持**一键复制**：

| 格式 | 示例 |
| --- | --- |
| 图床 URL | `https://你的域名/images/1.jpg` |
| Markdown | `![images/1](https://你的域名/images/1.jpg)` |
| HTML | `<img src="https://你的域名/images/1.jpg" alt="images/1">` |

****通过在本地修改文件，上传到git来实现图片的上传与删除****

## 目录结构

```
imgbed-html/
├── index.html              # 首页
├── app.js                  # 页面逻辑（链接生成 / 复制 / 筛选 / 预览）
├── style.css               # 页面样式
├── serve.js                # 本地一键启动：自动生成清单 + 静态服务器
├── package.json            # npm 脚本（generate / build / start / dev）
├── generate-manifest.js    # Node.js 生成脚本（可当模块复用）
├── generate-manifest.ps1   # PowerShell 生成脚本（无 Node 时使用）
├── scripts/build.js        # 构建脚本：产出 dist/，自动生成清单 + 压缩缩略图
├── manifest.json           # 图片清单（自动生成，不入库）
├── .gitignore              # 忽略依赖/产物/清单
├── images/                 # 你的图片（可放任意子目录）
└── assets/                 # 示例：子目录中的图片也会被扫描
```

## 工作原理

纯静态托管（EdgeOne Pages / COS）无法在浏览器端枚举目录，因此提供一个**生成脚本**，把图片清单固化到 `manifest.json`；页面运行时读取该清单，再基于当前访问域名自动拼出完整链接。

> 添加/删除/重命名图片后，只需重新运行生成脚本并上传更新即可，前端代码无需改动。

## 本地预览

一键预览（**启动时自动扫描并生成 manifest.json**，无需手动跑脚本）：

```bash
node serve.js
# 或 npm start / npm run dev
```

浏览器打开 `http://localhost:8080`。

手动方式：

```bash
# 1. 生成（刷新）图片清单
node generate-manifest.js
# 或 .\generate-manifest.ps1

# 2. 启动本地静态服务器（任选其一）
python -m http.server 8080
# npx serve
```

> 注意：必须通过 HTTP(S) 访问，直接用文件方式打开（`file://`）浏览器会因安全策略禁止读取 `manifest.json`。

## 部署到腾讯云 EdgeOne

### 方案 A：EdgeOne Pages（推荐）

支持「Git 自动构建」与「手动上传 zip」两种方式。

**① 绑定 Git 仓库（自动构建，推荐，与你当前的工作流完美配合）**

1. 控制台进入 **边缘云服务 EdgeOne → 边缘应用 → Pages**，创建 Pages 应用并绑定你的 Git 仓库；
2. 配置构建参数：
   - 构建命令：`npm run build`（等价于 `node scripts/build.js`）
   - 发布目录：`dist/`
   - 安装命令：`npm install`（生成缩略图需要 `sharp`，未安装时会自动跳过并降级）
3. 之后只要 `git push`（新增/删除图片 = 往仓库增删图片文件），EdgeOne 就会**自动构建**，在 `dist/` 里重新生成 `manifest.json` 并发布——你**不需要手动运行任何生成脚本**；
4. 绑定自定义域名，EdgeOne 会自动签发 HTTPS。

**② 手动上传 zip**

1. 本地执行 `npm run build`，得到 `dist/` 目录；
2. 把 `dist/` 打包成 zip 上传，入口文件保持 `index.html`；
3. 绑定自定义域名。

### 方案 B：COS 对象存储 + EdgeOne CDN

1. 在对象存储 COS 开通一个**公有读**存储桶，把整个目录上传；
2. 开启「静态网站」功能，索引文档填 `index.html`；
3. 在 EdgeOne 接入你的站点，源站类型选择「对象存储 COS 静态网站」；
4. 配置加速域名与 HTTPS，CNAME 接入后即可访问。

## 常见问题

**Q：新增图片后页面没有变化？**
A：重新运行 `node generate-manifest.js`（本地预览可直接用 `node serve.js`，启动时自动刷新），并把新的 `manifest.json` 与图片一起上传部署。

**Q：能否"打开网页时自动生成 manifest.json"？**
A：纯静态托管下做不到——浏览器没有枚举服务器目录的能力，静态站点也不提供目录列表 API，必须有"能读文件系统的一方"来生成清单。三种自动化替代方案：

1. **推送代码时自动生成（推荐）**：EdgeOne Pages 绑定 Git 仓库后设置构建命令 `npm run build`（即 `node scripts/build.js`）、发布目录 `dist/`，每次 `git push` 平台会自动重新生成 `manifest.json` 并部署——你只需要往仓库里加/删图片后推代码，不需要手动跑脚本；
2. **本地一键：`node serve.js`**：本地启动服务器时自动扫描并刷新清单（本项目已内置）；
3. **边缘函数动态生成（进阶）**：用腾讯云 EdgeOne 边缘函数，在请求 `manifest.json` 时动态调用对象存储 COS 的 ListObjects API 实时生成——能做到真正"打开即生成"，但需要 COS + 边缘函数配合，且产生函数调用费用，适合图片频繁被外部修改的场景。

**Q：文件名包含中文/空格/特殊字符？**
A：图片 URL 会按路径逐段做百分号编码，浏览器可正常访问，不影响图片显示。

**Q：图片放在多级子目录可以吗？**
A：可以，脚本会递归扫描全部子目录；页面还支持按文件夹筛选与文件名搜索。

**Q：如何让页面更省流量（用缩略图代替原图预览）？**
A：构建时（`npm run build`）会用 `sharp` 为每张图生成一张 `360px` 的 webp 压缩缩略图到 `dist/thumbs/`。页面卡片**只加载缩略图**（配合懒加载，滚动到才下载），大图预览和复制的三种链接仍指向**原图**，从而把首屏/浏览流量降到原图的数分之一。若未安装 `sharp`，构建会自动降级为懒加载原图，功能不受影响。

**Q：本地预览能生成缩略图吗？**
A：本地 `node serve.js` 为快速预览不生成缩略图（用原图+懒加载）。需要缩略图效果时执行 `npm run build` 后预览 `dist/`，或部署到线上（Git 自动构建会自动生成）。
