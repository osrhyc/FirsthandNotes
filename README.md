# 一手笔记 · Firsthand Notes

> 记录值得长期保存的知识

基于 Astro + Fuwari 的静态知识库，托管在 GitHub Pages：<https://blog.liuchengyong.cn/>

## 本地开发

需要 Node.js `>=18.20.8`。

```bash
npm install
npm run dev -- --port 4321
npm run build    # 构建到 ./dist/
npm run preview  # 本地预览构建结果
```

## 写文章

在 `src/content/posts/` 下新建 Markdown 文件：

```yaml
---
title: '文章标题'
description: '一句话摘要'
pubDate: '2026-07-10'
tags: ['标签'] # 可选
---
```

Astro 直接读取五个 Content Collection，构建过程不复制 Markdown，也不生成中间内容缓存。

推送到 `main` 分支后，GitHub Actions（`.github/workflows/deploy.yml`）会自动运行 `npm run build` 并发布 `dist/` 到 GitHub Pages。

## 内容工作流

- 产品与架构基线：`docs/product-design.md`
- 研究型写作：`.ai/writing-agent.md`
- 原书逐章精读：`.ai/read-book.md`
- 每日简报：`.ai/daily-briefing.md`
- [AI 商业机会](https://blog.liuchengyong.cn/ai-opportunities/)：[写作、投递和失败处理](.ai/ai-opportunities.md)

每日简报由 ChatGPT 定时任务在每天 10:00（Asia/Shanghai）触发，不使用 n8n。Codex、Claude Code 和 Cursor 的工具入口都应引用 `.ai/` 中的共享规则，避免维护多份不同规范。

AI 商业机会打开即读最新日报，周报和月报在同一栏切换。沿用三个已有 ChatGPT 任务，北京时间每天、每周日、每月最后一天 09:00 各自生成报告。原 Pages 工作流接收分周期的 JSON，校验后只提交对应一期 Markdown。没有第二套定时器。任务需能访问已授权的本机仓库（`npm run submit:opportunities -- daily /path/to/report.json`）或有组织仓库写权限的 GitHub 连接器。手动导入和测试用 Node 22.14+：

```bash
npm run import:opportunities -- /path/to/report.json
npm run check:opportunities
npm run check
npm run build
```

前端面试是纯静态学习应用：28 天课程与任务池随站点构建，参考答案按“结论、展开、例子、面试表达”组织；浏览器按本地时间 04:00 切换学习日，并通过 `localStorage` 保存 Session、掌握度与复习计划。它不使用后端、AI 或定时任务。

## 品牌资源

- Logo：`public/assets/brand/logo.png`
- 品牌展示：`public/assets/brand/brand-guide.png`
- Slogan：记录值得长期保存的知识
- 主色：藏青 `#111d2d`、金色 `#d99a20`、暖白 `#f5f4f1`

## 项目结构

```
src/
├── content/posts/       # 普通文章与名词手册
├── content/books/       # 书籍元数据
├── content/book-notes/  # 逐章精读笔记
├── content/briefings/   # 每日简报
├── content/ai-opportunities/  # AI 商业机会，按 daily / weekly / monthly 分目录
├── data/                # 前端面试等静态结构化数据
├── content.config.ts    # 五个 Astro Content Collection
├── config.ts            # Fuwari 站点配置
└── styles/              # Fuwari 样式
```

界面基于 [Fuwari](https://github.com/saicaca/fuwari) 迁移，遵循其 MIT 许可证。
