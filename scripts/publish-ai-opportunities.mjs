import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { generate, writeReport } from "./import-ai-opportunities.mjs";

export function readDelivery(event, git) {
	const { ref, before, after } = event;
	const period = /^refs\/heads\/ai-inbox\/(daily|weekly|monthly)$/.exec(ref)?.[1];
	if (!period || ![before, after].every(s => /^[a-f0-9]{40}$/.test(s)) || event.forced || event.deleted || event.created)
		throw new Error("不是有效的报告投递");
	git("fetch", "--no-tags", "--depth=2", "origin", after);
	if (git("rev-list", "--parents", "-n", "1", after) !== after + " " + before)
		throw new Error("每次只接受一个直接提交");
	const path = git("diff", "--name-only", before, after);
	const match = /^inbox\/(\d{4}-\d{2}-\d{2})\.json$/.exec(path);
	if (!match) throw new Error("只允许修改 inbox/YYYY-MM-DD.json");
	const key = period + "/" + match[1];
	const spec = after + ":" + path;
	if (Number(git("cat-file", "-s", spec)) > 256 * 1024) throw new Error("报告超过 256 KiB");
	const input = JSON.parse(git("show", spec));
	if (generate(input).key !== key) throw new Error("分支、文件与报告日期不一致");
	const cutoff = Date.parse(match[1] + "T" + input.report.cutoff + ":00+08:00");
	const age = Date.parse(event.head_commit.timestamp) - cutoff;
	if (!Number.isFinite(age) || age < 0 || age > 48 * 3600000)
		throw new Error("只接受截止时间后 48 小时内的投递");
	return { input, key };
}

// Run only in the disposable checkout on the Pages runner, never in the author's worktree.
export function publish(event, root, verify) {
	const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: "pipe" }).trim();
	if (git("status", "--porcelain")) throw new Error("工作区存在其他改动，停止发布");
	const { input, key } = readDelivery(event, git);
	for (let attempt = 0; attempt < 3; attempt++) {
		git("fetch", "--no-tags", "origin", "main");
		const base = git("rev-parse", "FETCH_HEAD");
		git("switch", "--detach", base);
		const { file, status } = writeReport(input, root, { expected: key });
		if (status === "unchanged") return "unchanged";
		verify(root);
		const target = "src/content/ai-opportunities/" + key + ".md";
		if (file !== resolve(root, target) || readFileSync(file, "utf8") !== generate(input).content)
			throw new Error("构建期间报告发生变化");
		git("add", "--", target);
		git("diff", "--cached", "--check");
		git("-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com",
			"commit", "-m", "Add AI opportunity report " + key, "--only", "--", target);
		try {
			git("push", "origin", "HEAD:refs/heads/main");
			return git("rev-parse", "HEAD");
		} catch (error) {
			git("fetch", "--no-tags", "origin", "main");
			if (git("rev-parse", "FETCH_HEAD") === base || attempt === 2) throw error;
			console.warn("main 已变化，将基于新版本重新校验。");
		}
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
	if (process.env.GITHUB_ACTIONS !== "true" || process.env.GITHUB_REPOSITORY !== "osrhyc/FirsthandNotes")
		throw new Error("仅限一手笔记 Pages 工作流运行");
	const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
	const result = publish(event, process.cwd(), (cwd) => {
		// A concurrent main update may have changed the lockfile.
		for (const command of [["ci"], ["run","check:opportunities"], ["run","check"], ["run","build"]])
			execFileSync("npm", command, { cwd, stdio: "inherit" });
	});
	console.log("报告提交结果：", result);
}
