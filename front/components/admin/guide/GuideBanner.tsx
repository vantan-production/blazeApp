import Link from "next/link";
import { adminRoutes } from "@/lib/admin/routes";

/**
 * 管理画面TOP・関係者ページTOPの一番上に出す「使い方ガイド」への入口。
 * はじめて使う人が迷わないよう、メニューより目立つ黄色の大きなカードにしている
 */
export function GuideBanner({
	href = adminRoutes.guide,
}: {
	/** 行き先（関係者ページから使うときに変える） */
	href?: string;
}) {
	return (
		<Link
			href={href}
			className="flex w-full items-center justify-between gap-3 rounded-[20px] bg-brand-yellow px-4 py-4 text-brand-black shadow-[0px_2px_6px_rgba(0,0,0,0.3)] transition-opacity hover:opacity-90"
		>
			<span className="flex items-center gap-3">
				<span
					aria-hidden
					className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-blue text-[24px] font-bold text-brand-white"
				>
					?
				</span>
				<span className="flex flex-col gap-1">
					<span className="text-[22px] leading-[26px] font-bold tracking-[1px]">
						使い方ガイド
					</span>
					<span className="text-[14px] leading-[20px]">
						初めての方はこちらから。
						<br />
						操作の手順を確認できます
					</span>
				</span>
			</span>
			<svg
				aria-hidden="true"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth={2.5}
				strokeLinecap="round"
				strokeLinejoin="round"
				className="size-6 shrink-0"
			>
				<path d="M9 6l6 6-6 6" />
			</svg>
		</Link>
	);
}
