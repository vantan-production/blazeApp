"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { adminRoutes } from "@/lib/admin/routes";
import { memberRoutes } from "@/lib/members/routes";

/** 数えるのは公開ページだけ。ログインや招待・関係者向けの画面は送らない */
const excludedPrefixes = [
	adminRoutes.top,
	memberRoutes.top,
	"/login",
	"/register",
];

/** 送る前にURLを整える。招待やパスワード再設定のトークンなどが混ざらないよう「?」以降と「#」以降は落とす */
function beforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
	const { origin, pathname } = new URL(event.url);
	if (
		excludedPrefixes.some(
			(prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
		)
	) {
		return null;
	}
	return { ...event, url: `${origin}${pathname}` };
}

/** どのページが何回見られたかを数える（Vercel Web Analytics）。Cookieは使わない */
export function SiteAnalytics() {
	return <Analytics beforeSend={beforeSend} />;
}
