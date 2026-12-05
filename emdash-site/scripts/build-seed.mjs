// ============================================================
// WP版（kanzaki-web.com）の作品12件から seed/seed.json を作る
//
//   node scripts/build-seed.mjs
//
// 取り出し元は本番の公開REST（読むだけ・認証なし）。
// 本文はWPが描画したHTML（p-work__* クラス付き）を読み、EmDash の
// 独自ブロック型（下の BLOCK_TYPES）の並びに組み直す。
// WPの取り込み機能（WXR）を使わんのは、WPブロックの className が落ち、
// group も展開されて p-work__section などの構造が残らんため。
// 画像は $media（URLを渡すと EmDash が取り込む）で指定する。
// ============================================================
import { writeFile } from "node:fs/promises";
import { parse } from "node-html-parser";

const ORIGIN = "https://kanzaki-web.com";
const OUT = new URL("../seed/seed.json", import.meta.url);

// WPのカテゴリーID → EmDash のタームのスラッグ（表示順は design → coding）
const CATEGORY_SLUGS = { 5: "design", 6: "coding" };

const getJson = async (path) => {
	const res = await fetch(`${ORIGIN}${path}`);
	if (!res.ok) throw new Error(`${res.status} ${path}`);
	return res.json();
};

const absUrl = (src) => (src.startsWith("http") ? src : `${ORIGIN}${src}`);
const fileName = (url) => decodeURIComponent(new URL(url).pathname.split("/").pop());
const stripZwsp = (s) => s.replace(/​/g, "");
const clean = (s) => stripZwsp(s).replace(/\s+/g, " ").trim();

const media = (url, alt) => ({
	$media: { url: absUrl(url), alt: alt ?? "", filename: fileName(absUrl(url)) },
});

// ------------------------------------------------------------
// Portable Text：段落・リスト項目の中身（文字・太字・リンク）
// ------------------------------------------------------------
let keySeq = 0;
const key = () => `k${(keySeq++).toString(36)}`;

function toPtBlock(el, extra = {}) {
	const children = [];
	const markDefs = [];
	const walk = (node, marks) => {
		for (const child of node.childNodes) {
			if (child.nodeType === 3) {
				const text = stripZwsp(child.text);
				if (text) children.push({ _type: "span", _key: key(), text, marks: [...marks] });
				continue;
			}
			const tag = child.tagName?.toLowerCase();
			if (tag === "strong" || tag === "b") walk(child, [...marks, "strong"]);
			else if (tag === "a") {
				const def = { _type: "link", _key: key(), href: child.getAttribute("href") };
				if (child.getAttribute("target") === "_blank") def.blank = true;
				markDefs.push(def);
				walk(child, [...marks, def._key]);
			} else if (tag === "br") children.push({ _type: "span", _key: key(), text: "\n", marks: [...marks] });
			else throw new Error(`未対応のインライン要素 <${tag}>`);
		}
	};
	walk(el, []);
	// 前後の空白（WPの出力に入る改行）を落とす
	if (children.length) {
		children[0].text = children[0].text.trimStart();
		children.at(-1).text = children.at(-1).text.trimEnd();
	}
	return { _type: "block", _key: key(), style: "normal", markDefs, children, ...extra };
}

// ------------------------------------------------------------
// 本文 → ブロックの並び
// ------------------------------------------------------------
const hasClass = (el, name) => el.classList?.contains(name);
const elements = (el) => el.childNodes.filter((n) => n.nodeType === 1);

function figureImage(fig) {
	const img = fig.querySelector("img");
	// 表示幅：エディターで縮めた幅（style）を優先し、無ければ width 属性。
	// バナーは元画像が倍の大きさ（600×500）で、width="300" で原寸表示しとる
	const style = img.getAttribute("style") ?? "";
	const width = style.match(/width:\s*(\d+)px/)?.[1] ?? img.getAttribute("width");
	return {
		image: media(img.getAttribute("src"), img.getAttribute("alt")),
		caption: clean(fig.querySelector("figcaption")?.text ?? ""),
		...(width ? { display_width: Number(width) } : {}),
	};
}

function variationLayout(imagesEl) {
	if (hasClass(imagesEl, "p-work__variation-images--trio")) return "trio";
	if (hasClass(imagesEl, "p-work__variation-images--pair")) return "pair";
	return "default";
}

function variationBlock(el, slug) {
	const imagesEl = hasClass(el, "p-work__variation-images")
		? el
		: el.querySelector(".p-work__variation-images");
	return {
		_type: "work_variation",
		_version: 1,
		_key: `${slug}-${key()}`,
		label: clean(el.querySelector(".p-work__variation-label")?.text ?? ""),
		layout: variationLayout(imagesEl),
		images: imagesEl.querySelectorAll(".p-work__variation-fig").map(figureImage),
		// 説明は段落が複数あり、「ターゲット：」などの太字も含むので Portable Text で持つ
		text: el.querySelectorAll(".p-work__variation-text").map((p) => toPtBlock(p)),
	};
}

function bodyToBlocks(html, slug) {
	const root = parse(html);
	const blocks = [];
	let text = null; // 続く段落・リストをまとめる work_text
	const flushText = () => {
		if (text) blocks.push(text);
		text = null;
	};
	const pushText = (ptBlocks) => {
		text ??= { _type: "work_text", _version: 1, _key: `${slug}-${key()}`, body: [] };
		text.body.push(...ptBlocks);
	};
	const push = (block) => {
		flushText();
		blocks.push({ _version: 1, _key: `${slug}-${key()}`, ...block });
	};

	for (const section of elements(root)) {
		if (!hasClass(section, "p-work__section")) throw new Error(`${slug}: 節の外に要素 ${section.outerHTML.slice(0, 80)}`);
		let titleEn = "";
		for (const el of elements(section)) {
			if (hasClass(el, "p-work__section-title-en")) titleEn = clean(el.text);
			else if (hasClass(el, "p-work__section-title")) {
				push({ _type: "work_heading", title_en: titleEn, title: clean(el.text) });
				titleEn = "";
			} else if (hasClass(el, "p-work__text")) pushText([toPtBlock(el)]);
			else if (hasClass(el, "p-work__list"))
				pushText(el.querySelectorAll("li").map((li) => toPtBlock(li, { listItem: "bullet", level: 1 })));
			else if (hasClass(el, "p-work__figure")) {
				// 図版は常に本文幅いっぱい（CSS の width: 100%）なので表示幅は持たない
				const { image, caption } = figureImage(el);
				push({ _type: "work_figure", image, caption });
			}
			else if (hasClass(el, "p-work__variations")) {
				flushText();
				for (const v of elements(el)) blocks.push(variationBlock(v, slug));
			} else if (hasClass(el, "p-work__spec"))
				push({
					_type: "work_spec",
					rows: elements(el).map((row) => ({
						term: clean(row.querySelector(".p-work__spec-term").text),
						desc: clean(row.querySelector(".p-work__spec-desc").text),
					})),
				});
			else if (hasClass(el, "p-work__cases"))
				push({
					_type: "work_cases",
					items: el.querySelectorAll(".p-work__case").map((c) => ({
						label: clean(c.querySelector(".p-work__case-label").text),
						text: clean(c.querySelector(".p-work__case-text").text),
					})),
				});
			else if (hasClass(el, "p-work__gallery"))
				for (const item of el.querySelectorAll(".p-work__gallery-item")) {
					const img = item.querySelector("img");
					const link = item.querySelector(".p-work__gallery-link a");
					push({
						_type: "work_gallery_item",
						image: media(img.getAttribute("src"), img.getAttribute("alt")),
						title: clean(item.querySelector(".p-work__gallery-title").text),
						text: clean(item.querySelector(".p-work__gallery-text").text),
						link_label: clean(link?.text ?? ""),
						link_url: link ? absUrl(link.getAttribute("href")) : "",
					});
				}
			else throw new Error(`${slug}: 未対応の要素 ${el.outerHTML.slice(0, 120)}`);
		}
	}
	flushText();
	return blocks;
}

// ------------------------------------------------------------
// スキーマ
// ------------------------------------------------------------
const imageFields = (extra = []) => [
	{ slug: "image", label: "画像", type: "image", required: true },
	{ slug: "caption", label: "キャプション", type: "string" },
	...extra,
];

const blockType = (slug, label, fields) => ({
	slug,
	label,
	currentVersion: 1,
	versions: [{ version: 1, fields }],
});

const BLOCK_TYPES = [
	blockType("work_heading", "節の見出し", [
		{ slug: "title_en", label: "英字ラベル（いまは非表示）", type: "string" },
		{ slug: "title", label: "見出し", type: "string", required: true },
	]),
	blockType("work_text", "本文", [{ slug: "body", label: "本文", type: "portableText", required: true }]),
	blockType("work_figure", "図版", imageFields()),
	blockType("work_variation", "バリエーション（画像の横並び）", [
		{ slug: "label", label: "ラベル", type: "string" },
		{
			slug: "layout",
			label: "並べ方",
			type: "select",
			validation: { options: ["default", "pair", "trio"] },
		},
		{
			slug: "images",
			label: "画像",
			type: "repeater",
			validation: {
				subFields: imageFields([
					{ slug: "display_width", label: "表示幅（px・空なら画像の幅）", type: "integer" },
				]),
			},
		},
		{ slug: "text", label: "説明", type: "portableText" },
	]),
	blockType("work_spec", "仕様表", [
		{
			slug: "rows",
			label: "行",
			type: "repeater",
			validation: {
				subFields: [
					{ slug: "term", label: "項目", type: "string", required: true },
					{ slug: "desc", label: "内容", type: "text", required: true },
				],
			},
		},
	]),
	blockType("work_cases", "事例", [
		{
			slug: "items",
			label: "事例",
			type: "repeater",
			validation: {
				subFields: [
					{ slug: "label", label: "ラベル", type: "string", required: true },
					{ slug: "text", label: "内容", type: "text", required: true },
				],
			},
		},
	]),
	blockType("work_gallery_item", "ギャラリー項目", [
		{ slug: "image", label: "画像", type: "image", required: true },
		{ slug: "title", label: "題", type: "string", required: true },
		{ slug: "text", label: "説明", type: "text" },
		{ slug: "link_label", label: "リンクの文言", type: "string" },
		{ slug: "link_url", label: "リンク先", type: "string" },
	]),
];

const WORKS_COLLECTION = {
	slug: "works",
	label: "作品",
	labelSingular: "作品",
	urlPattern: "/works/{slug}",
	supports: ["drafts", "revisions", "preview"],
	fields: [
		{ slug: "title", label: "題", type: "string", required: true },
		{ slug: "subtitle", label: "副題", type: "string" },
		{ slug: "excerpt", label: "リード（カードと詳細の冒頭）", type: "text" },
		{ slug: "featured_image", label: "サムネイル（16:10）", type: "image", required: true },
		{ slug: "sort_order", label: "掲載順（小さいほど先）", type: "integer", required: true },
		{ slug: "is_sub", label: "「その他の制作」に置く", type: "boolean" },
		{ slug: "badge", label: "バッジ（例: 実案件）", type: "string" },
		{ slug: "eyebrow", label: "詳細の上の小見出し", type: "string" },
		{ slug: "role", label: "担当範囲", type: "string" },
		{ slug: "tools", label: "使用ツール", type: "string" },
		{ slug: "site_url", label: "公開サイトのURL", type: "string" },
		{ slug: "figma_url", label: "デザインデータ（Figma）のURL", type: "string" },
		{ slug: "device_frame", label: "MacBook枠を付ける（公開URLが無くても）", type: "boolean" },
		{ slug: "no_device_frame", label: "MacBook枠を付けない", type: "boolean" },
		{
			slug: "body",
			label: "本文",
			type: "blocks",
			validation: { allowedTypes: BLOCK_TYPES.map((b) => b.slug) },
		},
	],
};

// ------------------------------------------------------------
// 組み立て
// ------------------------------------------------------------
const works = await getJson(
	"/wp-json/wp/v2/works?per_page=100&_fields=id,slug,title,menu_order,excerpt,content,featured_media,categories,meta",
);
const mediaIds = works.map((w) => w.featured_media).join(",");
const mediaList = await getJson(`/wp-json/wp/v2/media?include=${mediaIds}&per_page=100&_fields=id,source_url,alt_text`);
const mediaById = new Map(mediaList.map((m) => [m.id, m]));

const entries = works
	.sort((a, b) => a.menu_order - b.menu_order)
	.map((w) => {
		const m = w.meta;
		const thumb = mediaById.get(w.featured_media);
		if (!thumb) throw new Error(`${w.slug}: アイキャッチ ${w.featured_media} が見つからん`);
		return {
			id: `work-${w.slug}`,
			slug: w.slug,
			status: "published",
			data: {
				title: clean(parse(w.title.rendered).text),
				subtitle: m.kanzaki_subtitle ?? "",
				excerpt: clean(parse(w.excerpt.rendered).text),
				featured_image: media(thumb.source_url, thumb.alt_text),
				sort_order: w.menu_order,
				is_sub: Boolean(m.kanzaki_is_sub),
				badge: m.kanzaki_badge ?? "",
				eyebrow: m.kanzaki_eyebrow ?? "",
				role: m.kanzaki_role ?? "",
				tools: m.kanzaki_tools ?? "",
				// /demo/〜 の相対パスは本番の絶対URLにする（EmDash版に /demo/ は無い）
				site_url: m.kanzaki_site_url ? absUrl(m.kanzaki_site_url) : "",
				figma_url: m.kanzaki_figma_url ?? "",
				device_frame: Boolean(m.kanzaki_device_frame),
				no_device_frame: Boolean(m.kanzaki_no_device_frame),
				body: bodyToBlocks(w.content.rendered, w.slug),
			},
			taxonomies: {
				category: w.categories.map((id) => CATEGORY_SLUGS[id]).filter(Boolean),
			},
		};
	});

const seed = {
	$schema: "https://emdashcms.com/seed.schema.json",
	version: "1",
	meta: {
		name: "KANZAKI Portfolio（EmDash版）",
		description: "kanzaki-web.com（WordPress版）と同じデザインを EmDash で組み直したもの",
		author: "KANZAKI",
	},
	settings: {
		title: "KANZAKI Portfolio",
		tagline: "Webデザイナー兼コーダー 神﨑のポートフォリオ（EmDash版）",
		timezone: "Asia/Tokyo",
	},
	blockTypes: BLOCK_TYPES,
	collections: [WORKS_COLLECTION],
	taxonomies: [
		{
			name: "category",
			label: "カテゴリー",
			labelSingular: "カテゴリー",
			hierarchical: true,
			collections: ["works"],
			terms: [
				{ slug: "design", label: "デザイン" },
				{ slug: "coding", label: "コーディング" },
			],
		},
	],
	content: { works: entries },
};

await writeFile(OUT, `${JSON.stringify(seed, null, "\t")}\n`);
const count = (type) => entries.flatMap((e) => e.data.body).filter((b) => b._type === type).length;
console.log(
	`seed/seed.json: 作品 ${entries.length} 件`,
	Object.fromEntries(BLOCK_TYPES.map((b) => [b.slug, count(b.slug)])),
);
