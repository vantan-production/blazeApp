import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { summarizeSets } from "@/lib/matchSets";
import { matchResultDetailPath } from "@/lib/routes";
import { tournamentLevelLabel } from "@/lib/tournamentLevel";
import type { MatchResult } from "./data";

type Props = {
	items: MatchResult[];
};

const outcomeLabel = { win: "勝ち", lose: "負け", draw: "引き分け" } as const;

/** 試合日の新しい順に、日付・大会名・成績を1行ずつ並べた表。行を押すと詳細が開く */
export function RecentResults({ items }: Props) {
	return (
		<ul className="flex w-full flex-col divide-y divide-brand-blue/15 overflow-hidden rounded-[20px] bg-brand-white text-brand-blue">
			{items.map((item) => (
				<li key={item.id}>
					<Link
						href={matchResultDetailPath(item.id)}
						className="flex items-center gap-2 py-3 pr-2 pl-4 transition-colors hover:bg-brand-blue/5"
					>
						<div className="flex min-w-0 flex-1 flex-col gap-1">
							<div className="flex flex-wrap items-center gap-2">
								<time
									dateTime={item.dateTime}
									className="text-[13px] leading-[20px] tabular-nums"
								>
									{item.date}
								</time>
								{item.tournamentLevel !== "other" && (
									<span className="rounded-full bg-brand-red px-2 py-[3px] text-[11px] leading-none font-bold text-brand-white">
										{tournamentLevelLabel[item.tournamentLevel]}
									</span>
								)}
							</div>
							<p className="text-[15px] leading-[22px] font-bold [overflow-wrap:anywhere] [word-break:auto-phrase]">
								{item.tournamentName}
							</p>
							<ResultLine item={item} />
						</div>
						<ChevronRight aria-hidden className="size-5 shrink-0" />
					</Link>
				</li>
			))}
		</ul>
	);
}

/** 成績があれば成績、無ければ載せている試合のスコア。どちらも無ければ何も出さない */
function ResultLine({ item }: { item: MatchResult }) {
	if (item.tournamentResult) {
		return (
			<p className="text-[18px] leading-[26px] font-black text-brand-red [overflow-wrap:anywhere]">
				{item.tournamentResult}
			</p>
		);
	}
	if (item.opponentTeam === undefined || item.sets.length === 0) return null;
	const { outcome, ourScore, opponentScore } = summarizeSets(item.sets);
	return (
		<p className="text-[14px] leading-[22px] [overflow-wrap:anywhere]">
			{ourScore}-{opponentScore} {outcomeLabel[outcome]}（対 {item.opponentTeam}
			）
		</p>
	);
}
