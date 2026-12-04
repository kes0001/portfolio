<?php
/**
 * アセット読み込み（CSS / JS / セルフホストフォント）
 *
 * パフォーマンス方針（PageSpeed対応）:
 * - テーマCSSは <link> ではなく wp_head へインライン出力し、
 *   render-blocking なCSS取得の往復を丸ごと無くす（FCP短縮）。
 * - CF7 のCSSも同様に小さいためインライン化して統合する。
 * - フォントは Roboto（バリアブル・latinサブセット・OFL 1.1）をセルフホストし preload。
 *   Google Fonts への外部依存は廃止（LCPのフォント再描画遅延対策）。
 *
 * @package kanzaki
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'wp_enqueue_scripts',
	function () {
		$js_path = get_theme_file_path( 'assets/js/main.js' );

		// 静的版の <script defer> を再現（head内・defer）
		wp_enqueue_script(
			'kanzaki',
			get_theme_file_uri( 'assets/js/main.js' ),
			array(),
			file_exists( $js_path ) ? (string) filemtime( $js_path ) : '1.0.0',
			array(
				'strategy'  => 'defer',
				'in_footer' => false,
			)
		);

		// CF7 のCSS（約1KB）は下のインライン出力へ統合するため <link> を止める
		wp_dequeue_style( 'contact-form-7' );
		wp_deregister_style( 'contact-form-7' );
	},
	20
);

/**
 * プラグインとコアが足す、要らない読み込みを外す（PageSpeed 対応）。
 *
 * - jQuery：CF7 Honeypot（3.9〜）の honeypot-refill.js が依存に挙げるが、実際に jQuery を使うのは
 *   Popup Maker 連携の部分だけで、そこも typeof jQuery で守られている。このサイトに Popup Maker は
 *   無いので、依存から外して jQuery を読み込ませない（約 87KB・転送 32KB）。
 *   ほかのプラグインが jQuery を要求した場合に備え、読み込まれるときはフッターへ送る。
 * - honeypot-frontend.css：中身が 0 バイトなのに <link> だけ出て、往復1回ぶん描画を待たせる。
 *   ハニーポット欄を隠す指定は自作の _form.scss にあるため、読み込みごと止める。
 *
 * プラグイン側の登録より後に走らせるため、優先度は 100。
 */
add_action(
	'wp_enqueue_scripts',
	function () {
		$scripts = wp_scripts();

		$refill = $scripts->query( 'cf7apps-honeypot-refill', 'registered' );
		if ( $refill ) {
			$refill->deps = array_values( array_diff( $refill->deps, array( 'jquery', 'jquery-core', 'jquery-migrate' ) ) );
		}

		foreach ( array( 'jquery', 'jquery-core', 'jquery-migrate' ) as $handle ) {
			$scripts->add_data( $handle, 'group', 1 );
		}

		wp_dequeue_style( 'cf7apps-honeypot-frontend' );
	},
	100
);

/**
 * 絵文字の判定スクリプトと専用CSSを止める。
 * このサイトは絵文字を画像に置き換える必要がなく、端末の絵文字でそのまま出れば足りる。
 */
add_action(
	'init',
	function () {
		remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
		remove_action( 'wp_print_styles', 'print_emoji_styles' );
		remove_action( 'wp_enqueue_scripts', 'wp_enqueue_emoji_styles' );
	}
);

/**
 * フォント preload とテーマCSSのインライン出力。
 * 優先度2 = analytics(1) の直後・他の head 出力より前に置き、最初の描画に間に合わせる。
 */
add_action(
	'wp_head',
	function () {
		echo '<link rel="preload" href="' . esc_url( get_theme_file_uri( 'assets/fonts/roboto-latin-vf.woff2' ) ) . '" as="font" type="font/woff2" crossorigin>' . "\n";

		$css = '';

		// CF7 標準CSS（wp_enqueue_scripts 側で dequeue 済み）。
		// 無レイヤーのまま結合すると @layer 内の自作スタイル（_form.scss）に勝って
		// しまうため、最下位レイヤーに包む。テーマCSSより前に置くことで
		// vendor レイヤーが「最初に登場」＝カスケード最弱になる。
		$cf7_css = WP_PLUGIN_DIR . '/contact-form-7/includes/css/styles.css';
		if ( file_exists( $cf7_css ) ) {
			$css .= '@layer vendor{' . file_get_contents( $cf7_css ) . '}'; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		}

		$theme_css = get_theme_file_path( 'assets/css/style.css' );
		if ( file_exists( $theme_css ) ) {
			// インライン<style>では相対URLがページURL基準で解決されてしまうため、
			// ビルドCSS内の ../fonts/ と ../images/（スタイルシート基準の相対パス）を絶対URLへ書き換える
			$css .= str_replace(
				array( '../fonts/', '../images/' ),
				array(
					esc_url( get_theme_file_uri( 'assets/fonts' ) ) . '/',
					esc_url( get_theme_file_uri( 'assets/images' ) ) . '/',
				),
				file_get_contents( $theme_css ) // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
			);
		}

		if ( '' !== $css ) {
			// Sassは非ASCIIを含む圧縮CSSの先頭にBOM(U+FEFF)を出力する。連結すると
			// BOMがシート途中に紛れ込み、CSSパーサが後続の @layer 順宣言と
			// reset層（kiso）を丸ごと無効トークンとして破棄してしまうため必ず剥ぐ。
			$css = str_replace( "\xEF\xBB\xBF", '', $css );
			echo '<style id="kanzaki-inline-css">' . $css . '</style>' . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		}
	},
	2
);

/**
 * エディタ（iframe内キャンバス）にもビルド済みCSSを変換なしで読み込む。
 * add_editor_style だと @layer がセレクタ変換で壊れるため、この方式を採る。
 */
add_action(
	'enqueue_block_assets',
	function () {
		if ( ! is_admin() ) {
			return; // フロントは wp_head のインライン出力で読み込み済み
		}
		$css_path = get_theme_file_path( 'assets/css/style.css' );
		wp_enqueue_style(
			'kanzaki-editor',
			get_theme_file_uri( 'assets/css/style.css' ),
			array(),
			file_exists( $css_path ) ? (string) filemtime( $css_path ) : '1.0.0'
		);
	}
);
