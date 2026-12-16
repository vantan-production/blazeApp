/** 管理画面（SPのみ）のルート定義。公開サイトの lib/routes.ts とは分けて管理する。 */
export const adminRoutes = {
	top: "/admin",
	login: "/admin/login",
	// 招待メールのリンク（?token=...）から開く想定
	register: "/admin/register",
	news: "/admin/news",
	newsNew: "/admin/news/new",
	media: "/admin/media",
	mediaNew: "/admin/media/new",
	achievements: "/admin/achievements",
	achievementsNew: "/admin/achievements/new",
	game: "/admin/game",
	gameNew: "/admin/game/new",
	// 関係者（member）から届いた試合風景の掲載取り下げ依頼
	gameConsentRequests: "/admin/game/consent-requests",
	inquiry: "/admin/inquiry",
	// 自分のアカウント（プロフィール・通知設定・ログアウト・削除）
	account: "/admin/account",
	// 以下はログインしていなくても開ける画面
	forgotPassword: "/admin/forgot-password",
	// パスワード再設定メールのリンク（?token=...）から開く。パスは back/src/utils/mail.ts の buildPasswordResetEmail と合わせる
	resetPassword: "/admin/reset-password",
	// 削除から30日以内のアカウントを元に戻す
	accountRecover: "/admin/account-recover",
	// 体験申込者への連絡メール（送信履歴一覧・新規送信）
	trialNotices: "/admin/trial-notices",
	trialNoticesNew: "/admin/trial-notices/new",
	// 体験申し込みの一覧（詳細は adminTrialApplicationDetailPath）
	trialApplications: "/admin/trial-applications",

	// owner 専用: ユーザー管理・招待・アカウント削除依頼の承認
	users: "/admin/users",
	invitations: "/admin/invitations",
	deleteRequests: "/admin/delete-requests",
	deletedUsers: "/admin/deleted-users",
	// owner 専用: 誰が・いつ・何をしたかの記録
	auditLogs: "/admin/audit-logs",

	// 関係者向けの資料庫（規約・年間スケジュールなどの配布ファイル）
	documents: "/admin/documents",
	documentsNew: "/admin/documents/new",

	// 関係者（member）から届いた投稿申請の承認
	submissions: "/admin/submissions",

	// 公開サイト「前回の試合結果」に出す試合結果（大会名・成績・スコア）
	matchResults: "/admin/match-results",
	matchResultsNew: "/admin/match-results/new",

	// 管理画面の使い方（すぐ始められる「かんたんガイド」と、画面ごとの「くわしい説明」）
	guide: "/admin/guide",
	guideDetails: "/admin/guide/details",
	// サイトの不具合・使い方を開発担当にだけ送るフォーム
	developerContact: "/admin/developer-contact",
} as const;

/** 使い方ガイド「詳しい説明」の各項目ページのパス */
export const guideTopicPath = (id: string) => `/admin/guide/details/${id}`;

/** 問い合わせ詳細のパス */
export const adminInquiryDetailPath = (id: string) =>
	`${adminRoutes.inquiry}/${id}`;

/** 関係者ページ（member 向け。front/members の memberRoutes.top と同じ） */
export const membersTopPath = "/members";

/** ログイン後の行き先。member は関係者ページ、admin / owner は管理画面TOP */
export const homePathForRole = (role: string) =>
	role === "member" ? membersTopPath : adminRoutes.top;

/** ニュース詳細のパス */
export const adminNewsDetailPath = (id: string) => `${adminRoutes.news}/${id}`;

/** ニュースの編集のパス（詳細画面の「編集する」から開く） */
export const adminNewsEditPath = (id: string) =>
	`${adminNewsDetailPath(id)}/edit`;

/** 実績詳細のパス */
export const adminAchievementDetailPath = (id: string) =>
	`${adminRoutes.achievements}/${id}`;

/** 実績の編集のパス */
export const adminAchievementEditPath = (id: string) =>
	`${adminAchievementDetailPath(id)}/edit`;

/** メディア情報詳細のパス */
export const adminMediaDetailPath = (id: string) =>
	`${adminRoutes.media}/${id}`;

/** メディア情報の編集のパス */
export const adminMediaEditPath = (id: string) =>
	`${adminMediaDetailPath(id)}/edit`;

/** 試合結果の編集（削除もここから）のパス */
export const adminMatchResultEditPath = (id: string) =>
	`${adminRoutes.matchResults}/${id}`;

/** 試合風景詳細のパス */
export const adminGameDetailPath = (id: string) => `${adminRoutes.game}/${id}`;

/** 試合風景の画像1枚のモザイク編集のパス */
export const adminGameMosaicPath = (id: string, imageId: string) =>
	`${adminGameDetailPath(id)}/images/${imageId}/mosaic`;

/** 体験申し込み詳細のパス（URL には申し込みIDだけを載せ、名前などの個人情報は載せない） */
export const adminTrialApplicationDetailPath = (id: string) =>
	`${adminRoutes.trialApplications}/${id}`;

/** 体験申込者への連絡メール（送信履歴）詳細のパス */
export const adminTrialNoticeDetailPath = (id: string) =>
	`${adminRoutes.trialNotices}/${id}`;

/** 関係者向けお知らせ（管理側）の一覧・新規作成 */
export const adminNoticeRoutes = {
	list: "/admin/notices",
	new: "/admin/notices/new",
} as const;

/** 関係者向けお知らせの詳細（既読状況・削除）のパス */
export const adminNoticeDetailPath = (id: string) =>
	`${adminNoticeRoutes.list}/${id}`;

/** 関係者向けお知らせの編集のパス */
export const adminNoticeEditPath = (id: string) =>
	`${adminNoticeDetailPath(id)}/edit`;

/** アンケート・出欠確認（管理側）の一覧・新規作成 */
export const adminSurveyRoutes = {
	list: "/admin/surveys",
	new: "/admin/surveys/new",
} as const;

/** アンケートの詳細（集計結果・未回答者・削除）のパス */
export const adminSurveyDetailPath = (id: string) =>
	`${adminSurveyRoutes.list}/${id}`;

/** アンケートの編集のパス */
export const adminSurveyEditPath = (id: string) =>
	`${adminSurveyDetailPath(id)}/edit`;
