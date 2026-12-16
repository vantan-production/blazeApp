/** 関係者ページ（member 以上・SPのみ）のルート定義。管理画面の lib/admin/routes.ts とは分けて管理する。 */
export const memberRoutes = {
	top: "/members",
	notices: "/members/notices",
	surveys: "/members/surveys",
	gallery: "/members/gallery",
	documents: "/members/documents",
	submissions: "/members/submissions",
	// 関係者ページの使い方
	guide: "/members/guide",
	// サイトの不具合・使い方を開発担当にだけ送るフォーム
	developerContact: "/members/developer-contact",
} as const;

/** お知らせ詳細のパス */
export const memberNoticeDetailPath = (id: string) =>
	`${memberRoutes.notices}/${id}`;

/** アンケート回答のパス */
export const memberSurveyDetailPath = (id: string) =>
	`${memberRoutes.surveys}/${id}`;
