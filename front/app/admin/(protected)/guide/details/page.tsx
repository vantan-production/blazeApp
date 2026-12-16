import Link from "next/link";
import { AdminPageLayout } from "@/components/admin/AdminPageLayout";
import { GuideCard } from "@/components/admin/guide/GuideParts";
import { guideGroups, guideWords } from "@/components/admin/guide/guideData";
import { adminRoutes, guideTopicPath } from "@/lib/admin/routes";
import { getCurrentUser } from "@/lib/auth";

export const metadata = {
	title: "詳しい説明 | 西尾ブレイズ 管理画面",
};

/** 管理画面の使い方（詳しい版）の目次。項目を選ぶと、その項目だけのページへ移動する */
export default async function AdminGuideDetailsPage() {
	// オーナー専用の画面（ユーザー管理・操作ログ）の説明は、オーナーにだけ出す
	const user = await getCurrentUser();
	const isOwner = user?.role === "owner";

	const groups = guideGroups
		.map((group) => ({
			...group,
			topics: group.topics.filter((t) => !t.ownerOnly || isOwner),
		}))
		.filter((group) => group.topics.length > 0);

	return (
		<AdminPageLayout title="詳しい説明" backHref={adminRoutes.guide}>
			<div className="-mt-4 flex w-full flex-col gap-6">
				<GuideCard>
					<h2 className="text-[20px] leading-[28px] font-bold">目次</h2>
					<p className="text-[16px] leading-[26px]">
						知りたい項目を選ぶと、その説明のページが開きます。
					</p>
					<div className="flex flex-col gap-5">
						{groups.map((group) => (
							<div key={group.id} className="flex flex-col gap-2">
								<p className="text-[15px] leading-[22px] font-bold text-brand-blue">
									{group.title}
								</p>
								<ul className="flex flex-col gap-2">
									{group.topics.map((topic) => (
										<li key={topic.id}>
											<Link
												href={guideTopicPath(topic.id)}
												className="flex min-h-12 items-center justify-between gap-2 rounded-[10px] border border-brand-blue/30 px-3 py-2 text-[17px] leading-[24px] transition-colors hover:bg-brand-blue/5"
											>
												{topic.title}
												<span aria-hidden className="shrink-0 text-brand-blue">
													›
												</span>
											</Link>
										</li>
									))}
								</ul>
							</div>
						))}
					</div>
				</GuideCard>

				<GuideCard>
					<details className="group">
						<summary className="flex cursor-pointer list-none items-center justify-between text-[17px] leading-[24px] font-bold [&::-webkit-details-marker]:hidden">
							用語の説明
							<span
								aria-hidden
								className="text-brand-blue transition-transform group-open:rotate-180"
							>
								▾
							</span>
						</summary>
						<dl className="mt-4 flex flex-col gap-4">
							{guideWords.map((w) => (
								<div key={w.word} className="flex flex-col gap-1">
									<dt className="text-[16px] leading-[24px] font-bold text-brand-blue">
										{w.word}
									</dt>
									<dd className="text-[15px] leading-[24px]">{w.meaning}</dd>
								</div>
							))}
						</dl>
					</details>
				</GuideCard>
			</div>
		</AdminPageLayout>
	);
}
