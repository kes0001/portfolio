<?php
/**
 * GA4 測定タグ + Search Console 所有権確認メタタグ。
 *
 * 設定（dataLayer への積み込み）は head のできるだけ上で行う（wp_head 優先度 1）。
 * gtag.js 本体（転送約 180KB）は最初の表示を邪魔しないよう、最初の操作
 *（スクロール・タップ・キー入力）か、読み込み完了の6秒後に読み込む。
 * それまでの計測は dataLayer に積まれ、本体が来た時点で送られる。
 * 開いて6秒以内に何も操作せず閉じた訪問は計測されない。
 *
 * @package kanzaki
 */

defined( 'ABSPATH' ) || exit;

/** GA4 測定ID（プロパティ「kanzaki」/ ストリーム kanzaki-site） */
const KANZAKI_GA4_ID = 'G-J4RXY3ZW0L';

/** Search Console 所有権確認トークン（URLプレフィックス型） */
const KANZAKI_GSC_VERIFICATION = 'H6n-iBCV30dKyBsj94QLOyOgV8Hi7rmWB_uzlp4rxR4';

add_action(
	'wp_head',
	function () {
		?>
<meta name="google-site-verification" content="<?php echo esc_attr( KANZAKI_GSC_VERIFICATION ); ?>" />
<!-- Google tag (gtag.js) -->
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', '<?php echo esc_js( KANZAKI_GA4_ID ); ?>');
  (function () {
    var loaded = false;
    var events = ['scroll', 'pointerdown', 'keydown', 'touchstart'];
    function load() {
      if (loaded) { return; }
      loaded = true;
      events.forEach(function (name) { window.removeEventListener(name, load); });
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=<?php echo esc_js( KANZAKI_GA4_ID ); ?>';
      document.head.appendChild(s);
    }
    events.forEach(function (name) { window.addEventListener(name, load, { passive: true, once: true }); });
    window.addEventListener('load', function () { window.setTimeout(load, 6000); });
  })();
</script>
		<?php
	},
	1
);
