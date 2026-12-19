import { redirect } from "next/navigation";
import { DeletedUserList } from "@/components/admin/users/DeletedUserList";
import {
	UsersNote,
	UsersPageLayout,
} from "@/components/admin/users/UsersPageLayout";
import { adminRoutes } from "@/lib/admin/routes";
import { getCurrentUser } from "@/lib/auth";

export const metadata = {
	title: "削除済みアカウント | 西尾ブレイズ 管理画面",
};

/** 削除済みアカウントの確認と復元（owner 専用。デザイン未作成） */
export default async function AdminDeletedUsersPage() {
	const user = await getCurrentUser();
	if (user?.role !== "owner") {
		redirect(adminRoutes.top);
	}

	return (
		<UsersPageLayout title="削除済みアカウント" backHref={adminRoutes.users}>
			<UsersNote>
				<ul className="list-disc pl-4">
					<li>削除してから30日以内のアカウントを元に戻せます。</li>
					<li>30日を過ぎると完全に消え、元に戻せません。</li>
					<li>
						元に戻すと、本人は今までのメールアドレスとパスワードでログインできます。
					</li>
				</ul>
			</UsersNote>
			<DeletedUserList />
		</UsersPageLayout>
	);
}
