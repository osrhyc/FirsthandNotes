import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { stringify } from "yaml";
import { grade, incomingSchema, launchDate, reviewDates, sourceGroups, total } from "../src/data/ai-opportunities.ts";

export const collection = "src/content/ai-opportunities";

const plain = (text) => text.replace(/[\\`*_{}[\]#$!|~^:&-]/g, "\\$&");
const references = (links) =>
	links.map(([name, href]) => `[${plain(name)}](${href})`).join(" · ");

function projectNote(p, detailed, rank) {
	const score = total(p.scores);
	const lines = [
		"### " + (rank ? rank + ". " : "") + plain(p.name),
		`**${score} 分 · ${grade(score)}**　${p.evidence} · 可信度${p.confidence} · ${p.difficulty}难度 · ${plain(p.duration).replaceAll(" ", "")}` +
			(p.trend === "基线" ? "" : " · " + p.trend),
	];
	lines.push(plain(p.signal + p.heat), plain(p.proof), "**试单**　" + plain(p.test));
	if (detailed) {
		lines.push("**客户与交付**　" + plain(p.customer + p.workflow),
			"**获客与试价**　" + plain(p.channel + p.pricing),
			"**技术与成本**　" + plain(p.tech + p.cost),
			"**落地边界**　" + plain(p.local + p.license + p.risk));
	}
	for (const platform of p.platforms || []) {
		lines.push(`**${plain(platform.name)}**　${plain(platform.access + platform.invite)}`,
			plain(platform.business) + " " + references([["官方入口", platform.portal], ["开发文档", platform.docs]]));
	}
	const links = p.links.filter(([, url]) => !p.platforms?.some(x => [x.docs, x.portal].includes(url)));
	if (links.length) lines.push("来源：" + references(links));
	return lines;
}

function table(headings, rows) {
	const row = cells => "| " + cells.join(" | ") + " |";
	return [row(headings), row(headings.map(() => "---")), ...rows.map(row)].join("\n");
}

const number = n => n.toLocaleString("en-US");
const repoLink = (name, href) => references([[name, href]]);
const signalCell = p => plain(p.signal) + " " + references(p.links);

function dailyList(report) {
	const { projects, trending, sources, videos, picks, baseline } = report;
	const body = [];
	if (report.shortfall) body.push("> " + plain(report.shortfall));
	body.push("## 最新值得关注的赚钱方向",
		table(["方向", "具体玩法", "市场信号"], projects.map(p => [plain(p.name), plain(p.summary), signalCell(p)])),
		"成交金额、招募预算和公开报价是不同口径，都不代表个人到手收入。");
	if (trending.length) body.push("## GitHub 热门项目",
		table(["项目", "当日新增 Star", "可探索的用途"], trending.map(([name, href, stars, use]) =>
			[repoLink(name, href), number(stars), plain(use)])),
		"数据为 [GitHub Trending](https://github.com/trending) 当日快照，按新增 Star 排列，不代表销量。");
	body.push("## 值得关注的网站和论坛");
	const topics = ["发现最新产品", "社区和创业案例", "寻找付费需求", "内容渠道", "开发者平台"];
	for (const [i, group] of sourceGroups.entries()) {
		const rows = sources.filter(s => s[0] === group);
		if (rows.length) body.push("### " + topics[i],
			table(["网站", "重点关注"], rows.map(([, name, href, note]) => [repoLink(name, href), plain(note)])));
	}
	if (videos.length) body.push("## YouTube 实操案例",
		table(["视频", "播放量"], videos.map(([name, href, views]) =>
			[repoLink(name, href), views === null ? "未核实" : "约 " + number(views)])),
		report.pubDate === launchDate ? "播放量沿用首期搜索快照，未逐一独立复核。部分视频含商业赞助。"
			: "播放量取自采集时的页面或索引，不是实时数据。视频可能含商业赞助。");
	if (picks.length) body.push("## 优先关注的方向",
		table(["优先级", "方向", "推荐理由"], picks.map(row => row.map(plain))));
	if (baseline?.length) body.push("### 创刊补录",
		"以下为本月较早的线索，不计入当日新增。", references(baseline.map(p => [p.name, p.links[0][1]])));
	return body;
}

function recapList(report) {
	const { days, period, projects, trending, pubDate } = report;
	const dates = reviewDates(period, pubDate);
	const missing = dates.filter(day => !days.includes(day));
	const body = ["## 热门方向与付费信号",
		table(["方向", "收录天数", "最近一次记录"], projects.map(p =>
			[plain(p.name), String(p.appearances), p.evidence + " · " + signalCell(p)])),
		"按收录天数列出最多十个方向。同一方向只保留最新信号，预算、标价与实际成交分开看。"];
	if (trending.length) body.push("## 热门开源项目",
		table(["项目", "收录天数", "单日新增 Star 峰值"], trending.map(([name, href, times, stars, day]) =>
			[repoLink(name, href), String(times), number(stars) + "（" + day.slice(5) + "）"])),
		"仅比较日报实际记录的快照。收录次数不是连续上榜天数，单日峰值不累加。");
	body.push("## 本期日报", days.map(d => "[" + d.slice(5) + "](/ai-opportunities/daily/" + d.replaceAll("-", "/") + "/)").join(" · "));
	if (missing.length) body.push("缺少日报：" + missing.map(d => d.slice(5)).join("、") + "。");
	return body;
}

function longReview({ report, analysis, plan, directions }) {
	const body = [];
	if (report.shortfall) body.push("> " + plain(report.shortfall));
	const depth = report.period === "weekly" ? 3 : 0;
	if (report.period === "monthly") {
		for (const section of analysis) body.push("## " + plain(section.heading), plain(section.text), "来源：" + references(section.links));
	}
	for (const [i, project] of report.projects.entries()) {
		const note = projectNote(project, i < depth, report.period === "weekly" ? i + 1 : undefined);
		if (i === 0 && depth) body.push("## 重点拆解");
		if (i === depth) body.push(report.period === "monthly" ? "## 项目跟踪" : "## 其他机会");
		if (i < depth) {
			const section = analysis[i];
			body.push(...note,
				"**" + plain(section.heading) + "**　" + plain(section.text));
			const extra = section.links.filter(([,href]) => !project.links.some(([,u]) => href === u));
			if (extra.length) body.push("延伸：" + references(extra));
		} else body.push(...note);
	}
	if (report.period === "weekly") {
		for (const section of analysis.slice(Math.min(depth,report.projects.length)))
			body.push("## " + plain(section.heading), plain(section.text), "来源：" + references(section.links));
	}
	if (directions.length) body.push("## 下月布局", directions.map((item) => "- " + plain(item)).join("\n"));
	if (plan.length) body.push(`## ${plan.length} 天行动计划`, plan.map((step, i) => `${i + 1}. ${plain(step)}`).join("\n"));
	return body;
}

// Only structured data enters the renderer; user-supplied text is escaped above.
export function generate(input) {
	const parsed = incomingSchema.parse(input);
	const { report } = parsed;
	const body = report.period === "daily" ? dailyList(report)
		: report.format === "recap" ? recapList(report) : longReview(parsed);
	const markdown = body.join("\n\n") + "\n";
	const key = report.period + "/" + report.pubDate;
	const metadata = stringify(report, {
		lineWidth: 0, defaultStringType: "QUOTE_DOUBLE", defaultKeyType: "PLAIN",
	});
	return { key, content: "---\n" + metadata + "---\n\n" + markdown };
}

export function writeReport(input, root = ".", { expected, replace = false } = {}) {
	const { key, content } = generate(input);
	if (expected && expected !== key) throw new Error("投递分支与报告日期或周期不一致");
	const file = join(root, collection, key + ".md");
	const present = existsSync(file);
	if (present && readFileSync(file, "utf8") === content) return { file, status: "unchanged" };
	if (present && !replace) throw new Error("同日已有不同内容，请复核，拒绝覆盖：" + key);
	mkdirSync(dirname(file), { recursive: true });
	if (present) {
		const temp = file + "." + process.pid + ".tmp";
		writeFileSync(temp, content, { flag: "wx" });
		renameSync(temp, file);
	} else writeFileSync(file, content, { flag: "wx" });
	return { file, status: present ? "updated" : "added" };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
	const [, , path, flag] = process.argv;
	if (!path || (flag && flag !== "--replace")) throw new Error("npm run import:opportunities -- report.json [--replace]");
	console.log(writeReport(JSON.parse(readFileSync(path, "utf8")), ".", { replace: flag === "--replace" }));
}
