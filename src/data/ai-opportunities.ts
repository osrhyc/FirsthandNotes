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
			!/[<>\s\\()[\]]/.test(value) && u.hostname.includes(".");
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

const reportFields = z.object({
	period: z.enum(["daily", "weekly", "monthly"]), pubDate: date,
	cutoff: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
	title: line(96), description: line(240), action: line(260),
	projects: z.array(projectSchema).min(1).max(10),
	// The launch survey spans a month. Do not count it as a day's discoveries.
	baseline: z.array(projectSchema).max(15).optional(),
	sources: z.array(source).max(80).optional(), shortfall: line().optional(),
}).strict();

// The launch exception is for historical imports, never for deciding what is due.
export function isReportDay(period: Period, day: Date) {
	if (period === "weekly") return day.getUTCDay() === 0;
	if (period === "monthly") return new Date(day.getTime() + 86400000).getUTCDate() === 1;
	return true;
}

export const reportSchema = reportFields.superRefine((report, ctx) => {
	const { period, pubDate, projects, baseline = [] } = report;
	const when = new Date(pubDate + "T00:00:00Z");
	const fail = (message: string) => ctx.addIssue({ code: "custom", message });
	// Only the three inaugural issues share a single, explicitly dated cutoff.
	if (pubDate !== launchDate && !isReportDay(period, when))
		fail(period === "weekly" ? "周报日期必须是周日" : "月报日期必须是月末");
	if (baseline.length && (period !== "daily" || pubDate !== launchDate))
		fail("历史样本只用于首期导入");
	if (period === "daily" && pubDate !== launchDate && projects.length !== 1)
		fail("日报只推荐一个 AI 商业机会");
	if (period !== "daily" && projects.length < (period === "weekly" ? 10 : 3) && !report.shortfall)
		fail("样本不足时必须说明核查结果及缺口");
	const seen = new Set<string>();
	for (const project of [...projects, ...baseline]) {
		if (seen.has(project.id)) fail("同一期项目重复：" + project.id);
		seen.add(project.id);
		if (project.signalDate > pubDate) fail("信号晚于本期：" + project.id);
	}
	for (const [index, project] of projects.entries()) {
		if (index && total(project.scores) > total(projects[index - 1].scores))
			fail("项目须按总分降序，深拆与前几项一一对应");
		const days = (when.getTime() - Date.parse(project.signalDate)) / 86400000;
		if ((period === "daily" && days > 1) || (period === "weekly" && days > 7) ||
			(period === "monthly" && project.signalDate.slice(0, 7) !== pubDate.slice(0, 7)))
			fail("超出观察期：" + project.id);
	}
});

export type Report = z.infer<typeof reportSchema>;
export type Project = z.infer<typeof projectSchema>;
export type Period = Report["period"];
export type Source = z.infer<typeof source>;

export function periodStart({ period, pubDate, cutoff }: Report) {
	if (period === "monthly") return pubDate.slice(0, 8) + "01 00:00";
	const days = period === "weekly" ? 7 : 1;
	return new Date(Date.parse(pubDate) - days * 86400000).toISOString().slice(0, 10) + " " + cutoff;
}

export const incomingSchema = z.object({
	report: reportSchema,
	analysis: z.array(z.object({
		heading: line(80), text: line(800), links: z.array(reference).min(1).max(6),
	}).strict()).max(12),
	plan: z.array(line(180)).max(30).default([]),
	directions: z.array(line(180)).max(5).default([]),
}).strict().superRefine(({ report, analysis, plan, directions }, ctx) => {
	const n = report.projects.length;
	const fail = (message: string) => ctx.addIssue({ code: "custom", message });
	if (report.period === "daily" && (analysis.length < 1 || analysis.length > Math.min(2, n)))
		fail(report.pubDate === launchDate ? "创刊日报深入拆解一至两项" : "日报需要一篇对应的深度拆解");
	if (report.period === "weekly" && (analysis.length < Math.min(3, n) + 1 || plan.length !== 7))
		fail("周报需前三项拆解、赛道分析和七天计划");
	if (report.period === "monthly" && (analysis.length < 4 || plan.length !== 30 || directions.length < 3))
		fail("月报需趋势、成交、追踪、失败风险、三至五个方向和三十天计划");
	if (report.period !== "monthly" && directions.length || report.period === "daily" && plan.length)
		fail("计划或方向不属于当前周期");
});
