// 操作ログ（owner 専用）の型と表示用の変換。API: back/src/auditLog/index.ts

/** GET /api/admin/audit-logs の一件（新しい順） */
export type AuditLog = {
	id: string;
	created_at: string;
	user_id: string | null;
	/** 操作した時点の名前。ログインしていない人や自動処理は null */
	user_name: string | null;
	user_role: string | null;
	action: string;
	detail: string | null;
	method: string;
	path: string;
	status: number;
	ip: string | null;
	request_id: string | null;
};

/** GET /api/admin/audit-logs/users の一件（削除済みの人も含む） */
export type AuditLogUser = { id: string; name: string };

/** 結果での絞り込み（空文字はすべて） */
export type AuditResultFilter = "" | "success" | "failure";

/** メールアドレスを知っていれば本人でなくても試せる操作 */
const UNVERIFIED_PATHS = ["/api/admin/login", "/api/admin/account-recover"];

/**
 * 誰の操作かの表示。ログイン・復活の失敗は本人とは限らないので、
 * 操作した人ではなく「どのアカウントへの試行か」として出す
 */
export const auditActorLabel = (log: AuditLog) => {
	if (log.method === "SYSTEM") return "自動処理";
	if (!log.user_name) return "ログインしていない人";
	if (UNVERIFIED_PATHS.includes(log.path) && log.status >= 400)
		return `${log.user_name}さんのアカウント宛て`;
	return log.user_name;
};
