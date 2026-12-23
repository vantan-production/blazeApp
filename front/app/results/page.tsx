import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { AchievementCarousel } from "@/components/results/AchievementCarousel";
import {
	getAchievements,
	getLastMatch,
	getMajorResults,
	getMatchPhotos,
	getMediaItems,
	getRecentResults,
} from "@/components/results/api";
import { type MatchResult, teamGoal } from "@/components/results/data";
import { EmptyNote } from "@/components/results/EmptyNote";
import { MajorResults } from "@/components/results/MajorResults";
import { MatchResultCard } from "@/components/results/MatchResultCard";
import { MediaList } from "@/components/results/MediaList";
import { RecentResults } from "@/components/results/RecentResults";
import { ResultSection } from "@/components/results/ResultSection";
import { StaggeredGallery } from "@/components/results/StaggeredGallery";
import { PageTitle } from "@/components/ui/PageTitle";
import { routes } from "@/lib/routes";

export const metadata: Metadata = {
	title: "実績・試合結果 | 西尾ブレイズ",
};

/** 過去1年の件数が少なく、1年より前の結果で補われているか（見出しを実際の中身に合わせるため） */
function hasOlderThanOneYear(results: MatchResult[]): boolean {
	const today = new Intl.DateTimeFormat("sv-SE", {
		timeZone: "Asia/Tokyo",
	}).format(new Date());
	const [year, month, day] = today.split("-");
	// 2月29日の1年前は2月28日にする（back/src/matchResult/recent.ts と同じ数え方）
	const sinceDay = month === "02" && day === "29" ? "28" : day;
	const oneYearAgo = `${Number(year) - 1}-${month}-${sinceDay}`;
	return results.some((result) => result.dateTime < oneYearAgo);
}

/** 実績・試合結果ページ（ベース: Figma 実績・試合結果 1030:334） */
export default async function ResultsPage() {
	// 互いに依存しないので並列に取得する
	const [
		majorResults,
		lastMatch,
		recentResults,
		achievements,
		matchPhotos,
		mediaItems,
	] = await Promise.all([
		getMajorResults(),
		getLastMatch(),
		getRecentResults(),
		getAchievements(),
		getMatchPhotos(),
		getMediaItems(),
	]);

	return (
		<PageShell>
			<main className="flex w-full flex-col items-center">
				<PageTitle>実績・試合結果</PageTitle>
				<div className="flex w-full flex-col px-[clamp(16px,5.97vw,24px)]">
					{/* 全国・東海はチームの大きな実績なので一番上に大きく出す。1件も無ければ見出しごと出さない */}
					{majorResults.length > 0 && (
						<ResultSection title="全国大会・東海大会の実績">
							<MajorResults items={majorResults} />
						</ResultSection>
					)}
					{/* 試合結果の一覧へのリンクは下の「過去1年の実績」に出す。そちらが出ないときだけ、ここに出す */}
					<ResultSection
						title="前回の試合結果"
						moreHref={
							lastMatch && recentResults.length === 0
								? routes.resultsMatches
								: undefined
						}
					>
						{lastMatch ? (
							<MatchResultCard match={lastMatch} />
						) : (
							<EmptyNote>試合結果は準備中です</EmptyNote>
						)}
					</ResultSection>
					{recentResults.length > 0 && (
						<ResultSection
							title={
								hasOlderThanOneYear(recentResults)
									? "最近の実績"
									: "過去1年の実績"
							}
							moreHref={routes.resultsMatches}
						>
							<RecentResults items={recentResults} />
						</ResultSection>
					)}
					<ResultSection title="チーム目標">
						<div className="relative w-full rounded-[20px] bg-brand-yellow px-6 py-8 text-brand-blue">
							<span
								aria-hidden
								className="absolute top-2 left-4 font-savate text-[56px] leading-none text-brand-red"
							>
								“
							</span>
							<p className="text-center text-[clamp(18px,5.5vw,22px)] leading-[1.6] font-bold tracking-[1px] text-balance">
								{teamGoal}
							</p>
							<span
								aria-hidden
								className="absolute right-4 bottom-[-12px] font-savate text-[56px] leading-none text-brand-red"
							>
								”
							</span>
						</div>
					</ResultSection>
					{/* 空のときは遷移先にも何も無いので「もっと見る」を出さない */}
					<ResultSection
						title="写真で見る実績"
						moreHref={
							achievements.length > 0 ? routes.resultsAchievements : undefined
						}
					>
						{achievements.length > 0 ? (
							<AchievementCarousel items={achievements} />
						) : (
							<EmptyNote>実績は準備中です</EmptyNote>
						)}
					</ResultSection>
					<ResultSection
						title="試合風景"
						moreHref={
							matchPhotos.length > 0 ? routes.resultsMatchPhotos : undefined
						}
					>
						{matchPhotos.length > 0 ? (
							<StaggeredGallery photos={matchPhotos} />
						) : (
							<EmptyNote>試合風景は準備中です</EmptyNote>
						)}
					</ResultSection>
					<ResultSection
						title="メディア情報"
						moreHref={mediaItems.length > 0 ? routes.resultsMedia : undefined}
					>
						{mediaItems.length > 0 ? (
							<MediaList items={mediaItems} />
						) : (
							<EmptyNote>メディア情報は準備中です</EmptyNote>
						)}
					</ResultSection>
				</div>
			</main>
		</PageShell>
	);
}
