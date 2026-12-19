import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { matchResultDetailPath } from "@/lib/routes";
import { tournamentLevelLabel } from "@/lib/tournamentLevel";
import type { MatchResult } from "./data";
import { LaurelBranch } from "./LaurelBranch";

type Props = {
	items: MatchResult[];
};

/** 月桂樹を添える成績。「予選リーグ敗退」などに勝者の印が付かないよう、入賞だけにする */
const podiumPattern = /^(準?優勝|第?[3３三]位)$/;

const laurelClass =
	"h-[clamp(64px,21vw,100px)] w-auto shrink-0 text-brand-red min-[480px]:h-[92px]";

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
	const isPodium = podiumPattern.test(result);
	// PCでは幅に対する文字の割合が同じでも大きく見えすぎるので、スマホより広い画面では一回り小さくする
	// 「準優勝」など短い成績は特大で、「予選リーグ敗退」など長い成績は折り返しすぎない大きさにする
	// 入賞は左右に月桂樹が入るぶん、折り返さずに収まる大きさにする
	const size = isPodium
		? "whitespace-nowrap text-[clamp(52px,17vw,80px)] min-[480px]:text-[52px]"
		: result.length <= 4
			? "text-[clamp(56px,19vw,84px)] min-[480px]:text-[52px]"
			: result.length <= 7
				? "text-[clamp(34px,11vw,48px)] min-[480px]:text-[34px]"
				: "text-[clamp(24px,7.5vw,32px)] min-[480px]:text-[24px]";
	return (
		<Link
			href={matchResultDetailPath(item.id)}
			className="relative flex w-full flex-col items-center gap-4 overflow-hidden rounded-[20px] bg-brand-yellow px-4 pt-6 pb-5 min-[480px]:gap-3 min-[480px]:pt-5 min-[480px]:pb-4 text-center text-brand-blue shadow-[0_8px_0_0_var(--brand-red)] transition-opacity hover:opacity-90"
		>
			{/* 成績の後ろから広がる光の筋。端にいくほど薄くする */}
			<span
				aria-hidden
				className="absolute inset-0 bg-[repeating-conic-gradient(from_0deg_at_50%_42%,rgb(255_255_255/0.55)_0deg_7.5deg,transparent_7.5deg_15deg)] [mask-image:radial-gradient(circle_at_50%_42%,black_15%,transparent_75%)]"
			/>
			<span className="relative rounded-full bg-brand-red px-6 py-2 text-[clamp(18px,5.5vw,22px)] leading-none font-black tracking-[4px] min-[480px]:px-5 min-[480px]:py-1.5 min-[480px]:text-[16px] text-brand-white">
				{tournamentLevelLabel[item.tournamentLevel]}
			</span>
			<div className="relative flex w-full items-center justify-center gap-1">
				{isPodium && <LaurelBranch className={laurelClass} />}
				<p
					className={`leading-[1.1] font-black tracking-[2px] [overflow-wrap:anywhere] ${size}`}
				>
					{result}
				</p>
				{isPodium && <LaurelBranch flip className={laurelClass} />}
			</div>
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
			className="flex w-full items-center gap-3 rounded-[16px] border-l-[8px] border-brand-yellow bg-brand-white py-4 pr-2 pl-3 text-brand-blue transition-opacity hover:opacity-90"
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
