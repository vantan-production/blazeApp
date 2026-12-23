import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/layout/PageShell";
import { getMatchResultById } from "@/components/results/api";
import { LastResultCard } from "@/components/results/LastResultCard";
import { BackLink } from "@/components/ui/BackLink";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { routes } from "@/lib/routes";

type Props = {
	params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { id } = await params;
	const result = await getMatchResultById(id);
	return {
		title: result
			? `${result.tournamentName} | 西尾ブレイズ`
			: "試合結果 | 西尾ブレイズ",
	};
}

/** 試合結果の詳細。スコアに加えて、トーナメント表と予選の試合表の画像を見られる */
export default async function MatchResultDetailPage({ params }: Props) {
	const { id } = await params;
	const result = await getMatchResultById(id);
	if (!result) notFound();

	const { bracketImage, prelimImage, hasTables: _hasTables, ...match } = result;
	return (
		<PageShell>
			<main className="flex flex-col gap-10 px-[clamp(16px,5.97vw,24px)] pt-5 pb-10">
				<div className="flex flex-col gap-6">
					<BackLink fallbackHref={routes.results}>戻る</BackLink>
					<h1 className="sr-only">{result.tournamentName}の結果</h1>
					<LastResultCard {...match} />
				</div>
				{bracketImage && (
					<TableImage
						title="トーナメント表"
						src={bracketImage}
						alt={`${result.tournamentName}のトーナメント表`}
					/>
				)}
				{prelimImage && (
					<TableImage
						title="予選の試合表"
						src={prelimImage}
						alt={`${result.tournamentName}の予選の試合表`}
					/>
				)}
			</main>
		</PageShell>
	);
}

function TableImage({
	title,
	src,
	alt,
}: {
	title: string;
	src: string;
	alt: string;
}) {
	return (
		<section className="flex w-full flex-col items-center gap-5">
			<SectionHeading>{title}</SectionHeading>
			{/* 表の文字は小さいので、押すと画像だけを開いて指で拡大できるようにする */}
			<a
				href={src}
				target="_blank"
				rel="noreferrer"
				className="flex w-full flex-col items-center gap-2 transition-opacity hover:opacity-90"
			>
				{/* biome-ignore lint/performance/noImgElement: 縦横比が分からず、細かい文字を読めるよう縮小せずに出すため next/image を使わない */}
				<img
					src={src}
					alt={alt}
					className="w-full rounded-[12px] bg-brand-white"
				/>
				<span className="text-[13px] leading-[20px] underline underline-offset-4">
					画像を押すと大きく見られます
				</span>
			</a>
		</section>
	);
}
