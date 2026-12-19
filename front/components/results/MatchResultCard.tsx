import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { matchResultDetailPath } from "@/lib/routes";
import type { MatchResult } from "./data";
import { LastResultCard } from "./LastResultCard";

/** 試合結果のカード。トーナメント表・予選の試合表があるときだけ、その下に詳細へのリンクを出す */
export function MatchResultCard({
	match: { id, hasTables, ...match },
}: {
	match: MatchResult;
}) {
	return (
		<div className="flex w-full flex-col gap-5">
			<LastResultCard {...match} />
			{hasTables && (
				<Link
					href={matchResultDetailPath(id)}
					className="flex min-h-11 items-center justify-center gap-1 rounded-full border-2 border-brand-yellow px-4 text-[14px] font-bold text-brand-yellow transition-opacity hover:opacity-80"
				>
					トーナメント表・試合表を見る
					<ChevronRight aria-hidden className="size-5" />
				</Link>
			)}
		</div>
	);
}
