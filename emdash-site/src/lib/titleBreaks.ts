/**
 * 作品タイトルの語境界ヒント（WP版 inc/title-breaks.php の移植）
 *
 * タイトルは word-break: keep-all で折るため、長い複合語は語の切れ目に
 * ゼロ幅スペースを入れて「ここなら折ってよい」を教える。
 * 保存値は素のままにし、表示するときだけ入れる（WP版と同じ方針）。
 * 新しい作品のタイトルが語の途中で折れたら、ここに足す。
 */
const ZWSP = "​";

const BREAKS: Record<string, string[]> = {
	津堅ハーリー: ["津堅", "ハーリー"],
	株式会社ライトディレクション: ["株式会社", "ライトディレクション"],
	Bootstrapを使用したサイト制作: ["Bootstrapを", "使用した", "サイト制作"],
	笹塚スマイルクリニック: ["笹塚", "スマイルクリニック"],
	津堅島シークルーズ: ["津堅島", "シークルーズ"],
	津堅島まつり: ["津堅島", "まつり"],
};

export function withTitleBreaks(title: string): string {
	return Object.entries(BREAKS).reduce(
		(text, [word, parts]) => text.replaceAll(word, parts.join(ZWSP)),
		title,
	);
}
