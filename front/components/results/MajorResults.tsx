import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { matchResultDetailPath } from "@/lib/routes";
import { tournamentLevelLabel } from "@/lib/tournamentLevel";
import type { MatchResult } from "./data";

type Props = {
	items: MatchResult[];
};

/** 成績が未入力でも、出場したこと自体が実績なので「出場」と出す */
const resultText = (item: MatchResult) => item.tournamentResult ?? "出場";

/**
 * 全国大会・東海大会の実績。先頭の1件は成績を画面幅いっぱいの大きさで見せ、残りは一回り小さく並べる。
 * 枠やイラストは使わず、線と文字の大きさだけで見せる。
 * 各カードは詳細（トーナメント表など）へのリンク
 */
export function MajorResults({ items }: Props) {
	const [first, ...rest] = items;
	if (!first) return null;
	return (
		<ul className="flex w-full flex-col">
			<li>
				<FeaturedCard item={first} />
			</li>
			{rest.map((item) => (
				<li key={item.id}>
					<CompactCard item={item} />
				</li>
			))}
		</ul>
	);
}

function FeaturedCard({ item }: { item: MatchResult }) {
	const result = resultText(item);
	// PCでは幅に対する文字の割合が同じでも大きく見えすぎるので、スマホより広い画面では一回り小さくする
	// 「準優勝」など短い成績は特大で、「予選リーグ敗退」など長い成績は折り返しすぎない大きさにする
	const size =
		result.length <= 3
			? "text-[clamp(72px,25vw,112px)] min-[480px]:text-[72px]"
			: result.length <= 4
				? "text-[clamp(56px,20vw,88px)] min-[480px]:text-[60px]"
				: result.length <= 7
					? "text-[clamp(34px,11.5vw,52px)] min-[480px]:text-[40px]"
					: "text-[clamp(26px,8vw,36px)] min-[480px]:text-[28px]";
	return (
		<Link
			href={matchResultDetailPath(item.id)}
			className="flex w-full flex-col border-y border-t-[3px] border-t-brand-yellow border-b-brand-white/25 py-5 text-brand-white transition-opacity hover:opacity-80"
		>
			<MetaRow item={item} />
			<p
				className={`mt-3 mb-4 leading-[1.1] font-black [overflow-wrap:anywhere] ${size}`}
			>
				{result}
			</p>
			<p className="text-[16px] leading-[1.5] font-bold [overflow-wrap:anywhere] [word-break:auto-phrase]">
				{item.tournamentName}
			</p>
			<span className="mt-3 flex items-center gap-1 text-[13px] leading-[20px] text-brand-white/80">
				{item.hasTables ? "トーナメント表・試合表を見る" : "くわしく見る"}
				<ChevronRight aria-hidden className="size-4" />
			</span>
		</Link>
	);
}

function CompactCard({ item }: { item: MatchResult }) {
	return (
		<Link
			href={matchResultDetailPath(item.id)}
			className="flex w-full flex-col gap-1 border-b border-brand-white/25 py-4 text-brand-white transition-opacity hover:opacity-80"
		>
			<MetaRow item={item} />
			<div className="flex items-center gap-3">
				<p className="min-w-0 flex-1 text-[clamp(24px,7.5vw,32px)] leading-[1.3] min-[480px]:text-[26px] font-black [overflow-wrap:anywhere]">
					{resultText(item)}
				</p>
				<ChevronRight
					aria-hidden
					className="-mr-1 size-5 shrink-0 opacity-60"
				/>
			</div>
			<p className="text-[13px] leading-[20px] [overflow-wrap:anywhere] [word-break:auto-phrase]">
				{item.tournamentName}
			</p>
		</Link>
	);
}

/** 左に大会の区分、右に日付 */
function MetaRow({ item }: { item: MatchResult }) {
	return (
		<div className="flex items-baseline justify-between gap-3 text-[13px] leading-[20px]">
			<span className="font-bold tracking-[2px] text-brand-yellow">
				{tournamentLevelLabel[item.tournamentLevel]}
			</span>
			<time dateTime={item.dateTime} className="tabular-nums">
				{item.date}
			</time>
		</div>
	);
}
