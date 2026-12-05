import cloudflare from "@astrojs/cloudflare";
import react from "@astrojs/react";
import { d1, r2 } from "@emdash-cms/cloudflare";
import { defineConfig } from "astro/config";
import emdash from "emdash/astro";

export default defineConfig({
	output: "server",
	adapter: cloudflare(),
	// 日本語だけのサイト。未設定だと本文の言語が en で保存される（emdash issue #4301）
	i18n: {
		defaultLocale: "ja",
		locales: ["ja"],
	},
	image: {
		layout: "constrained",
		responsiveStyles: true,
		// srcset の候補幅。作品画像は最大1600pxなので、それを超える拡大版は作らない
		// （既定だと 3200px まで並び、Cloudflare Images の変換回数を無駄に使う）
		breakpoints: [320, 480, 640, 800, 1024, 1280, 1600],
	},
	integrations: [
		react(),
		emdash({
			database: d1({ binding: "DB", session: "auto", coalesce: true }),
			storage: r2({ binding: "MEDIA" }),
		}),
	],
	devToolbar: { enabled: false },
});
