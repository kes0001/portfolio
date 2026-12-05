/**
 * 作品本文（blocks フィールド）を、描画しやすい入れ子に組み直す
 *
 * 保存は平らなブロックの並び（EmDash のブロックは入れ子にできない）。
 * 表示では WP版と同じ構造にするため、
 *   - work_heading から次の work_heading までを1つの節（.p-work__section）に
 *   - 続く work_variation を1つの .p-work__variations に
 *   - 続く work_gallery_item を1つの .p-work__gallery に
 * まとめる。
 */
/** 型ごとのフィールドは描画側で読む。ここで要るのは型名とキーだけ */
export type BodyBlock = { _type: string; _key: string };

export type BodyItem =
	| { kind: "block"; block: BodyBlock }
	| { kind: "variations"; key: string; blocks: BodyBlock[] }
	| { kind: "gallery"; key: string; blocks: BodyBlock[] };

export type BodySection = { key: string; heading?: BodyBlock; items: BodyItem[] };

const GROUPED: Record<string, "variations" | "gallery"> = {
	work_variation: "variations",
	work_gallery_item: "gallery",
};

export function groupBody(blocks: BodyBlock[] = []): BodySection[] {
	const sections: BodySection[] = [];
	let current: BodySection | undefined;

	for (const block of blocks) {
		if (block._type === "work_heading" || !current) {
			current = { key: block._key, items: [] };
			sections.push(current);
			if (block._type === "work_heading") {
				current.heading = block;
				continue;
			}
		}
		const group = GROUPED[block._type];
		const last = current.items.at(-1);
		if (group && last?.kind === group) last.blocks.push(block);
		else if (group) current.items.push({ kind: group, key: block._key, blocks: [block] });
		else current.items.push({ kind: "block", block });
	}
	return sections;
}
