"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminActionDialog } from "@/components/admin/AdminActionDialog";
import { toErrorMessage } from "@/lib/admin/api";
import {
	ADMIN_ROLE_LABELS,
	type DeletedUser,
	deletedByLabel,
	formatDateTime,
	requestAdminJson,
} from "@/lib/admin/users";
import { useToastStore } from "@/lib/store/useToastStore";
import { UsersPillButton, UsersTag } from "./UsersPageLayout";

/**
 * 削除済みアカウントの一覧と復元（owner 専用）。
 * GET /api/admin/deleted-users, POST /api/admin/users/:userId/restore
 */
export function DeletedUserList() {
	const showToast = useToastStore((state) => state.showToast);
	const [users, setUsers] = useState<DeletedUser[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [target, setTarget] = useState<DeletedUser | null>(null);
	const [handling, setHandling] = useState(false);

	useEffect(() => {
		let current = true;
		requestAdminJson<DeletedUser[]>("/api/admin/deleted-users")
			.then((res) => {
				if (current) setUsers(res.data);
			})
			.catch((err) => {
				if (current)
					setError(
						toErrorMessage(err, "削除済みアカウントの取得に失敗しました。"),
					);
			})
			.finally(() => {
				if (current) setLoading(false);
			});
		return () => {
			current = false;
		};
	}, []);

	const restore = async () => {
		if (!target) return;
		setHandling(true);
		try {
			const res = await requestAdminJson(
				`/api/admin/users/${target.id}/restore`,
				"POST",
			);
			showToast(res.message ?? "アカウントを元に戻しました。");
			setUsers((prev) => prev.filter((user) => user.id !== target.id));
		} catch (err) {
			showToast(
				toErrorMessage(err, "アカウントを元に戻せませんでした。"),
				"error",
			);
		} finally {
			setHandling(false);
			setTarget(null);
		}
	};

	const closeDialog = useCallback(() => setTarget(null), []);

	return (
		<div className="flex w-full flex-col items-center gap-[30px]">
			{error && <p className="text-[14px]">{error}</p>}
			{!error && !loading && users.length === 0 && (
				<p className="text-[14px]">削除済みのアカウントはありません。</p>
			)}
			{loading && <p className="text-[14px]">読み込み中…</p>}
			<ul className="flex w-full flex-col gap-[30px]">
				{users.map((user) => (
					<li
						key={user.id}
						className="flex flex-col gap-1 after:mt-2 after:h-px after:w-full after:bg-white"
					>
						<div className="flex flex-wrap items-center gap-2">
							<p className="text-[16px] leading-[22px] font-medium tracking-[1px] break-all">
								{user.name}
							</p>
							<UsersTag>{ADMIN_ROLE_LABELS[user.role]}</UsersTag>
						</div>
						<p className="text-[12px] leading-[18px] tracking-[0.5px] break-all opacity-90">
							{user.email}
						</p>
						<p className="text-[12px] leading-[18px] tracking-[0.5px] break-all opacity-80">
							削除: {formatDateTime(user.deleted_at)}・削除した人:{" "}
							{deletedByLabel(user)}
						</p>
						<p className="text-[12px] leading-[18px] tracking-[0.5px] opacity-80">
							元に戻せる期限: {formatDateTime(user.expires_at)}
						</p>
						<div className="mt-2">
							<UsersPillButton onClick={() => setTarget(user)}>
								元に戻す
							</UsersPillButton>
						</div>
					</li>
				))}
			</ul>
			<AdminActionDialog
				open={target !== null}
				title={`${target?.name ?? ""}さんのアカウントを元に戻しますか？`}
				description={`「${target ? ADMIN_ROLE_LABELS[target.role] : ""}」として、今までのメールアドレスとパスワードでログインできるようになります。`}
				confirmLabel="元に戻す"
				onConfirm={restore}
				onCancel={closeDialog}
				pending={handling}
			/>
		</div>
	);
}
