/**
 * 作品（コレクション works）の取り出しと、表示用の小さな加工
 * WP版の inc/works-query.php・adjacent-works.php・block-bindings.php にあたる。
 */
import { getEmDashCollection } from "emdash";

type WorksResult = Awaited<ReturnType<typeof getEmDashCollection<"works">>>;
export type Work = WorksResult["entries"][number];

/** 掲載順（sort_order の昇順。同じ値ならスラッグ順）に並べた全作品 */
export async function getWorks() {
	const result = await getEmDashCollection("works", {
		orderBy: { sort_order: "asc" },
		limit: 100,
	});
	if (result.error) throw result.error;
	const entries = [...result.entries].sort(
		(a, b) => a.data.sort_order - b.data.sort_order || a.id.localeCompare(b.id),
	);
	return { entries, cacheHint: result.cacheHint };
}

/** 主作品と「その他の制作」に分ける（WP版 works-query.php の queryId 1 / 2） */
export function splitWorks(works: Work[]) {
	return {
		main: works.filter((w) => !w.data.is_sub),
		sub: works.filter((w) => w.data.is_sub),
	};
}

/** 前後の作品（掲載順で決める。WP版 adjacent-works.php） */
export function adjacentWorks(works: Work[], slug: string) {
	const index = works.findIndex((w) => w.id === slug);
	return {
		prev: index > 0 ? works[index - 1] : undefined,
		next: index >= 0 && index < works.length - 1 ? works[index + 1] : undefined,
	};
}

// カテゴリーの表示順はスラッグで固定する（名前順だと「コーディング / デザイン」になる）
const CATEGORY_ORDER = ["design", "coding"];

/** カテゴリー名を design → coding の順で返す */
export function categoryLabels(work: Work): string[] {
	const terms = (work.data.terms?.category ?? []) as { slug: string; label: string }[];
	return [...terms]
		.sort((a, b) => CATEGORY_ORDER.indexOf(a.slug) - CATEGORY_ORDER.indexOf(b.slug))
		.map((t) => t.label);
}

/**
 * MacBook枠を付けるか（WP版 work-buttons.php と同じ判定）
 * 公開サイトのある作品に付ける。無くても device_frame がONなら付け、
 * no_device_frame がONなら必ず外す。
 */
export function hasDeviceFrame(work: Work): boolean {
	if (work.data.no_device_frame) return false;
	return Boolean(work.data.site_url) || Boolean(work.data.device_frame);
}
