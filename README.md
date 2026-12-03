[English](./README.en.md)

# 潮流周刊资源索引

整理潮流周刊第 226 至 275 期中出现的工具、网站、文章和其他链接。

当前快照包含 50 篇文章、309 次分享记录和 263 个去重资源。相同网址被多次提及时会合并成一条资源记录，但每次出现的期数、栏目、简介和原文链接都会保留。

**[在线体验](https://tools.xiaosang.cc/weekly-tools-atlas/)** · [GitHub](https://github.com/holynova/weekly-tools-atlas)

![资源列表和筛选器](./assets/screenshot.png)

## 本地运行

项目只使用 Node.js 内置模块，不需要安装第三方依赖。

```bash
npm run dev
```

然后打开 <http://127.0.0.1:4173>。

## 更新数据

```bash
npm run refresh
```

抓取脚本使用潮流周刊公开的静态 API：

- API 目录：<https://weekly.tw93.fun/api/index.json>
- 单期数据：<https://weekly.tw93.fun/api/posts/{issue}.json>
- 当前范围：第 275 期向前 50 篇，即第 226 至 275 期

抓取成功后才会用临时文件替换 `data/catalog.json`。如果源站请求失败，已有数据不会被覆盖。

## 校验

```bash
npm test
```

校验内容包括期数范围、资源去重、字段完整性、链接格式、原文章链接、分享次数和分类统计。

## 分类说明

`section` 是文章里的原始栏目名称，例如“潮流工具”和“随便看看”。`type` 和 `group` 是根据网址、标题和栏目生成的辅助索引，方便检索，不代表作者的官方分类。

抓取时会忽略周刊自己的页面和 CDN 媒体地址，只保留文章中指向外部资源的分享链接。不会继续抓取第三方网站正文。

## 文件结构

- `index.html`：静态页面结构
- `app.js`：搜索、筛选、排序和卡片渲染
- `styles.css`：响应式浅色/深色主题
- `data/catalog.json`：生成后的本地数据快照
- `scripts/fetch-data.mjs`：从官方 API 抓取并整理数据
- `scripts/validate-data.mjs`：数据质量校验
- `scripts/serve.mjs`：无依赖本地静态服务器
## 发布

合集从主分支的已验证提交读取 `index.html`、`app.js`、`styles.css` 和 `data/catalog.json`。

![扫码打开资源目录](./assets/qr.png)
