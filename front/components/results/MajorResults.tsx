import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { matchResultDetailPath } from "@/lib/routes";
import { tournamentLevelLabel } from "@/lib/tournamentLevel";
import type { MatchResult } from "./data";
import { TrophyLineArt } from "./TrophyLineArt";

type Props = {
	items: MatchResult[];
};

/** 成績が未入力でも、出場したこと自体が実績なので「出場」と出す */
const resultText = (item: MatchResult) => item.tournamentResult ?? "出場";

/**
 * 全国大会・東海大会の実績。先頭の1件は成績を画面幅いっぱいの大きさで見せ、残りは一回り小さく並べる。
 * 各カードは詳細（トーナメント表など）へのリンク
 */
export function MajorResults({ items }: Props) {
	const [first, ...rest] = items;
	if (!first) return null;
	return (
		<ul className="flex w-full flex-col gap-4">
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
		result.length <= 4
			? "text-[clamp(56px,19vw,84px)] min-[480px]:text-[52px]"
			: result.length <= 7
				? "text-[clamp(34px,11vw,48px)] min-[480px]:text-[34px]"
				: "text-[clamp(24px,7.5vw,32px)] min-[480px]:text-[24px]";
	return (
		<Link
			href={matchResultDetailPath(item.id)}
			className="relative isolate flex w-full flex-col items-center gap-4 overflow-hidden rounded-[20px] bg-brand-yellow px-4 pt-6 pb-5 min-[480px]:gap-3 min-[480px]:pt-5 min-[480px]:pb-4 text-center text-brand-blue transition-opacity hover:opacity-90"
		>
			{/* 線の色はカードの黄色を少し濃くした色。貼った絵ではなく地模様に見えるよう、大きく敷いて端を切る */}
			<TrophyLineArt className="absolute -top-3 -right-14 -z-10 h-[340px] w-auto text-[color-mix(in_srgb,var(--brand-yellow),var(--brand-black)_11%)] min-[480px]:-right-12 min-[480px]:h-[330px]" />
			<span className="rounded-full bg-brand-red px-6 py-2 text-[clamp(18px,5.5vw,22px)] leading-none font-black tracking-[4px] min-[480px]:px-5 min-[480px]:py-1.5 min-[480px]:text-[16px] text-brand-white">
				{tournamentLevelLabel[item.tournamentLevel]}
			</span>
			<p
				className={`relative leading-[1.1] font-black tracking-[2px] [overflow-wrap:anywhere] ${size}`}
			>
				{result}
			</p>
			<div className="relative flex flex-col gap-1">
				<p className="text-[clamp(14px,4.3vw,17px)] leading-[1.5] min-[480px]:text-[15px] font-bold [overflow-wrap:anywhere] [word-break:auto-phrase]">
					{item.tournamentName}
				</p>
				<time
					dateTime={item.dateTime}
					className="text-[13px] leading-[20px] font-bold tabular-nums"
				>
					{item.date}
				</time>
			</div>
			<MoreLabel hasTables={item.hasTables} />
		</Link>
	);
}

function CompactCard({ item }: { item: MatchResult }) {
	return (
		<Link
			href={matchResultDetailPath(item.id)}
			className="flex w-full items-center gap-3 rounded-[16px] bg-brand-white py-4 pr-3 pl-5 text-brand-blue transition-opacity hover:opacity-90"
		>
			<div className="flex min-w-0 flex-1 flex-col gap-1">
				<span className="self-start rounded-full bg-brand-red px-3 py-1 text-[12px] leading-none font-bold tracking-[2px] text-brand-white">
					{tournamentLevelLabel[item.tournamentLevel]}
				</span>
				<p className="text-[clamp(24px,7.5vw,32px)] leading-[1.25] min-[480px]:text-[22px] font-black [overflow-wrap:anywhere]">
					{resultText(item)}
				</p>
				<p className="text-[13px] leading-[20px] font-bold [overflow-wrap:anywhere] [word-break:auto-phrase]">
					{item.tournamentName}
				</p>
				<time
					dateTime={item.dateTime}
					className="text-[12px] leading-[18px] tabular-nums"
				>
					{item.date}
				</time>
			</div>
			<ChevronRight aria-hidden className="size-6 shrink-0" />
		</Link>
	);
}

function MoreLabel({ hasTables }: { hasTables: boolean }) {
	return (
		<span className="relative flex items-center gap-1 text-[13px] leading-[20px] font-bold underline underline-offset-4">
			{hasTables ? "トーナメント表・試合表を見る" : "くわしく見る"}
			<ChevronRight aria-hidden className="size-4" />
		</span>
	);
}
