# KANZAKI Portfolio — EmDash 版

[kanzaki-web.com](https://kanzaki-web.com/)（WordPress ブロックテーマ製）と同じデザイン・同じ中身を、Cloudflare の CMS **[EmDash](https://github.com/emdash-cms/emdash)**（Astro ベース・1.7.0）で組み直したもの。

- 正本は WordPress 版。こちらは全ページ `noindex`、canonical は WordPress 版の同じページを指す
- お問い合わせフォームとアクセス計測は WordPress 版に一本化（こちらは WordPress 版のフォームへ案内するだけ）
- 公開先は Cloudflare Workers（D1・R2・Images）

## WordPress 版との対応

デザインの正本はリポジトリ直下の `scss/`。WordPress 版と**同じ SCSS ファイル**を `src/styles/style.scss` から読み込む。WordPress のブロックが挟む包み要素との橋渡し（`scss/pages/_wp-bridge.scss`）と Contact Form 7 用の `components/_form.scss` だけは読まない。

| WordPress 版 | EmDash 版 |
| --- | --- |
| CPT `works`＋ACF（`kanzaki_*` メタ） | コレクション `works`（`seed/seed.json` で定義） |
| 本文＝ブロックエディターの group＋独自クラス | 本文＝`blocks` フィールド。独自ブロック型7種（節見出し・本文・図版・バリエーション・仕様表・事例・ギャラリー項目） |
| `menu_order` | `sort_order`（整数） |
| 標準カテゴリー（デザイン／コーディング） | タクソノミー `category`（同じスラッグ） |
| `inc/hero-works.php`（FVのサムネを流す） | `src/components/sections/Hero.astro` |
| `inc/card-tags.php`＋`block-bindings.php` | `src/components/WorkCard.astro` |
| `inc/works-query.php`・`adjacent-works.php` | `src/lib/works.ts` |
| `inc/work-buttons.php`・`pager-thumbs.php`・`view-transition.php` | `src/pages/works/[slug].astro` |
| `inc/title-breaks.php` | `src/lib/titleBreaks.ts` |
| `inc/seo.php` | `src/layouts/Base.astro`（`EmDashHead` に渡す） |
| `patterns/*.php` | `src/components/sections/*.astro` |
| `js/main.js` | 同じファイルをそのまま読む（`Base.astro` の `<script>`） |

本文を WordPress の取り込み機能（WXR）で入れなかったのは、取り込み時にブロックの className が落ち、group も展開されて `p-work__section` などの構造が残らないため。代わりに `scripts/build-seed.mjs` が WordPress 版の公開 REST（読み取りのみ）から作品12件を読み、描画済み HTML を独自ブロック型の並びに組み直して `seed/seed.json` を書き出す。保存は平らなブロックの並び（EmDash のブロックは入れ子にできない）で、表示時に `src/lib/workBody.ts` が節ごと・横並びごとにまとめ直す。

## コマンド

```bash
npm install
npm run dev                    # http://localhost:4321/ ・管理画面 /_emdash/admin
node scripts/build-seed.mjs    # WordPress 版から seed/seed.json を作り直す
npm run build                  # 本番ビルド
npm run deploy                 # Cloudflare Workers へ公開（要 wrangler login）
```

### ローカルで作品データを入れる・入れ直す

seed はビルドに取り込まれ、DB が空のときの最初のアクセスでスキーマ（型）だけが入る。作品の中身は、管理画面のセットアップで入る（開発中は下の省略用URLでも入る）。

```bash
npx astro dev stop
rm -rf .wrangler/state         # ローカルの D1・R2 を消す（手元の試作データだけ）
npm run dev
open "http://localhost:4321/_emdash/api/setup/dev-bypass?redirect=/"
```

### 本番の DB マイグレーション（公開のたびに確認）

本番では DB の表の作成・変更（マイグレーション）を手元の CLI から流す。Worker に任せると、最初のアクセスの裏で流れ始め、返事の後の処理の上限（約30秒）で途中で切れて鍵だけが残る（2026-12-05 に実際に起きた）。

```bash
export CLOUDFLARE_ACCOUNT_ID=26395984ff30b9aa9185acec9c40c57e
export CLOUDFLARE_API_TOKEN="$(npx wrangler auth token | tail -1)"
npx emdash migrate --status --wrangler-config wrangler.jsonc   # 状態を見る
npx emdash migrate --wrangler-config wrangler.jsonc \
  --expected-target-fingerprint=<--status に出る Target fingerprint>
```

鍵が残っとる場合は `--status` に出る id を `--take-over-lock=<id>` で渡す。EmDash を更新したら、公開の直後にこれを流す。

### 本番に作品データを入れる

初回の公開後、`/_emdash/admin` のセットアップ（サイト名・メール・パスキー）で「How do you want to start?」に **Sample content**（初期値）を選ぶと、`seed/seed.json` の作品12件が画像ごと入る。**最初にセットアップを済ませた人が管理者になる**ので、公開したらすぐに行う。
