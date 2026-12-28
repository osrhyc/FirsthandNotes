import { getCollection } from "astro:content";
import { getShanghaiDateKey } from "./content-utils";
import { url } from "./url-utils";
import type { Period } from "../data/ai-opportunities";

export const issuePath = (period: Period, date: string) => period + "/" + date.replaceAll("-", "/");
export const issueUrl = (period: Period, date?: string) =>
	url("/ai-opportunities/" + (date ? issuePath(period, date) + "/" : period === "daily" ? "" : period + "/"));

export async function getIssues() {
	const today = getShanghaiDateKey();
	const entries = await getCollection("opportunities", ({ data }) => data.pubDate <= today);
	for (const { id, data } of entries) {
		if (id !== data.period + "/" + data.pubDate) throw new Error("报告路径与元数据不符：" + id);
	}
	return entries.sort((a, b) => b.data.pubDate.localeCompare(a.data.pubDate));
}
