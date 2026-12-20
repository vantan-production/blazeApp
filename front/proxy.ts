import { type NextRequest, NextResponse } from "next/server";

// 見本専用サイトには back が無くログインできないため、管理画面などはトップへ戻す
export function proxy(request: NextRequest) {
	return NextResponse.redirect(new URL("/", request.url));
}

export const config = {
	matcher: [
		"/admin/:path*",
		"/members/:path*",
		"/login/:path*",
		"/register/:path*",
	],
};
