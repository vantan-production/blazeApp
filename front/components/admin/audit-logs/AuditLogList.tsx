"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { UsersTag } from "@/components/admin/users/UsersPageLayout";
import { toErrorMessage } from "@/lib/admin/api";
import {
	type AuditLog,
	type AuditLogUser,
	type AuditResultFilter,
	auditActorLabel,
} from "@/lib/admin/auditLogs";
import { formatDateTime, requestAdminJson } from "@/lib/admin/users";
import { PUBLIC_API_BASE_URL } from "@/lib/apiClient";

const EXPORT_DAYS = [7, 30, 365] as const;

const selectClass =
	"h-8 rounded-full bg-brand-white px-3 text-[14px] leading-[22px] tracking-[1px] text-brand-blue shadow-[0px_2px_4px_rgba(0,0,0,0.25)]";

/**
 * 操作ログの一覧（owner 専用）。GET /api/admin/audit-logs。
 * back が新しい順に10件ずつ返すので、「もっと見る」で後ろに足していく
 */
export function AuditLogList() {
	const userSelectId = useId();
	const resultSelectId = useId();
	const [logs, setLogs] = useState<AuditLog[]>([]);
	const [users, setUsers] = useState<AuditLogUser[]>([]);
	const [userId, setUserId] = useState("");
	const [result, setResult] = useState<AuditResultFilter>("");
	const [page, setPage] = useState(1);
	const [totalPages, setTotalPages] = useState(1);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	// 最後に送ったリクエストの番号。絞り込みを変える前の応答が後から届いても混ざらないようにする
	const latestRequest = useRef(0);

	const fetchPage = useCallback(
		(nextPage: number) => {
			latestRequest.current += 1;
			const requestNumber = latestRequest.current;
			const isCurrent = () => requestNumber === latestRequest.current;
			const params = new URLSearchParams({ page: String(nextPage) });
			if (userId) params.set("userId", userId);
			if (result) params.set("result", result);
			return requestAdminJson<AuditLog[]>(`/api/admin/audit-logs?${params}`)
				.then((res) => {
					if (!isCurrent()) return;
					setLogs((prev) => {
						if (nextPage === 1) return res.data;
						// 見ている間に新しい記録が増えるとページがずれるので、表示済みのものは除く
						const shown = new Set(prev.map((log) => log.id));
						return [...prev, ...res.data.filter((log) => !shown.has(log.id))];
					});
					setPage(nextPage);
					setTotalPages(res.pagination?.totalPages ?? 1);
					setError(null);
				})
				.catch((err) => {
					if (isCurrent())
						setError(toErrorMessage(err, "操作ログの取得に失敗しました。"));
				})
				.finally(() => {
					if (isCurrent()) setLoading(false);
				});
		},
		[userId, result],
	);

	useEffect(() => {
		fetchPage(1);
		return () => {
			latestRequest.current += 1;
		};
	}, [fetchPage]);

	// 絞り込みの選択肢。取れなくても一覧は見られるので、失敗しても何も出さない
	useEffect(() => {
		let current = true;
		requestAdminJson<AuditLogUser[]>("/api/admin/audit-logs/users")
			.then((res) => {
				if (current) setUsers(res.data);
			})
			.catch(() => {});
		return () => {
			current = false;
		};
	}, []);

	return (
		<div className="flex w-full flex-col gap-6">
			<div className="flex flex-col gap-2 text-[12px] leading-[20px] tracking-[0.5px]">
				<p className="font-medium">
					CSVでダウンロード（
					{users.find((user) => user.id === userId)?.name ?? "全員"}の記録）
				</p>
				<div className="flex flex-wrap gap-4">
					{EXPORT_DAYS.map((days) => (
						<a
							key={days}
							href={`${PUBLIC_API_BASE_URL}/api/admin/audit-logs/export?days=${days}${userId ? `&userId=${userId}` : ""}`}
							className="text-[14px] leading-[22px] underline transition-opacity hover:opacity-80"
						>
							{days === 365 ? "1年分" : `${days}日分`}
						</a>
					))}
				</div>
			</div>
			<div className="flex flex-wrap gap-2">
				<label htmlFor={userSelectId} className="sr-only">
					操作した人
				</label>
				<select
					id={userSelectId}
					value={userId}
					onChange={(event) => {
						setLoading(true);
						setUserId(event.target.value);
					}}
					className={selectClass}
				>
					<option value="">全員</option>
					{users.map((user) => (
						<option key={user.id} value={user.id}>
							{user.name}
						</option>
					))}
				</select>
				<label htmlFor={resultSelectId} className="sr-only">
					結果
				</label>
				<select
					id={resultSelectId}
					value={result}
					onChange={(event) => {
						setLoading(true);
						setResult(event.target.value as AuditResultFilter);
					}}
					className={selectClass}
				>
					<option value="">すべての結果</option>
					<option value="success">成功のみ</option>
					<option value="failure">失敗のみ</option>
				</select>
			</div>
			{!error && !loading && logs.length === 0 && (
				<p className="text-[14px]">操作ログはありません。</p>
			)}
			<ul className="flex w-full flex-col gap-4">
				{logs.map((log) => (
					<li
						key={log.id}
						className="flex flex-col gap-1 after:mt-2 after:h-px after:w-full after:bg-white/60"
					>
						<div className="flex flex-wrap items-center gap-2">
							<p className="text-[14px] leading-[22px] font-medium tracking-[1px] break-all">
								{log.action}
							</p>
							{log.status >= 400 && <UsersTag>失敗</UsersTag>}
						</div>
						{log.detail && (
							<p className="text-[12px] leading-[18px] tracking-[0.5px] break-all">
								{log.detail}
							</p>
						)}
						<p className="text-[12px] leading-[18px] tracking-[0.5px] break-all opacity-80">
							{formatDateTime(log.created_at)}・{auditActorLabel(log)}
							{log.ip && `・${log.ip}`}
						</p>
					</li>
				))}
			</ul>
			{error && <p className="text-[14px]">{error}</p>}
			{loading && <p className="text-[14px]">読み込み中…</p>}
			{!loading && page < totalPages && (
				<button
					type="button"
					onClick={() => {
						setLoading(true);
						fetchPage(page + 1);
					}}
					className="text-[14px] leading-[22px] tracking-[1px] underline"
				>
					もっと見る
				</button>
			)}
		</div>
	);
}
