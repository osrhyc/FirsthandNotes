import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "yaml";
import { dimensions, grade, launchDate, reportSchema, total } from "../src/data/ai-opportunities.ts";
import { collection, generate, writeReport } from "./import-ai-opportunities.mjs";
import { publish, readDelivery } from "./publish-ai-opportunities.mjs";
import { submit } from "./submit-ai-opportunities.mjs";
import { dueReports } from "./due-reports.mjs";

const date = "2027-01-31"; // Sunday and month end in Shanghai.
const links = [["演示", "https://example.org/demo"]];
const scores = dimensions.map(([, max]) => max);
function sample(period = "daily") {
	const list = Array.from({ length: { daily: 1, weekly: 10, monthly: 3 }[period] }, (_, i) => ({
		id: "item-" + i, name: "测试项目" + i, category: "文档", summary: "校验。",
		market: "国内", difficulty: "低", duration: "2 天", signalDate: date,
		signal: "演示。", heat: "未披露。", trend: "新出现", evidence: "产品演示",
		confidence: "低", proof: "无成交。", scores: [...scores], customer: "商家。",
		workflow: "检查。", channel: "社区。", pricing: "试价。", tech: "JS。",
		license: "自研。", cost: "待验证。", local: "待验证。", risk: "误判。", test: "访谈。", links,
	}));
	return {
		report: { period, pubDate: date, cutoff: "09:00", title: "试读", description: "测试。", action: "试单。", projects: list },
		analysis: Array.from({ length: period === "daily" ? 1 : 4 },
			(_, i) => ({ heading: "拆解" + i, text: "待验证。", links })),
		plan: Array({ daily: 0, weekly: 7, monthly: 30 }[period]).fill("行动"),
		directions: period === "monthly" ? ["一", "二", "三"] : [],
	};
}

function temp(t) {
	const dir = mkdtempSync(join(tmpdir(), "opportunities-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	return dir;
}

test("北京时间到点才出刊：跨年、周日、大小月、闰年与创刊例外", (t) => {
	const root = temp(t);
	const pending = iso => dueReports(new Date(iso), root).due.map(x => x.period);
	assert.deepEqual(pending("2026-12-28T01:00:00Z"), ["daily"]);
	assert.deepEqual(pending("2026-12-29T00:59:59Z"), []);
	assert.deepEqual(pending("2026-12-29T01:00:00Z"), ["daily"]);
	assert.deepEqual(pending("2026-12-31T01:00:00Z"), ["daily", "monthly"]);
	assert.deepEqual(pending("2026-12-31T16:00:00Z"), []);
	assert.deepEqual(pending("2027-01-03T01:00:00Z"), ["daily", "weekly"]);
	assert.deepEqual(pending("2027-04-30T01:00:00Z"), ["daily", "monthly"]);
	assert.deepEqual(pending("2028-02-28T01:00:00Z"), ["daily"]);
	assert.deepEqual(pending("2028-02-29T01:00:00Z"), ["daily", "monthly"]);
});

test("平日只出一篇 AI 日报和一篇晨读，两个时段重复运行均不重发", (t) => {
	const root = temp(t);
	const at = time => dueReports(new Date("2026-12-29T" + time + ":00+08:00"), root);
	const morning = at("09:00").due;
	assert.deepEqual(morning, [{
		period: "daily", cutoff: "09:00", file: "src/content/ai-opportunities/daily/2026-12-29.md",
	}]);
	mkdirSync(join(root, collection, "daily"), { recursive: true });
	writeFileSync(join(root, morning[0].file), "AI 日报");
	assert.deepEqual(at("09:59").due, []);
	const next = at("10:00").due;
	assert.deepEqual(next, [{
		period: "briefing", cutoff: "10:00", file: "src/content/briefings/daily-briefing-2026-12-29.md",
	}]);
	mkdirSync(join(root, "src/content/briefings"), { recursive: true });
	writeFileSync(join(root, next[0].file), "晨读");
	assert.deepEqual(at("10:01").due, []);
	assert.equal(at("23:59").existing.length, 2);
});

test("周日遇月末三期依次出刊，10 点优先晨读，迟到只补当日缺项", (t) => {
	const root = temp(t);
	const at = time => dueReports(new Date(date + "T" + time + ":00+08:00"), root);
	const pending = time => at(time).due.map(x => x.period);
	assert.deepEqual(pending("09:59"), ["daily", "weekly", "monthly"]);
	assert.deepEqual(pending("10:00"), ["briefing", "daily", "weekly", "monthly"]);
	writeReport(sample("weekly"), root);
	assert.deepEqual(pending("10:01"), ["briefing", "daily", "monthly"]);
	const file = "src/content/briefings/daily-briefing-" + date + ".md";
	assert.deepEqual(at("10:01").due[0], { period: "briefing", cutoff: "10:00", file });
	mkdirSync(join(root, "src/content/briefings"), { recursive: true });
	writeFileSync(join(root, file), "晨读");
	for (const period of ["daily", "monthly"]) writeReport(sample(period), root);
	assert.deepEqual(pending("23:59"), []);
	assert.equal(at("23:59").existing.length, 4);
});

test("新日报只深拆一个机会，缺口说明不能绕过上限；创刊特辑保留", () => {
	const input = sample();
	const body = generate(input).content.split("---\n")[2];
	assert.equal(body.match(/^### /gm)?.length, 1);
	assert.match(body, /客户与交付/);
	assert.match(body, /获客与试价/);
	assert.doesNotMatch(body, /其他机会|样本不足/);
	assert.throws(() => generate({ ...input, analysis: [] }), /深度拆解/);
	assert.throws(() => generate({ ...input, analysis: [...input.analysis, ...input.analysis] }), /深度拆解/);
	input.report.projects.push({ ...input.report.projects[0], id: "second" });
	input.report.shortfall = "没有更多样本。";
	assert.throws(() => generate(input), /只推荐一个/);
	const inaugural = readFileSync(join(collection, "daily", launchDate + ".md"), "utf8");
	const report = reportSchema.parse(parse(inaugural.split("---\n")[1]));
	assert.equal(report.projects.length + report.baseline.length, 15);
});

test("评分分档与证据分离；拒绝越界、重复或排序错位", () => {
	assert.equal(total(scores), 100);
	assert.deepEqual([100, 90, 89, 80, 79, 70, 69, 60, 59].map(grade),
		["优先投入","优先投入","重点研究","重点研究","值得验证","值得验证","持续观察","持续观察","一般不推荐"]);
	assert.match(generate(sample()).content, /100 分 · 优先投入.*产品演示 · 可信度低/);
	for (let i = 0; i < scores.length; i++) {
		const item = sample();
		item.report.projects[0].scores[i]++;
		assert.throws(() => generate(item), /分项超过上限/);
	}
	const item = sample("weekly");
	item.report.projects[0].scores[0]--;
	assert.throws(() => generate(item), /总分降序/);
	item.report.projects[0] = item.report.projects[1];
	assert.throws(() => generate(item), /项目重复/);
});

test("真实日历、观察范围、样本缺口、阅读预算与计划长度", () => {
	for (const period of ["weekly", "monthly"]) {
		const item = sample(period);
		item.report.pubDate = "2027-01-30";
		assert.throws(() => generate(item), /日期必须/);
		item.report.pubDate = date;
		item.plan.pop();
		assert.throws(() => generate(item), /计划/);
	}
	const feb = sample("monthly");
	feb.report.pubDate = "2027-02-28";
	assert.throws(() => generate(feb), /超出观察期/);
	const item = sample();
	assert.throws(() => generate({ report: { ...item.report, projects: [], shortfall: "无来源。" }, analysis: [] }));
	const weekly = sample("weekly");
	weekly.report.projects.pop();
	assert.throws(() => generate(weekly), /样本不足/);
	weekly.report.shortfall = "仅九项有证据。";
	assert.match(generate(weekly).content, /> 仅九项/);
	item.report.projects[0].signalDate = "2027-01-29";
	assert.throws(() => generate(item), /超出观察期/);
	const project = item.report.projects[0];
	project.signalDate = date;
	for (const field of ["signal", "proof", "test", "customer", "workflow", "channel", "pricing", "tech", "cost", "risk"])
		project[field] = "字".repeat(350);
	assert.throws(() => generate(item), /阅读预算/);
});

test("投递仅允许结构化文本和 HTTPS 来源，Markdown 与 YAML 不能注入", () => {
	const input = sample();
	const project = input.report.projects[0];
	for (const url of ["javascript:alert", "https://user@host.com", "https://host.com/)"]) {
		project.links = [["来源", url]];
		assert.throws(() => generate(input));
	}
	project.links = links;
	project.signal = "换行\n---";
	assert.throws(() => generate(input));
	project.signal = "<img>";
	assert.throws(() => generate(input));
	project.signal = ":::github **标题**";
	const { content } = generate(input);
	assert.match(content, /\\:\\:\\:github \\\*\\\*标题/);
	assert.deepEqual(reportSchema.parse(parse(content.split("---\n")[1])), input.report);
});

test("同日三期独立、重复幂等、不同内容必须显式复核", (t) => {
	const root = temp(t);
	for (const period of ["daily", "weekly", "monthly"]) {
		const item = sample(period);
		const result = writeReport(item, root);
		assert.equal(result.file, join(root, collection, period, date + ".md"));
		assert.equal(writeReport(item, root).status, "unchanged");
		assert.throws(() => writeReport(item, root, { expected: "daily/2027-01-01" }), /不一致/);
		item.report.title = "修订";
		assert.throws(() => writeReport(item, root), /拒绝覆盖/);
		assert.equal(writeReport(item, root, { replace: true }).status, "updated");
		assert.equal(readFileSync(result.file, "utf8"), generate(item).content);
	}
});

test("临时远端：拒绝越权和过期提交；构建失败不推送；遇到并发晨读后重试且只写当期", (t) => {
	const root = temp(t);
	const gitAt = (cwd) => (...args) => execFileSync("git", [
		"-c", "user.name=Test", "-c", "user.email=test@example.org", ...args,
	], { cwd, encoding: "utf8", stdio: "pipe" }).trim();
	const git = gitAt(root);
	git("init", "--bare", "-b", "main", "origin");
	const remote = "file://" + join(root, "origin");
	git("clone", remote, "sender");
	const sender = gitAt(join(root, "sender"));
	sender("config", "--local", "user.name", "Test");
	sender("config", "--local", "user.email", "test@example.org");
	sender("commit", "--allow-empty", "-m", "base");
	sender("push", "origin", "main");
	const main = () => gitAt(join(root, "origin"))("rev-parse", "main");
	const before = main();
	const item = sample();
	sender("push", "origin", "HEAD:refs/heads/ai-inbox/daily");
	const working = join(root, "sender");
	writeFileSync(join(working, "local.txt"), "保留暂存区");
	sender("add", "local.txt");
	const send = (payload) => submit(payload, "daily", working, Date.parse(date + "T01:05:00Z"));
	assert.throws(() => send(sample("monthly")), /周期/);
	const {sha} = send(item);
	assert.equal(send(item).sha, undefined);
	assert.throws(() => send({...item, report: {...item.report, title: "另一篇"}}), /拒绝覆盖/);
	assert.equal(sender("branch", "--show-current"), "main");
	assert.equal(sender("status", "--porcelain"), "A  local.txt");
	assert.equal(sender("worktree", "list", "--porcelain").split("worktree ").length, 2);
	const event = {
		ref: "refs/heads/ai-inbox/daily", before, after: sha,
		head_commit: { timestamp: date + "T01:05:00Z" },
	};
	const runner = (name) => {
		git("clone", "--depth=1", "--branch=main", remote, name);
		return join(root, name);
	};
	const first = runner("failure");
	assert.throws(() => readDelivery({ ...event, forced: true }, gitAt(first)), /有效/);
	assert.throws(() => readDelivery({ ...event, ref: "refs/heads/ai-inbox/weekly" }, gitAt(first)), /不一致/);
	assert.throws(() => readDelivery({ ...event, head_commit: { timestamp: "2027-02-03T01:05:00Z" } }, gitAt(first)), /48/);
	assert.throws(() => publish(event, first, () => { throw new Error("构建失败"); }), /构建失败/);
	assert.equal(main(), before);
	let checks = 0;
	const published = publish(event, runner("success"), () => {
		if (++checks !== 1) return;
		writeFileSync(join(root, "sender/briefing.md"), "晨读");
		sender("add", "briefing.md");
		sender("commit", "-m", "concurrent briefing", "--only", "--", "briefing.md");
		sender("push", "origin", "main");
	});
	assert.equal(checks, 2);
	assert.equal(published, main());
	const inspect = gitAt(join(root, "origin"));
	assert.equal(inspect("show", "main:briefing.md"), "晨读");
	assert.equal(inspect("diff", "--name-only", "main^", "main"), collection + "/daily/" + date + ".md");
	assert.equal(publish(event, runner("repeat"), () => assert.fail("不应重复发布")), "unchanged");
	assert.equal(main(), published);
	assert.equal(send(item).status, "in-main");
	assert.equal(sender("status", "--porcelain"), "A  local.txt");
});
