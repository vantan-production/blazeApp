import path from "node:path";
import type { NextConfig } from "next";

// 画像の最適化を許可するS3バケット名（backと同じ AWS_S3_BUCKET）。ビルド時に読まれるため、
// Vercel等のビルド環境にも設定が必要。未設定ならS3画像は最適化対象にしない
const s3Bucket = process.env.AWS_S3_BUCKET;
const isDev = process.env.NODE_ENV === "development";

// 確認用サイト（dev）専用。back が HTTP しか受け付けないため、https の画面からは直接つなげない。
// 設定すると /api/* をこのサイト経由で back に渡す。ビルド時に読まれる（deploy.yml が dev のときだけ渡す）
const apiProxyTarget = process.env.API_PROXY_TARGET?.replace(/\/+$/, "");

const nextConfig: NextConfig = {
	// ホームディレクトリ直下に無関係なpackage-lock.jsonがあり、Turbopackがそれを
	// ワークスペースルートと誤認識してビルドが不安定になるため明示的に固定する。
	turbopack: {
		root: path.join(__dirname),
	},
	// 開発サーバーを localhost 以外のホスト名（Tailscale 経由のスマホ確認など）で開くときに許可するホスト。
	// カンマ区切りで ALLOWED_DEV_ORIGINS に渡す。開発時のみ有効で、本番ビルドには影響しない
	allowedDevOrigins:
		process.env.ALLOWED_DEV_ORIGINS?.split(",").filter(Boolean),
	images: {
		// backが返す画像はS3の署名付きURL（https://<bucket>.s3.ap-northeast-1.amazonaws.com/...?X-Amz-...）。
		// next/image で最適化するにはホストを許可する必要がある。
		// 署名のクエリは毎回変わるため search は指定せず、クエリ付きURLをそのまま通す
		// 他人のバケットの画像まで最適化させないよう、ホストはアプリのバケットに限定する
		remotePatterns: [
			...(s3Bucket
				? [
						{
							protocol: "https" as const,
							hostname: `${s3Bucket}.s3.ap-northeast-1.amazonaws.com`,
							pathname: "/**",
						},
					]
				: []),
			// 開発時はbackがローカルのS3互換ストレージ（http://<bucket>.localhost:<port>/...）のURLを返す
			...(isDev
				? [
						{
							protocol: "http" as const,
							hostname: "*.localhost",
							pathname: "/**",
						},
					]
				: []),
		],
		// ローカルホストの画像を最適化するのに必要（Next.js 16から既定で拒否）。本番では許可しない
		dangerouslyAllowLocalIP: isDev,
	},
	// 公開サイトの「ニュース」を「お知らせ」に改名したため、旧URL（ブックマーク・共有済みのリンク）を移す
	async redirects() {
		return [
			{ source: "/news", destination: "/notice", permanent: true },
			{ source: "/news/:id", destination: "/notice/:id", permanent: true },
		];
	},
	async rewrites() {
		if (!apiProxyTarget) return [];
		return [
			{ source: "/api/:path*", destination: `${apiProxyTarget}/api/:path*` },
		];
	},
	// サーバー側の通信は back に直接つなぐ（サイトのURLは Vercel の保護で弾かれるため）。
	// lib/apiClient.ts がサーバー側だけで読む
	env: apiProxyTarget ? { API_INTERNAL_BASE_URL: apiProxyTarget } : {},
	experimental: {
		// app/unauthorized.tsx（401ページ）を unauthorized() で表示するために必要
		authInterrupts: true,
	},
};

export default nextConfig;
