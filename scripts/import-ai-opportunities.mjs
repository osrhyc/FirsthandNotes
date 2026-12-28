import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { stringify } from "yaml";
import { grade, incomingSchema, total } from "../src/data/ai-opportunities.ts";

export const collection = "src/content/ai-opportunities";

const plain = (text) => text.replace(/[\\`*_{}[\]#$!|~^:&-]/g, "\\$&");
const references = (links) =>
	links.map(([name, href]) => `[${plain(name)}](${href})`).join(" · ");

function projectNote(p, detailed, baseline, rank) {
	const score = total(p.scores);
	const lines = [
		"### " + (rank ? rank + ". " : "") + plain(p.name),
		`**${score} 分 · ${grade(score)}**　${p.evidence} · 可信度${p.confidence} · ${p.difficulty}难度 · ${plain(p.duration).replaceAll(" ", "")}` +
			(p.trend === "基线" ? "" : " · " + p.trend),
	];
	if (baseline) {
		lines.push(plain(p.summary + (p.platforms ? p.heat : "") + p.proof), plain(p.test));
	} else {
		lines.push(plain(p.signal + p.heat), plain(p.proof), "**试单**　" + plain(p.test));
	}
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

// The inbox contains data, never a template, Markdown, or executable code.
export function generate(input) {
	const { report, analysis, plan, directions } = incomingSchema.parse(input);
	const body = [];
	if (report.shortfall) body.push("> " + plain(report.shortfall));
	const depth = { daily: analysis.length, weekly: 3, monthly: 0 }[report.period];
	if (report.period === "monthly") {
		for (const section of analysis) body.push("## " + plain(section.heading), plain(section.text), "来源：" + references(section.links));
	}
	for (const [i, project] of report.projects.entries()) {
		const note = projectNote(project, i < depth, false, report.period === "weekly" ? i + 1 : undefined);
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
	const length = [report.title, report.description, report.action, ...body].join("")
		.replace(/\]\(.*?\)/g, "]").replace(/[\s*#]/g, "").length;
	if (report.period === "daily" && length > 3300) {
		throw new Error("日报超过 3300 字阅读预算，请精简");
	}
	if (report.baseline?.length) {
		body.push("## 首期特辑：本月还有哪些机会", "以下是 12 月 1 日至 28 日的观察，单独列出，不计入当日新增。");
		for (const project of report.baseline) body.push(...projectNote(project, false, true));
	}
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
