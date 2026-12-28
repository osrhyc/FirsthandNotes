import { execFileSync } from "node:child_process";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { collection, generate } from "./import-ai-opportunities.mjs";

const gitAt = (cwd) => (...args) =>
	execFileSync("git", args, { cwd, encoding: "utf8", stdio: "pipe" }).trim();

// A connected local task uses the same three inboxes as the GitHub connector.
// Never switch, stage or pull in the user's checkout, even if two tasks run together.
export function submit(input, period, root, now = Date.now()) {
	const { key, content } = generate(input);
	const { pubDate, cutoff } = input.report;
	if (period !== input.report.period) throw new Error("不是本任务的报告周期");
	const branch = "ai-inbox/" + period;
	const target = "inbox/" + pubDate + ".json";
	const article = collection + "/" + key + ".md";
	const git = gitAt(root);
	git("fetch", "--no-write-fetch-head", "--no-tags", "origin",
		"refs/heads/main:refs/remotes/origin/main",
		"refs/heads/" + branch + ":refs/remotes/origin/" + branch);
	const main = git("rev-parse", "refs/remotes/origin/main");
	const base = git("rev-parse", "refs/remotes/origin/" + branch);
	for (const [rev, path] of [[main, article], [base, target]]) {
		if (!git("ls-tree", "--name-only", rev, "--", path)) continue;
		const raw = git("show", rev + ":" + path);
		const existing = path === article ? raw : generate(JSON.parse(raw)).content.trim();
		if (existing !== content.trim()) throw new Error("已存在不同内容，拒绝覆盖：" + key);
		return { key, status: path === article ? "in-main" : "submitted" };
	}
	const age = now - Date.parse(pubDate + "T" + cutoff + ":00+08:00");
	if (age < 0 || age > 48 * 3600000) throw new Error("投递不在截止后 48 小时内");
	const data = JSON.stringify(input, null, 2) + "\n";
	if (Buffer.byteLength(data) > 256 * 1024) throw new Error("报告超过 256 KiB");
	const dir = mkdtempSync(join(tmpdir(), "firsthand-inbox-"));
	try {
		git("worktree", "add", "--detach", dir, base);
		try {
			const inbox = join(dir, "inbox");
			mkdirSync(inbox, { recursive: true });
			if (!lstatSync(inbox).isDirectory()) throw new Error("投递目录必须是普通目录");
			writeFileSync(join(dir, target), data, { flag: "wx" });
			const writer = gitAt(dir);
			writer("add", "--", target);
			writer("commit", "-m", "Submit AI opportunity report " + key, "--only", "--", target);
			const sha = writer("rev-parse", "HEAD");
			if (writer("diff", "--name-only", base, sha) !== target) throw new Error("投递包含其他文件");
			writer("push", "origin", "HEAD:refs/heads/" + branch);
			return { key, status: "submitted", sha };
		} finally {
			git("worktree", "remove", "--force", dir);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
	const [, , period, path] = process.argv;
	const root = process.cwd();
	if (!path) throw new Error("npm run submit:opportunities -- <period> <report.json>");
	for (const option of [[], ["--push"]]) {
		const remote = gitAt(root)("remote", "get-url", ...option, "origin");
		if (!/^(?:git@github\.com:|https:\/\/github\.com\/)osrhyc\/FirsthandNotes(?:\.git)?$/.test(remote))
			throw new Error("仅允许向一手笔记的 GitHub origin 投递");
	}
	console.log(submit(JSON.parse(readFileSync(path, "utf8")), period, root));
}
