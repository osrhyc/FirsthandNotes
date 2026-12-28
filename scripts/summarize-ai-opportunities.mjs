import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "yaml";
import { isReportDay, periods, reportSchema, reviewDates } from "../src/data/ai-opportunities.ts";
import { dueReports } from "./due-reports.mjs";
import { collection, writeReport } from "./import-ai-opportunities.mjs";

export function summarize(period, pubDate, root = ".") {
	const end = new Date(pubDate);
	if (!["weekly", "monthly"].includes(period) || !Number.isFinite(end.getTime()) ||
		end.toISOString().slice(0, 10) !== pubDate || !isReportDay(period, end))
		throw new Error("周报须为周日，月报须为当月最后一天");
	const range = reviewDates(period, pubDate);
	const days = [], projects = new Map(), repos = new Map();
	for (const date of range) {
		const file = join(root, collection, "daily", date + ".md");
		if (!existsSync(file)) continue;
		const [, frontmatter] = readFileSync(file, "utf8").split(/^---\r?$/m);
		const issue = reportSchema.parse(parse(frontmatter));
		if (issue.period !== "daily" || issue.pubDate !== date)
			throw new Error("日报路径与日期不符：" + file);
		days.push(date);
		// The latest observation replaces the previous one. Neither prices nor rolling Star counts are additive.
		for (const p of issue.projects) {
			const previous = projects.get(p.id);
			projects.set(p.id, { ...p, appearances: (previous?.appearances ?? 0) + 1 });
		}
		for (const [name, href, stars] of issue.trending) {
			const key = href.toLowerCase().replace(/\/$/, "");
			const prior = repos.get(key);
			const peak = prior && prior[3] > stars ? [prior[3], prior[4]] : [stars, date];
			repos.set(key, [name, href, (prior?.[2] ?? 0) + 1, ...peak]);
		}
	}
	if (!days.length) throw new Error("没有可汇总的日报，不生成空刊");
	const top = [...projects.values()].sort((a, b) =>
		b.appearances - a.appearances || b.signalDate.localeCompare(a.signalDate)).slice(0, 10);
	const trending = [...repos.values()].sort((a, b) => b[2] - a[2] || b[3] - a[3]).slice(0, 10);
	const observations = [...projects.values()];
	const recurring = observations.filter(p => p.appearances > 1).length;
	const counts = ["实际成交", "客户预算", "公开报价"].map(type =>
		type + " " + observations.filter(p => p.evidence === type).length + " 个");
	const description = "共 " + range.length + " 天，收录 " + days.length + " 期日报、" + projects.size +
		" 个方向。按各方向最新记录，" + counts.join("、") + "。" +
		(recurring ? recurring + " 个方向多次出现，其中「" + top[0].name + "」出现 " + top[0].appearances + " 天。"
			: "暂未观察到重复收录的方向。");
	return { report: {
		format: "recap", period, pubDate, cutoff: "09:00", days,
		title: "AI 热门应用与赚钱机会" + periods[period] + "｜" + pubDate,
		description, projects: top, trending,
	} };
}

export function writeSummary(period, pubDate, root = ".", now = new Date()) {
	const { date, time } = dueReports(now, root);
	pubDate ??= date;
	if (pubDate > date || (pubDate === date && time < "09:00"))
		throw new Error("尚未到北京时间出刊时刻");
	const input = summarize(period, pubDate, root);
	if (input.report.days.at(-1) !== pubDate)
		throw new Error("本期最后一天的日报尚未就绪，请先发布日报");
	return writeReport(input, root);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
	console.log(writeSummary(process.argv[2], process.argv[3]));
