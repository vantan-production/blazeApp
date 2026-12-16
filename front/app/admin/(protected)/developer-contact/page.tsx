import { AdminPageLayout } from "@/components/admin/AdminPageLayout";
import { DeveloperContactForm } from "@/components/admin/DeveloperContactForm";
import { adminRoutes } from "@/lib/admin/routes";

export const metadata = {
	title: "開発担当に質問する | 西尾ブレイズ 管理画面",
};

/** 開発担当への質問（オーナー・投稿担当）。使い方ガイドから開く */
export default function AdminDeveloperContactPage() {
	return (
		<AdminPageLayout title="開発担当に質問" backHref={adminRoutes.guide}>
			<DeveloperContactForm />
		</AdminPageLayout>
	);
}
