import { DeveloperContactForm } from "@/components/admin/DeveloperContactForm";
import { MembersPageLayout } from "@/components/members/MembersPageLayout";
import { memberRoutes } from "@/lib/members/routes";

export const metadata = {
	title: "開発担当に質問する | 西尾ブレイズ 関係者ページ",
};

/** 開発担当への質問（関係者）。使い方ガイドから開く */
export default function MembersDeveloperContactPage() {
	return (
		<MembersPageLayout title="開発担当に質問" backHref={memberRoutes.guide}>
			<DeveloperContactForm />
		</MembersPageLayout>
	);
}
