import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPageLayout } from "@/components/admin/AdminPageLayout";
import { GuideTopicCard } from "@/components/admin/guide/GuideParts";
import {
	findGuideTopic,
	guideGroups,
} from "@/components/admin/guide/guideData";
import { adminRoutes, guideTopicPath } from "@/lib/admin/routes";
import { getCurrentUser } from "@/lib/auth";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { id } = await params;
	const topic = guideGroups
		.flatMap((g) => g.topics)
		// オーナー専用の項目名を、開けない人のタブに出さない
		.find((t) => t.id === id && !t.ownerOnly);
	return {
		title: `${topic?.title ?? "詳しい説明"} | 西尾ブレイズ 管理画面`,
	};
}

/** 詳しい説明の1項目ページ。目次から選んだ項目だけを表示し、前後の項目へも移動できる */
export default async function AdminGuideTopicPage({ params }: Props) {
	const { id } = await params;
	const user = await getCurrentUser();
	const found = findGuideTopic(id, user?.role === "owner");
	if (!found) notFound();

	const { group, topic, prev, next } = found;

	return (
		<AdminPageLayout title="詳しい説明" backHref={adminRoutes.guideDetails}>
			<div className="-mt-4 flex w-full flex-col gap-4">
				<div className="flex flex-col gap-2 px-1">
					<p className="border-brand-yellow border-l-4 pl-3 text-[16px] leading-[24px] font-bold text-brand-white">
						{group.title}
					</p>
					{group.lead && (
						<p className="text-[15px] leading-[24px] text-brand-white/90">
							{group.lead}
						</p>
					)}
				</div>

				<GuideTopicCard topic={topic} />

				<nav
					aria-label="前後の項目"
					className="grid grid-cols-2 gap-3 text-[15px] leading-[22px]"
				>
					{prev ? (
						<Link
							href={guideTopicPath(prev.id)}
							className="flex flex-col gap-1 rounded-[12px] bg-brand-white/10 px-3 py-3 text-brand-white"
						>
							<span className="text-[13px] opacity-80">‹ 前の項目</span>
							{prev.title}
						</Link>
					) : (
						<span />
					)}
					{next ? (
						<Link
							href={guideTopicPath(next.id)}
							className="flex flex-col items-end gap-1 rounded-[12px] bg-brand-white/10 px-3 py-3 text-right text-brand-white"
						>
							<span className="text-[13px] opacity-80">次の項目 ›</span>
							{next.title}
						</Link>
					) : (
						<span />
					)}
				</nav>

				<Link
					href={adminRoutes.guideDetails}
					className="self-center px-1 py-2 text-[15px] leading-[22px] text-brand-white underline underline-offset-4"
				>
					目次に戻る
				</Link>
			</div>
		</AdminPageLayout>
	);
}
