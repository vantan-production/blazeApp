import { ContactLinks } from "@/components/admin/guide/ContactLinks";
import { GuideFaq, GuideTopicCard } from "@/components/admin/guide/GuideParts";
import {
	memberGuideFaqs,
	memberGuideTopics,
} from "@/components/members/guide/memberGuideData";
import { MembersPageLayout } from "@/components/members/MembersPageLayout";
import { memberRoutes } from "@/lib/members/routes";

export const metadata = {
	title: "使い方ガイド | 西尾ブレイズ 関係者ページ",
};

/** 関係者ページの使い方ガイド。項目が少ないので、目次を作らず1ページにまとめる */
export default function MembersGuidePage() {
	return (
		<MembersPageLayout title="使い方ガイド">
			<div className="-mt-4 flex w-full flex-col gap-6">
				<p className="px-1 text-[16px] leading-[26px] text-brand-white">
					関係者ページでできることをまとめています。
				</p>
				{memberGuideTopics.map((topic) => (
					<GuideTopicCard key={topic.id} topic={topic} />
				))}
				<GuideFaq title="困ったときは" items={memberGuideFaqs} />
				<ContactLinks developerContactHref={memberRoutes.developerContact} />
			</div>
		</MembersPageLayout>
	);
}
