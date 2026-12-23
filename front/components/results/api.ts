import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { API_BASE_URL } from "@/lib/apiClient";
import {
	MATCH_PHOTOS_CACHE_TAG,
	MATCH_RESULTS_CACHE_TAG,
} from "@/lib/cacheTags";
import {
	fetchPaginatedList,
	PAGE_SIZE,
	type Paginated,
} from "@/lib/pagination";
import type { TournamentLevel } from "@/lib/tournamentLevel";
import type {
	Achievement,
	AchievementDetail,
	MatchPost,
	MatchResult,
	MatchResultDetail,
	MediaDetail,
	MediaItem,
	Photo,
} from "./data";

// 画像はS3の署名付きURL（有効期限1時間。back/src/db/s3.ts）で返ってくるため、
// 期限切れのURLを配らないよう再取得間隔はそれより十分短くする
const FETCH_INIT: RequestInit = { next: { revalidate: 300 } };

// 試合結果の一覧では画像の有無だけを見て、画像のURL（期限あり）は使わない。管理画面で変えたときに
// lib/admin/revalidateMatchResults.ts がこのタグでキャッシュを捨て、すぐ最新を出す
const MATCH_RESULTS_FETCH_INIT: RequestInit = {
	next: { revalidate: 300, tags: [MATCH_RESULTS_CACHE_TAG] },
};

// 管理画面で試合風景を変えたときに lib/admin/revalidateMatchPhotos.ts がこのタグでキャッシュを捨てる
const MATCH_PHOTOS_FETCH_INIT: RequestInit = {
	next: { revalidate: 300, tags: [MATCH_PHOTOS_CACHE_TAG] },
};

/** 画像が未登録の実績に出す代替画像 */
const ACHIEVEMENT_FALLBACK_IMAGE = "/images/photo-placeholder.png";

/** 試合風景セクションに並べる枚数（Figma: gallery 1145:381 は3枚） */
const MATCH_PHOTO_COUNT = 3;

type AchievementResponse = {
	id: string;
	title: string;
	body: string;
	img_url: string | null;
	created_at: string;
	/** 詳細APIだけが返す、本文に添付された画像（署名付きURL） */
	images?: { id: string; url: string }[];
};

// back の id は UUID。形式外の値を投げると back が 404 を返すが、問い合わせ自体を省く
const UUID_PATTERN =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type GameResponse = {
	id: string;
	images: { id: string; url: string }[];
	message?: string | null;
	created_at: string;
};

type MatchResultResponse = {
	id: string;
	tournament_name: string;
	tournament_result: string | null;
	// back が古いあいだ（デプロイの途中など）は無いことがある
	tournament_level?: TournamentLevel;
	bracket_img_url?: string | null;
	prelim_img_url?: string | null;
	/** 試合日（YYYY-MM-DD） */
	played_on: string;
	opponent_name: string | null;
	sets: { our_score: number; opponent_score: number }[];
};

type MediaResponse = {
	id: string;
	title: string;
	body: string;
	created_at: string;
	img_url: string | null;
	/** 詳細APIだけが返す、本文に添付された画像（署名付きURL） */
	images?: { id: string; url: string }[];
};

// 日付はサーバーのタイムゾーンに依らず日本時間で表示する（例: 2023/5/6）
const dateFormat = new Intl.DateTimeFormat("ja-JP", {
	timeZone: "Asia/Tokyo",
	year: "numeric",
	month: "numeric",
	day: "numeric",
});

function formatDate(iso: string): string {
	return dateFormat.format(new Date(iso));
}

/** 取得結果の各項目を画面用の形に変換する（ページ情報はそのまま） */
function mapItems<T, U>(
	result: Paginated<T>,
	convert: (item: T, index: number) => U,
): Paginated<U> {
	return { ...result, items: result.items.map(convert) };
}

/**
 * 実績カードの番号バッジ。一番古い実績を 01 とし、新しいほど大きくする。
 * 桁数は総件数の桁数に揃える（最低2桁。総件数が3桁なら 001 から）
 * @param indexFromNewest 全実績を新しい順に並べたときの位置（0始まり）
 */
function achievementNumber(indexFromNewest: number, total: number): string {
	const digits = Math.max(2, String(total).length);
	return String(total - indexFromNewest).padStart(digits, "0");
}

/** 実績一覧の1ページ分（GET /api/achievement。新しい順・10件ずつ） */
export async function getAchievementsPage(
	page: number,
): Promise<Paginated<Achievement>> {
	const result = await fetchPaginatedList<AchievementResponse>(
		"/api/achievement",
		{ page },
		FETCH_INIT,
	);
	// 番号はページをまたいで通しにするため、前のページまでの件数と総件数から求める
	const { page: currentPage, total } = result.pagination;
	const offset = (currentPage - 1) * PAGE_SIZE;
	return mapItems(result, (item, i) => ({
		id: item.id,
		number: achievementNumber(offset + i, total),
		imageSrc: item.img_url ?? ACHIEVEMENT_FALLBACK_IMAGE,
		title: item.title,
		date: formatDate(item.created_at),
		dateTime: item.created_at,
	}));
}

/**
 * IDを指定して実績を1件取得する（詳細ページ用）。見つからなければ undefined。
 * 画像は署名付きURL（1時間で失効）なのでキャッシュせず毎回取得し、
 * generateMetadata とページ本体からの呼び出しは cache で1回にまとめる
 */
export const getAchievementById = cache(
	async (id: string): Promise<AchievementDetail | undefined> => {
		if (!UUID_PATTERN.test(id)) return undefined;
		try {
			const res = await fetch(
				`${API_BASE_URL}/api/achievement/${encodeURIComponent(id)}`,
				{ cache: "no-store" },
			);
			if (!res.ok) return undefined;
			const { data } = (await res.json()) as { data: AchievementResponse };
			const bodyImages = (data.images ?? []).map((image) => image.url);
			const images = data.img_url ? [data.img_url, ...bodyImages] : bodyImages;
			return {
				id: data.id,
				imageSrc: data.img_url ?? ACHIEVEMENT_FALLBACK_IMAGE,
				title: data.title,
				date: formatDate(data.created_at),
				dateTime: data.created_at,
				body: data.body,
				images: images.length > 0 ? images : [ACHIEVEMENT_FALLBACK_IMAGE],
			};
		} catch (error) {
			// notFound や動的レンダリングの判定など、Next.js内部の例外は握りつぶさない
			unstable_rethrow(error);
			console.error(error);
			return undefined;
		}
	},
);

/** 実績・試合結果ページの実績セクション用（先頭ページ） */
export async function getAchievements(): Promise<Achievement[]> {
	return (await getAchievementsPage(1)).items;
}

/**
 * 試合風景の投稿一覧の1ページ分（GET /api/gameImg。新しい投稿順・10件ずつ）。
 * 未ログインでは掲載同意済み（approved）の画像だけが返るので、そのまま表示してよい
 */
export async function getMatchPostsPage(
	page: number,
): Promise<Paginated<MatchPost>> {
	const result = await fetchPaginatedList<GameResponse>(
		"/api/gameImg",
		{ page },
		MATCH_PHOTOS_FETCH_INIT,
	);
	return mapItems(result, (game) => ({
		id: game.id,
		date: formatDate(game.created_at),
		dateTime: game.created_at,
		message: game.message ?? null,
		photos: (game.images ?? []).map((image) => ({
			id: image.id,
			src: image.url,
			alt: "試合風景",
		})),
	}));
}

/** 実績・試合結果ページの試合風景セクション用。新しい投稿から写真を数枚取り出す */
export async function getMatchPhotos(): Promise<Photo[]> {
	const { items } = await getMatchPostsPage(1);
	return items.flatMap((post) => post.photos).slice(0, MATCH_PHOTO_COUNT);
}

/** メディア情報の1ページ分（GET /api/media。新しい順・10件ずつ） */
export async function getMediaPage(
	page: number,
): Promise<Paginated<MediaItem>> {
	const result = await fetchPaginatedList<MediaResponse>(
		"/api/media",
		{ page, order: "desc" },
		FETCH_INIT,
	);
	return mapItems(result, (item) => ({
		id: item.id,
		date: formatDate(item.created_at),
		dateTime: item.created_at,
		title: item.title,
		imageSrc: item.img_url ?? undefined,
	}));
}

/**
 * IDを指定してメディア情報を1件取得する（詳細ページ用）。見つからなければ undefined。
 * 画像は署名付きURL（1時間で失効）なのでキャッシュせず毎回取得し、
 * generateMetadata とページ本体からの呼び出しは cache で1回にまとめる
 */
export const getMediaById = cache(
	async (id: string): Promise<MediaDetail | undefined> => {
		if (!UUID_PATTERN.test(id)) return undefined;
		try {
			const res = await fetch(
				`${API_BASE_URL}/api/media/${encodeURIComponent(id)}`,
				{ cache: "no-store" },
			);
			if (!res.ok) return undefined;
			const { data } = (await res.json()) as { data: MediaResponse };
			const bodyImages = (data.images ?? []).map((image) => image.url);
			return {
				id: data.id,
				title: data.title,
				date: formatDate(data.created_at),
				dateTime: data.created_at,
				body: data.body,
				images: data.img_url ? [data.img_url, ...bodyImages] : bodyImages,
			};
		} catch (error) {
			// notFound や動的レンダリングの判定など、Next.js内部の例外は握りつぶさない
			unstable_rethrow(error);
			console.error(error);
			return undefined;
		}
	},
);

/** 実績・試合結果ページのメディア情報セクション用（先頭ページ） */
export async function getMediaItems(): Promise<MediaItem[]> {
	return (await getMediaPage(1)).items;
}

function toMatchResult(item: MatchResultResponse): MatchResult {
	// 試合日は日付だけなので、タイムゾーンの変換をせずにそのまま表示する
	const [y, m, d] = item.played_on.split("-").map(Number);
	return {
		id: item.id,
		tournamentName: item.tournament_name,
		tournamentResult: item.tournament_result ?? undefined,
		tournamentLevel: item.tournament_level ?? "other",
		hasTables: Boolean(item.bracket_img_url || item.prelim_img_url),
		date: `${y}/${m}/${d}`,
		dateTime: item.played_on,
		opponentTeam: item.opponent_name ?? undefined,
		sets: item.sets.map((set) => ({
			ourScore: set.our_score,
			opponentScore: set.opponent_score,
		})),
	};
}

/**
 * 試合結果の1ページ分（GET /api/match-results。試合日の新しい順・10件ずつ）
 */
export async function getMatchResultsPage(
	page: number,
): Promise<Paginated<MatchResult>> {
	const result = await fetchPaginatedList<MatchResultResponse>(
		"/api/match-results",
		{ page },
		MATCH_RESULTS_FETCH_INIT,
	);
	return mapItems(result, toMatchResult);
}

/** 前回の試合結果（試合結果の先頭1件）。まだ1件も無ければ null */
export async function getLastMatch(): Promise<MatchResult | null> {
	const { items } = await getMatchResultsPage(1);
	return items[0] ?? null;
}

/** 全国大会・東海大会の実績（全国が先。それぞれ試合日の新しい順） */
export async function getMajorResults(): Promise<MatchResult[]> {
	const fetchPage = (page: number) =>
		fetchPaginatedList<MatchResultResponse>(
			"/api/match-results",
			{ level: "major", page },
			MATCH_RESULTS_FETCH_INIT,
		);
	// 一覧ページを別に持たないため、2ページ目以降もまとめて取って全件を出す
	const first = await fetchPage(1);
	const rest = await Promise.all(
		Array.from(
			{ length: Math.max(first.pagination.totalPages - 1, 0) },
			(_, i) => fetchPage(i + 2),
		),
	);
	return (
		[first, ...rest]
			.flatMap(({ items }) => items.map(toMatchResult))
			// 絞り込みに対応していない古い back は全件を返すため、ここでも絞る
			.filter((item) => item.tournamentLevel !== "other")
	);
}

/** 過去1年の実績。件数が少ないときは、back が1年より前の結果で補って返す */
export async function getRecentResults(): Promise<MatchResult[]> {
	const result = await fetchPaginatedList<MatchResultResponse>(
		"/api/match-results",
		{ period: "recent" },
		MATCH_RESULTS_FETCH_INIT,
	);
	return mapItems(result, toMatchResult).items;
}

/**
 * IDを指定して試合結果を1件取得する（詳細ページ用）。見つからなければ undefined。
 * 通信や back の失敗は「見つからない」と区別し、例外にしてエラー画面（app/error.tsx）を出す。
 * 画像は署名付きURL（1時間で失効）なのでキャッシュせず毎回取得する
 */
export const getMatchResultById = cache(
	async (id: string): Promise<MatchResultDetail | undefined> => {
		if (!UUID_PATTERN.test(id)) return undefined;
		const res = await fetch(
			`${API_BASE_URL}/api/match-results/${encodeURIComponent(id)}`,
			{ cache: "no-store" },
		);
		if (res.status === 404) return undefined;
		if (!res.ok) {
			throw new Error(`試合結果の取得に失敗しました（${res.status}）`);
		}
		const { data } = (await res.json()) as { data: MatchResultResponse };
		return {
			...toMatchResult(data),
			bracketImage: data.bracket_img_url ?? undefined,
			prelimImage: data.prelim_img_url ?? undefined,
		};
	},
);
