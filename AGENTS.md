## Development

This project uses Astro + Fuwari for a static article and reading-note site.

```
npm run dev -- --port 4321
```

Build static output with:

```
npm run build
```

The GitHub Pages workflow publishes `dist/`.

## Documentation

Markdown source data is split across five Astro Content Collections:

- `src/content/posts/`: regular articles and glossary posts.
- `src/content/books/`: one metadata file per book.
- `src/content/book-notes/`: chapter notes linked to books with `reference("books")`.
- `src/content/briefings/`: daily briefings.
- `src/content/ai-opportunities/`: AI business opportunity journals, keyed by period and Shanghai date.

Use `astro.config.mjs`, `src/config.ts`, `src/content.config.ts`, `src/styles/`, `src/components/`, and `src/layouts/` for site/theme changes.

The current product and architecture baseline is documented in `docs/product-design.md`. When an older proposal conflicts with that file or the current code, follow the current baseline and implementation.

## Brand

- Chinese name: `一手笔记`
- English name: `Firsthand Notes`
- Slogan: `记录值得长期保存的知识`
- Primary logo: `public/assets/brand/logo.png`
- Brand reference: `public/assets/brand/brand-guide.png`
- Core palette: deep navy `#111d2d`, gold `#d99a20`, and warm white `#f5f4f1`

Keep the logo proportions and colors intact. Do not replace the mark with a generic book or home icon, and keep new UI consistent with the restrained navy-and-gold reading theme.

## Research-First Writing Agent

For article-writing tasks, follow the shared workflow in `.ai/writing-agent.md`.

This applies when the user asks for book-related research, content breakdowns, skill-learning documents, people or industry stories, rumors, major events, or other source-dependent writing. True reading from a provided PDF/EPUB uses `.ai/read-book.md` instead.

Core requirements:

- Research before drafting when web/current/source-backed information matters.
- Filter sources by quality and clearly separate facts, opinions, rumors, and inference.
- Cite source-backed claims with Markdown links.
- Save publishable posts under `src/content/posts/` with frontmatter when asked to create an article in this repo.
- After every writing change, build the project, run the local dev server with `npm run dev -- --port 4321`, and give the user the preview URL.
- Do not publish, push, deploy, or send article changes to GitHub until the user has reviewed locally and explicitly approves publishing.

## Daily Briefing Agent

For the scheduled 每日简报, follow `.ai/daily-briefing.md`.

- Follow `.ai/local-reports.md` in the existing local Codex thread at 10:00 Asia/Shanghai. Do not introduce n8n.
- Research dynamically across AI, development, entrepreneurship, marketing, business, finance, stocks, and funds.
- Keep facts, market interpretation, rumors, and editorial inference distinct, with source links.
- The daily briefing automation has publication permission only for its own briefing output. Other content still requires local review and explicit approval.

## AI Business Opportunities

- Follow `.ai/ai-opportunities.md` for AI 商业机会. Keep this a reading experience: latest article, 日报 / 周报 / 月报 and dated links. No dashboard or separate filters.
- Use the same local Codex thread at 09:00 Asia/Shanghai (daily, Sundays, last calendar day). Run `node scripts/due-reports.mjs` on a clean synchronized checkout. Do not create a second scheduler.
- Import one short, linked daily list of 5–10 opportunities with `npm run import:opportunities -- /path/to/report.json`. No deep dive. After that day's issue is published, summarize the actual daily lists with `npm run summarize:opportunities -- weekly YYYY-MM-DD` on Sundays and `npm run summarize:opportunities -- monthly YYYY-MM-DD` on month ends. When both are due, do both in sequence. Only the due Markdown issue may be committed and pushed to `main` per run of the publication steps. No other content or code is authorized.
- Use Node 22.14+ and run `npm run check:opportunities`, `npm run check` and `npm run build`. Do not bypass failures or silently replace an issue.

## Frontend Interview Learning Station

The frontend interview module is a pure static browser application. It has no AI generation, backend, repository cron job, or Codex automation.

- `src/data/interview-plan.ts` and `src/data/interview-task-pool.ts` contain the complete 28-day curriculum and static task pool.
- The browser calculates the learning day locally with a 04:00 cutoff. Day 1 begins on 2026-08-11; 00:00–03:59 belongs to the previous learning day.
- `src/utils/interview-scheduler.ts` selects deterministic 10–30 minute Sessions from due reviews, weak points, today's focus, scans, code, project work, algorithms, and system design.
- Learning progress, mastery, review dates, active Sessions, and recent history stay in `localStorage`; do not add server persistence without an explicit product decision.
- Future S/A core topics must not be unlocked early. Only B-level items from the next two plan days may appear as preview scans. Visible carryover is capped at 45 minutes.

## 软考学习模块

- `/ruankao/` 是纯静态系统架构设计师学习模块，面向 2027 年优先上半年、每天约 2 小时、有开发经验的学习者；考试安排以当年官方公告为准。
- 学习分两轮，`/ruankao/` 默认进入章节学习。第一轮按教材真实章节和小节通读全部知识点，理解概念、联系与适用条件，配少量原创练习和解析；不会的内容标记疑问与错因，不直接跳到所谓重点。完成通读后，第二轮再集中训练薄弱项与有可靠来源支持的考试重点。
- 第一轮每天约 2 小时，建议 15 分钟回忆、70 分钟章节学习、25 分钟练习、10 分钟整理错因。长单元可以分天学，不为赶进度省略小节。考点占比必须有可追溯的大纲或真题统计依据，不能虚构固定百分比，也不能把历年分布当作 2027 年保证。
- `src/data/ruankao-plan.ts` 的 28 周学习顺序保留为参考计划，不取代第一轮章节通读；原有学习记录保留。`ruankao-foundations.ts` 提供基础讲解与练习；`ruankao-chapters.ts` 维护出版社章节目录；`ruankao-resources.ts` 维护官方资料和核验日期。
- 用户已提供教程第2版原PDF，并明确弃用OCR：教材课程必须逐页视觉阅读原PDF（渲染后看图），不能使用旧OCR、重新OCR或用记忆补充冒充原书。原书与渲染页图仅在被忽略的 `book-workspace/ruankao-textbook-2/`，不入库、不发布。
- `ruankao-textbook/units/*.json`保存逐小节改写、页码、原创练习及答案；独立课程路由为`/ruankao/textbook/[id]/`。按私有reading-plan分单元逐一精读，相邻单元共享页按标题切开，记录readPages；未完成单元要显示待整理，不能夸大阅读覆盖。
- 同步教材数据用`node scripts/sync-ruankao-textbook.mjs`，生成公开索引及覆盖统计；题目引用必须对应本单元block。教材疑点单列，经核查的纠错另附官方技术来源，不照搬明显错误。
- 进度、笔记、自评和复习日使用独立 localStorage，支持导出/导入；不新增后端、数据库或自动化。
- 修改学习数据或状态逻辑后运行 `npm run check:ruankao`、`npm run check`、`npm run build`，本地预览后再由用户确认发布。

## Glossary Workflow (名词手册)

When the user asks what a term means (e.g. "换手率是什么"), after answering in chat, also save the explanation to `src/content/posts/glossary-<pinyin-slug>.md` with this frontmatter:

```yaml
---
title: '换手率'
description: '术语的一句话定义'
pubDate: 'YYYY-MM-DD'
category: '名词手册'
tags: ['quant']
term: '换手率'
aliases: ['turnover rate']
module: 'quant'
glossaryCategory: '入门通识'
---
```

The body is a concise Markdown explanation (definition first, then examples / tables / practical notes). Terms are part of the `posts` Collection and receive normal static pages and Pagefind indexing.

Keep explanations self-contained and beginner-friendly. Do not duplicate an existing term file — update it instead.

## Reading Agent (真读精读)

For "真读原书" book notes, follow the shared workflow in `.ai/read-book.md`.
Claude Code can also use `.claude/commands/read-book.md` as the `/read-book` command, and Cursor can use `.cursor/rules/read-book.mdc`.

Key rules:

- Book files (PDF/EPUB) are provided by the user. NEVER download books from the internet or GitHub collections — those are pirated copies.
- 先 `python3 scripts/extract-book.py <file> --slug S --plan` 看 TOC 树与单元建议，核对印刷目录后再去掉 --plan 落盘；`--spec plan.json` 可手工精确控制。原文进 `book-workspace/<slug>/`（已 gitignore，绝不入库/发布）。
- **精读 is the only mode** — every book is read completely, chapter by chapter. There is no fast-reading/targeted/skim mode.
- **阅读单元 = 一篇笔记**：默认一章一个单元；章 >1.5万字且有节 → 按节分组成若干单元（不跨章）；无节可用 → 派两个 agent 出（上）（下）。部/篇 只是分组，永不做单元。目标 5k~15k 字/单元。
- **绝不合并章**：`第1~2章` 这种标题即缺陷。短章写短笔记；细化永远允许，合并永远不行。
- 一个阅读单元一个子 agent；书长就分批跑，绝不合并单元。
- Notes must be derived from the extracted chapter text only — no reviews, no summaries from memory. If text is missing/garbled (scanned PDF), report instead of improvising.
- Note format: per real chapter, `> TL;DR：` (3~5 句) + `## 详读` (短章 800~1200 字 / 常规 1200~2000 字 / 厚章 2000~3000 字，论证脉络+案例+要点) + 案例档案 + 延伸案例（编者补）+ 怎么用 + 要点清单.
- Copyright guardrails: paraphrase-first; direct quotes ≤2 per chapter, ≤25 chars each, with page numbers.
- Output chapters to `src/content/book-notes/<slug>--NN.md` using the existing schema (book/bookTitle/author/note/bookCategory/bookModule/seq/chapter/title/updated). `book` must reference an existing `src/content/books/<slug>.md` entry. `chapter` is a running sequence number: 1 = 导读, then one per real chapter, last = 总结.
- Publishing still requires explicit user approval.
