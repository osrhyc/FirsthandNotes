import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isReportDay, periods } from "../src/data/ai-opportunities.ts";
import { collection } from "./import-ai-opportunities.mjs";

const shanghai = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Shanghai", hourCycle: "h23",
	year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});

// Read only. Use a clean, fast-forwarded checkout so an unpushed draft cannot mask a missing issue.
export function dueReports(now = new Date(), root = ".") {
	const { year, month, day, hour, minute } = Object.fromEntries(
		shanghai.formatToParts(now).map(({ type, value }) => [type, value]),
	);
	const date = [year, month, day].join("-");
	const time = hour + ":" + minute;
	const calendarDay = new Date(date + "T00:00:00Z");
	const due = [], existing = [];
	function check(period, cutoff, file) {
		if (time < cutoff) return;
		const group = existsSync(join(root, file)) ? existing : due;
		group.push({ period, cutoff, file });
	}
	// On a late wake-up serve the 10:00 briefing before retrying any missed 09:00 issues.
	check("briefing", "10:00", "src/content/briefings/daily-briefing-" + date + ".md");
	for (const period of Object.keys(periods)) {
		if (isReportDay(period, calendarDay))
			check(period, "09:00", join(collection, period, date + ".md"));
	}
	return { date, time, timeZone: "Asia/Shanghai", due, existing };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
	console.log(JSON.stringify(dueReports(), null, 2));
