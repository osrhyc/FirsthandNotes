import { z } from "zod";

export const periods = {
	daily: "日报",
	weekly: "周报",
	monthly: "月报",
} as const;
export const launchDate = "2026-12-28";
export const dimensions = [
	["变现潜力", 25], ["市场增长空间", 20], ["个人开发可行性", 15],
	["国内落地可行性", 15], ["竞争压力小", 10], ["开发及运营成本低", 10], ["长期可持续性", 5],
] as const;

export function grade(score: number) {
	if (score >= 90) return "优先投入";
	if (score >= 80) return "重点研究";
	if (score >= 70) return "值得验证";
	if (score >= 60) return "持续观察";
	return "一般不推荐";
}

export const total = (scores: readonly number[]) => scores.reduce((a, b) => a + b, 0);
export const markets = ["国内", "海外", "国内外"] as const;
export const difficulties = ["低", "中", "高"] as const;
export const moneyTypes = ["实际成交", "客户预算", "公开报价", "作者自述", "营业收入", "净利润", "平台规则", "产品演示"] as const;
export const sourceGroups = ["新应用", "用户反馈", "付费需求", "内容渠道", "开发者平台"] as const;

const line = (max = 360) => z.string().trim().min(1).max(max).regex(/^[^\p{Cc}\p{Zl}\p{Zp}<>]+$/u);
const link = z.string().url().max(1024).refine((value) => {
	try {
		const u = new URL(value);
		return value.startsWith("https://") && !u.username && !u.password &&
			!/[<>\s\\()[\]|`]/.test(value) && u.hostname.includes(".");
	} catch { return false; }
}, "仅收录公开 HTTPS 直链");
const date = z.string().date();
const reference = z.tuple([line(50), link]);
const source = z.tuple([z.enum(sourceGroups), line(64), link, line(120)]);
const platform = z.object({
	name: line(40), portal: link, docs: link, access: line(), invite: line(), business: line(),
}).strict();

export const projectSchema = z.object({
	id: z.string().max(64).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
	name: line(60), category: line(24), summary: line(140),
	market: z.enum(markets), difficulty: z.enum(difficulties), duration: line(40),
	signalDate: date, signal: line(), heat: line(160),
	trend: z.enum(["新出现", "持续增长", "降温", "跟踪", "基线"]),
	evidence: z.enum(moneyTypes), confidence: z.enum(["高", "中", "低"]), proof: line(),
	scores: z.array(z.number().int().nonnegative()).length(dimensions.length)
		.refine((items) => items.every((item, i) => item <= dimensions[i]?.[1]), "分项超过上限"),
	customer: line(), workflow: line(), channel: line(), pricing: line(), tech: line(),
	license: line(), cost: line(), local: line(), risk: line(), test: line(),
	links: z.array(reference).min(1).max(12),
	platforms: z.array(platform).max(6).optional(),
}).strict();

const header = z.object({
	pubDate: date,
	cutoff: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
	title: line(96), description: line(240),
}).strict();

const signal = projectSchema.pick({ id: true, name: true, signalDate: true, evidence: true }).extend({
	summary: line(60), signal: line(100), links: z.array(reference).min(1).max(3),
});
const repository = link.refine(value => /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(value), "需要 GitHub 仓库直链");
const video = link.refine(value => /^https:\/\/(?:www\.)?youtube\.com\/watch\?v=[\w-]+$/.test(value), "需要 YouTube 视频直链");
const count = z.number().int().nonnegative().safe();

const daily = header.extend({
	period: z.literal("daily"),
	projects: z.array(signal).min(1).max(10),
	trending: z.array(z.tuple([line(64), repository, count, line(60)])).max(10),
	videos: z.array(z.tuple([line(80), video, count.nullable()])).max(6),
	picks: z.array(z.tuple([z.enum(["P0", "P1", "P2"]), line(60), line(80)])).max(3),
	sources: z.array(source).min(1).max(80), shortfall: line(140).optional(),
	// The inaugural edition also retains earlier leads, outside the daily counts.
	baseline: z.array(signal).max(15).optional(),
}).superRefine((report, ctx) => {
	const fail = (message: string) => ctx.addIssue({ code: "custom", message });
	const { pubDate, projects, trending, videos, picks, baseline = [] } = report;
	if (baseline.length && pubDate !== launchDate) fail("历史样本只用于首期导入");
	if ((projects.length < 5 || !trending.length || !videos.length || picks.length < 3) && !report.shortfall)
		fail("样本不足时必须说明核查结果及缺口");
	const seen = new Set<string>();
	for (const p of [...projects, ...baseline]) {
		if (seen.has(p.id)) fail("同一期项目重复：" + p.id);
		seen.add(p.id);
		if (p.signalDate > pubDate) fail("信号晚于本期：" + p.id);
	}
	if (pubDate !== launchDate && projects.some(p => Date.parse(pubDate) - Date.parse(p.signalDate) > 86400000))
		fail("超出观察期，往期金额只可作背景");
	for (const urls of [
		trending.map(([, href]) => href.toLowerCase().replace(/\/$/, "")),
		videos.map(([, href]) => href.split("?v=")[1]),
		report.sources.map(([, , href]) => href),
	]) {
		if (new Set(urls).size !== urls.length) fail("同一列表不能重复收录");
	}
	if (trending.some((row, i) => i && row[2] > trending[i - 1][2])) fail("仓库按当日新增 Star 降序");
});

const reviewPeriod = z.enum(["weekly", "monthly"]);
export function reviewDates(period: "weekly" | "monthly", pubDate: string) {
	const end = Date.parse(pubDate);
	const length = period === "weekly" ? 7 : new Date(end).getUTCDate();
	return Array.from({ length }, (_, i) => new Date(end - (length - i - 1) * 86400000).toISOString().slice(0, 10));
}

const recap = header.extend({
	period: reviewPeriod, format: z.literal("recap"), days: z.array(date).min(1).max(31),
	projects: z.array(signal.extend({ appearances: count.positive() })).min(1).max(10),
	trending: z.array(z.tuple([line(64), repository, count.positive(), count, date])).max(10),
}).superRefine(({ period, pubDate, days, projects, trending }, ctx) => {
	if (!date.safeParse(pubDate).success) return;
	const allowed = reviewDates(period, pubDate);
	if (days.some((d, i) => !allowed.includes(d) || (i > 0 && d <= days[i - 1])) ||
		projects.some(p => p.appearances > days.length || p.signalDate > pubDate) ||
		trending.some(([, , times, , day]) => times > days.length || !days.includes(day)))
		ctx.addIssue({ code: "custom", message: "汇总日期或出现次数与日报不符" });
});

// Retain support for the original, separately authored weekly and monthly editions.
const reportFields = header.extend({
	period: reviewPeriod, action: line(260),
	projects: z.array(projectSchema).min(1).max(10),
	sources: z.array(source).max(80).optional(), shortfall: line().optional(),
}).strict();

// The launch exception is for historical imports, never for deciding what is due.
export function isReportDay(period: Period, day: Date) {
	if (period === "weekly") return day.getUTCDay() === 0;
	if (period === "monthly") return new Date(day.getTime() + 86400000).getUTCDate() === 1;
	return true;
}

const review = reportFields.superRefine((report, ctx) => {
	const { period, pubDate, projects } = report;
	const when = new Date(pubDate + "T00:00:00Z");
	const fail = (message: string) => ctx.addIssue({ code: "custom", message });
	if (projects.length < (period === "weekly" ? 10 : 3) && !report.shortfall)
		fail("样本不足时必须说明核查结果及缺口");
	const seen = new Set<string>();
	for (const project of projects) {
		if (seen.has(project.id)) fail("同一期项目重复：" + project.id);
		seen.add(project.id);
		if (project.signalDate > pubDate) fail("信号晚于本期：" + project.id);
	}
	for (const [index, project] of projects.entries()) {
		if (index && total(project.scores) > total(projects[index - 1].scores))
			fail("项目须按总分降序，深拆与前几项一一对应");
		const days = (when.getTime() - Date.parse(project.signalDate)) / 86400000;
		if ((period === "weekly" && days > 7) ||
			(period === "monthly" && project.signalDate.slice(0, 7) !== pubDate.slice(0, 7)))
			fail("超出观察期：" + project.id);
	}
});

export const reportSchema = z.union([daily, recap, review]).superRefine((report, ctx) => {
	const { period, pubDate } = report;
	if (pubDate !== launchDate && !isReportDay(period, new Date(pubDate)))
		ctx.addIssue({ code: "custom", message: period === "weekly" ? "周报日期必须是周日" : "月报日期必须是月末" });
});

export type Report = z.infer<typeof reportSchema>;
export type Project = z.infer<typeof projectSchema>;
export type Period = Report["period"];
export type Source = z.infer<typeof source>;

export function periodStart(report: Report) {
	const { period, pubDate, cutoff } = report;
	if ("format" in report) return reviewDates(report.period, pubDate)[0] + " " + cutoff;
	if (period === "monthly") return pubDate.slice(0, 8) + "01 00:00";
	const days = period === "weekly" ? 7 : 1;
	return new Date(Date.parse(pubDate) - days * 86400000).toISOString().slice(0, 10) + " " + cutoff;
}

export const incomingSchema = z.object({
	report: reportSchema,
	analysis: z.array(z.object({
		heading: line(80), text: line(800), links: z.array(reference).min(1).max(6),
	}).strict()).max(12).default([]),
	plan: z.array(line(180)).max(30).default([]),
	directions: z.array(line(180)).max(5).default([]),
}).strict().superRefine(({ report, analysis, plan, directions }, ctx) => {
	const n = report.projects.length;
	const fail = (message: string) => ctx.addIssue({ code: "custom", message });
	if (!("action" in report)) {
		if (analysis.length || plan.length || directions.length) fail("热门列表和汇总不附深度拆解或计划");
		return;
	}
	if (report.period === "weekly" && (analysis.length < Math.min(3, n) + 1 || plan.length !== 7))
		fail("周报需前三项拆解、赛道分析和七天计划");
	if (report.period === "monthly" && (analysis.length < 4 || plan.length !== 30 || directions.length < 3))
		fail("月报需趋势、成交、追踪、失败风险、三至五个方向和三十天计划");
	if (report.period !== "monthly" && directions.length)
		fail("计划或方向不属于当前周期");
});
