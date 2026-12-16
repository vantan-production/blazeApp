import { redirect } from "next/navigation";
import { AuditLogList } from "@/components/admin/audit-logs/AuditLogList";
import {
	UsersNote,
	UsersPageLayout,
} from "@/components/admin/users/UsersPageLayout";
import { adminRoutes } from "@/lib/admin/routes";
import { getCurrentUser } from "@/lib/auth";

export const metadata = {
	title: "操作ログ | 西尾ブレイズ 管理画面",
};

/** 操作ログ（owner 専用。デザイン未作成）。渡し先の考え方は docs/log-handling.md と合わせる */
export default async function AdminAuditLogsPage() {
	const user = await getCurrentUser();
	if (user?.role !== "owner") {
		redirect(adminRoutes.top);
	}

	return (
		<UsersPageLayout title="操作ログ" backHref={adminRoutes.top}>
			<UsersNote>
				<p className="font-medium">いつ見る？誰に渡す？</p>
				<ul className="list-disc pl-4">
					<li>
						ふだんは見なくて大丈夫です。「投稿が消えた」「身に覚えのない変更がある」ときに確認してください。
					</li>
					<li>
						不具合や不正アクセスが疑われるときだけ、必要な日数分のCSVをサイトの開発・保守の担当者に渡してください。
					</li>
					<li>
						名前とIPアドレスが含まれます。それ以外の人には渡さず、グループチャットなどにも貼らないでください。
					</li>
					<li>記録は1年で自動的に消えます。</li>
				</ul>
			</UsersNote>
			<AuditLogList />
		</UsersPageLayout>
	);
}
