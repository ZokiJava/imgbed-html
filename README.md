# 静态图床 by Kirinchew

一个纯静态的图床网站：自动遍历 `index.html` 同目录及**所有子目录**中的图片，为每张图片生成三种格式的链接并支持**一键复制**：

| 格式 | 示例 |
| --- | --- |
| 图床 URL | `https://你的域名/assets/1.jpg` |
| Markdown | `![assets/1](https://你的域名/assets/1.jpg)` |
| HTML | `<img src="https://你的域名/assets/1.jpg" alt="assets/1">` |

****通过在本地修改文件，上传到git来实现图片的上传与删除****

## 目录结构

```
imgbed-html/
├── index.html              # 首页
├── app.js                  # 页面逻辑（链接生成 / 复制 / 筛选 / 预览）
├── style.css               # 页面样式
├── manifest.json           # 图片清单（由生成脚本自动生成）
├── generate-manifest.js    # Node.js 生成脚本
├── generate-manifest.ps1   # PowerShell 生成脚本（无 Node 时使用）
├── assets/                 # 你的图片（可在任意子目录）
└── images/                 # 空目录示例
```

## 工作原理

纯静态托管（EdgeOne Pages / COS）无法在浏览器端枚举目录，因此提供一个**生成脚本**，把图片清单固化到 `manifest.json`；页面运行时读取该清单，再基于当前访问域名自动拼出完整链接。

> 添加/删除/重命名图片后，只需重新运行生成脚本并上传更新即可，前端代码无需改动。

## 本地预览

```bash
# 1. 生成（刷新）图片清单
node generate-manifest.js
# 或 .\generate-manifest.ps1

# 2. 启动本地静态服务器（任选其一）
python -m http.server 8080
# npx serve
```

浏览器打开 `http://localhost:8080`。

> 注意：必须通过 HTTP(S) 访问，直接用文件方式打开（`file://`）浏览器会因安全策略禁止读取 `manifest.json`。

## 部署到腾讯云 EdgeOne

### 方案 A：EdgeOne Pages（推荐）

1. 控制台进入 **边缘云服务 EdgeOne → 边缘应用 → Pages**，创建 Pages 应用；
2. 把整个目录打包成 zip **上传**（或绑定 Git 仓库自动构建）；
3. 设置首页文件为 `index.html`；
4. 绑定自定义域名，EdgeOne 会自动签发 HTTPS；
5. 部署后按页面提示的入口继续。

### 方案 B：COS 对象存储 + EdgeOne CDN

1. 在对象存储 COS 开通一个**公有读**存储桶，把整个目录上传；
2. 开启「静态网站」功能，索引文档填 `index.html`；
3. 在 EdgeOne 接入你的站点，源站类型选择「对象存储 COS 静态网站」；
4. 配置加速域名与 HTTPS，CNAME 接入后即可访问。

## 常见问题

**Q：新增图片后页面没有变化？**
A：重新运行 `node generate-manifest.js`，并把新的 `manifest.json` 与图片一起上传部署。

**Q：文件名包含中文/空格/特殊字符？**
A：图片 URL 会按路径逐段做百分号编码，浏览器可正常访问，不影响图片显示。

**Q：图片放在多级子目录可以吗？**
A：可以，脚本会递归扫描全部子目录；页面还支持按文件夹筛选与文件名搜索。
