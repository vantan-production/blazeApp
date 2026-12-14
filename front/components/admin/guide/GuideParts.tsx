import Link from "next/link";
import type { GuideTopic } from "./guideData";

/**
 * 使い方ガイドの部品。
 * スマホでも追いやすいよう、文字は大きめ・行間広め・番号は丸で目立たせる
 */

/** 白い角丸の囲み */
export function GuideCard({
	children,
	className = "",
	id,
}: {
	children: React.ReactNode;
	className?: string;
	id?: string;
}) {
	return (
		<section
			id={id}
			className={`flex w-full scroll-mt-6 flex-col gap-4 rounded-[20px] bg-brand-white px-5 py-6 text-brand-black ${className}`}
		>
			{children}
		</section>
	);
}

/** 番号付きの手順 */
export function GuideSteps({ steps }: { steps: string[] }) {
	return (
		<ol className="flex flex-col gap-4">
			{steps.map((step, i) => (
				<li key={step} className="flex gap-3">
					<span
						aria-hidden
						className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-blue text-[17px] font-bold text-brand-white"
					>
						{i + 1}
					</span>
					<span className="pt-[3px] text-[17px] leading-[28px]">{step}</span>
				</li>
			))}
		</ol>
	);
}

/** 気をつけること（黄色い囲み） */
export function GuideNotes({
	notes,
	title = "注意点・補足",
}: {
	notes: string[];
	title?: string;
}) {
	return (
		<div className="flex flex-col gap-2 rounded-[12px] border-2 border-brand-yellow bg-brand-yellow/20 px-4 py-4">
			<p className="text-[16px] leading-[24px] font-bold">{title}</p>
			<ul className="flex list-disc flex-col gap-2 pl-5">
				{notes.map((note) => (
					<li key={note} className="text-[16px] leading-[26px]">
						{note}
					</li>
				))}
			</ul>
		</div>
	);
}

/** 画面へ移る大きなボタン */
export function GuideLinkButton({
	href,
	children,
	variant = "blue",
}: {
	href: string;
	children: React.ReactNode;
	variant?: "blue" | "yellow";
}) {
	const color =
		variant === "yellow"
			? "bg-brand-yellow text-brand-black"
			: "bg-brand-blue text-brand-white";
	return (
		<Link
			href={href}
			className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-[12px] px-4 py-3 text-center text-[18px] leading-[24px] font-bold shadow-[0px_2px_4px_rgba(0,0,0,0.25)] transition-opacity hover:opacity-85 ${color}`}
		>
			{children}
			<svg
				aria-hidden="true"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth={2.5}
				strokeLinecap="round"
				strokeLinejoin="round"
				className="size-5 shrink-0"
			>
				<path d="M9 6l6 6-6 6" />
			</svg>
		</Link>
	);
}

/** 1つの操作の説明（できること → 手順 → 注意点 → 画面を開く） */
export function GuideTopicCard({ topic }: { topic: GuideTopic }) {
	return (
		<GuideCard id={topic.id}>
			<div className="flex flex-col gap-2">
				<h3 className="text-[21px] leading-[30px] font-bold">{topic.title}</h3>
				{topic.menus.length > 0 && (
					<p className="text-[15px] leading-[22px] text-brand-blue">
						メニュー：{topic.menus.map((m) => `「${m}」`).join("")}
					</p>
				)}
			</div>
			<p className="text-[17px] leading-[28px]">{topic.summary}</p>
			<div className="flex flex-col gap-3">
				<p className="text-[16px] leading-[24px] font-bold text-brand-blue">
					手順
				</p>
				<GuideSteps steps={topic.steps} />
			</div>
			{topic.notes && topic.notes.length > 0 && (
				<GuideNotes notes={topic.notes} />
			)}
			{topic.href && (
				<GuideLinkButton href={topic.href}>この画面を開く</GuideLinkButton>
			)}
		</GuideCard>
	);
}

/** よくある質問。質問だけを並べ、押すと答えが開く（プルダウン形式） */
export function GuideFaq({
	title,
	items,
}: {
	title: string;
	items: { q: string; a: string }[];
}) {
	return (
		<section className="flex w-full flex-col gap-2 rounded-[16px] bg-brand-white px-4 py-4 text-brand-black">
			<h2 className="text-[17px] leading-[24px] font-bold">{title}</h2>
			<div className="flex flex-col">
				{items.map((item) => (
					<details
						key={item.q}
						className="group border-brand-blue/15 border-b last:border-b-0"
					>
						<summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 py-2 text-[15px] leading-[22px] [&::-webkit-details-marker]:hidden">
							<span>
								<span className="mr-1 font-bold text-brand-blue">Q.</span>
								{item.q}
							</span>
							<span
								aria-hidden
								className="shrink-0 text-brand-blue transition-transform group-open:rotate-180"
							>
								▾
							</span>
						</summary>
						<p className="pb-3 pl-6 text-[15px] leading-[24px]">{item.a}</p>
					</details>
				))}
			</div>
		</section>
	);
}
