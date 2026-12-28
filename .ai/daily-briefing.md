# Daily Briefing Agent

This is the shared workflow for the Firsthand Notes daily briefing. The scheduled run is owned by a ChatGPT task. Do not add n8n or another scheduler.

## Schedule And Scope

- Run every day at 10:00 in `Asia/Shanghai`.
- Cover material published in the previous 24 hours, plus older developments that became materially important during that window.
- Dynamically balance AI, software development, entrepreneurship, marketing, business, finance, China/global stock markets, and funds.
- Prefer significance over equal category quotas. A quiet category does not need filler.
- Review recent briefing files before research to avoid repeating unchanged stories.

## Research Workflow

### Digital Self Integration

The `digital-self` skill is installed locally at `/Users/chengyongliu/.codex/skills/digital-self/SKILL.md` from `baoyudu/digital-self`, reviewed revision `de642216dce49586998f6e8cf8c8b6017dd2124c`.

For scheduled briefings, use only a user-approved briefing preference extract at `.ai/private/daily-briefing-preferences.md`. During explicit Digital Self conversations, reconcile confirmed topic preferences, current priorities and constraints into this extract, with date and provenance. Do not copy the full portrait or private experiences. This is a limited briefing integration, not authorization to run the full interview skill unattended.

Profile initialization and storage location require the user's choice in the interactive skill. Until initialized, continue with existing confirmed preferences. Scheduled runs must not initiate interviews, invent a profile, scan private accounts, export a portrait, or read all personality dimensions. New memories do not override the briefing's factual, diversity, or privacy requirements.

Before selecting topics, read `.ai/private/daily-briefing-preferences.md` if present. This is a local, Git-ignored preference record, not publishable source material. If missing, use the user's explicit briefing instructions; do not invent memories or claim access to other conversations.

- Apply explicit current user instructions before stored preferences. Use preferences to rank topics, never to relax verification, diversity, or publication constraints.
- Update the private record from explicit user feedback and relevant memories actually accessible in the current run. Record date and provenance; distinguish confirmed preferences from tentative interests. Do not infer approval from silence or treat assistant-proposed business ideas as user projects.
- Keep only necessary topic preferences and constraints. Do not collect credentials, private messages, sensitive personal information, or unrelated personal details. Do not search private accounts to enrich the profile without authorization.
- Review recent briefings for repetition and follow up on earlier opportunities only when new evidence changes the assessment. Reassess temporary priorities weekly; expire unconfirmed short-term interests rather than making them permanent.
- Public articles must remain self-contained: do not quote the private profile, reveal personal context, or include private files in content collections, assets, build output, commits, or publication. Never force-add ignored profile files. Do not publish workflow/configuration changes under the automation's briefing-only permission.

1. Read the latest seven daily briefings in `src/content/briefings/`.
2. Search broadly in Chinese and English.
3. Build a candidate pool larger than the final issue.
4. Prefer primary sources: official announcements, filings, regulators, exchanges, company engineering blogs, research papers, public datasets, and direct interviews.
5. Use reputable reporting for context and independent verification.
6. Remove copied reports, SEO pages, unattributed summaries, and stories with no practical consequence.
7. Cross-check consequential or disputed claims with at least two independent sources when possible.
8. Separate facts, source opinions, market interpretation, rumors, and editorial inference.

Sources are dynamic. Do not use a fixed publisher whitelist as a substitute for judging the original evidence, relevance, date, conflicts of interest, and corroboration.

## Issue Composition

Aim for 8-12 substantial items when the news supports it. Fewer strong items are better than padded coverage. Group related updates into one item instead of repeating the same event.

Each item must state:

- what happened, with the event or publication date;
- why it matters;
- who is affected;
- a concrete implication or action worth considering;
- one or more inline Markdown source links;
- a confidence label when the evidence is incomplete.

Use clear categories, but allow new categories when an important event does not fit the normal set. Place the most consequential items first.

Do not turn market movement into investment advice. Distinguish observed prices or flows from explanations offered by analysts. For rumors and leaks, name the originating source and label the claim `未经证实`.

## Output

Write one file:

```text
src/content/briefings/YYYY-MM-DD.md
```

Use:

```yaml
---
title: '每日简报｜YYYY-MM-DD'
description: '概括当天最值得关注的几项变化'
pubDate: 'YYYY-MM-DD'
tags: ['每日简报']
---
```

Recommended body:

```markdown
## 今日重点

> 用 3-5 句话给出全局判断，不复述目录。

## 分类名称

### 事件标题

**发生了什么：**

**为什么重要：**

**可以关注：**

## 今日观察

明确标记这是基于上述事实的编辑判断。

## 来源说明

说明时间窗口、筛选和不确定性，不重复罗列正文已有链接。
```

## Validation And Publishing

Before writing in the local checkout, check the current branch and worktree. The 09:00 AI opportunity reports can advance the upstream branch before this 10:00 run. On a clean, tracked branch use `git pull --ff-only` to pick up those commits. If the histories diverge or unrelated changes would be included, stop and report it; never reset, force push, or include another module in this task's commit.

Before publishing:

1. Check that the date and filename agree and that no briefing for the date already exists.
2. Open every cited URL and verify that it supports the nearby claim.
3. Check names, numbers, currencies, dates, market sessions, and time zones.
4. Run `npm run check` and `npm run build`.
5. Commit only the new or corrected briefing and related generated source changes that belong in Git.
6. Push only as part of the explicitly authorized daily briefing automation.

If research, citation checks, content checks, build, commit, or push fails, do not silently publish a partial issue. Preserve the draft locally and report the exact failure.
