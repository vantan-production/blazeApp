// 操作ログ（誰が・いつ・何をしたか）
//
// ■ CloudWatch のログ（monitoring.ts）との違い
// monitoring.ts は開発者向けで、障害や攻撃の検知に使う。こちらはオーナー向けで、
// 「誰がこの投稿を消したのか」「誰がロールを変えたのか」を管理画面で確認するために DB に残す。
// requestId が共通なので、開発者は CloudWatch のログと突き合わせられる。
//
// ■ 記録するもの
// 変更を伴う操作（GET 以外）はすべて、成功も失敗も記録する。GET は、個人情報の閲覧と
// ファイルの持ち出しだけを記録する（すべて残すと、肝心の操作が埋もれるため）。
//
// ■ 記録しないもの
// パスワード・トークン・入力された本文・問い合わせや体験申し込みをした人の名前やメールアドレス。
// リクエストの中身は見ず、ハンドラが setAuditDetail() で渡したものだけを載せる。

import type { Context, MiddlewareHandler } from "hono";
import { matchedRoutes } from "hono/route";
import { db } from "../db/index.js";
import { auditLogs } from "../db/schema.js";
import { clientIp, logAppError } from "./monitoring.js";

type AuditUser = { id: string; name: string; role: string };

/** 「メソッド ルート」→ 画面に出す操作名。ルートを足したらここにも足す（auditLog.test.ts が漏れを検出する） */
export const AUDIT_ACTIONS: Record<string, string> = {
  // ログイン・アカウント
  "POST /api/admin/login": "ログイン",
  "POST /api/admin/logout": "ログアウト",
  "POST /api/admin/register": "アカウントを登録",
  "DELETE /api/admin/account-delete": "自分のアカウントを削除",
  "POST /api/admin/account-recover": "自分のアカウントを復活",
  "POST /api/admin/forgot-password": "パスワード再設定メールを依頼",
  "POST /api/admin/reset-password": "パスワードを再設定",
  "PATCH /api/notification-settings": "通知設定を変更",
  // ユーザー管理
  "PATCH /api/admin/users/:userId/role": "ロールを変更",
  "POST /api/admin/users/:userId/delete-request": "アカウントの削除を依頼",
  "POST /api/admin/delete-requests/:requestId/approve": "削除依頼を承認",
  "DELETE /api/admin/delete-requests/:requestId": "削除依頼を取り消し・却下",
  "POST /api/admin/users/:userId/restore": "アカウントを元に戻す",
  "POST /api/admin/invitations": "招待を発行",
  "POST /api/admin/invitations/:id/resend": "招待を再送",
  "DELETE /api/admin/invitations/:id": "招待を取り消し",
  "GET /api/admin/audit-logs/export": "操作ログをダウンロード",
  // 問い合わせ・体験
  "POST /api/inquiry": "問い合わせを送信",
  "GET /api/inquiry": "問い合わせ一覧を閲覧",
  "GET /api/inquiry/:id": "問い合わせを閲覧",
  "PATCH /api/inquiry/:id/status": "問い合わせの対応状況を変更",
  "POST /api/inquiry/:id/reply": "問い合わせに返信",
  "POST /api/inquiry/:id/reply/:reply_id/mail": "問い合わせの返信メールを再送",
  "DELETE /api/inquiry/:id/reply/:reply_id": "問い合わせの返信を削除",
  "POST /api/developer-contact": "開発担当に質問を送信",
  "POST /api/trial-application": "体験を申し込み",
  "GET /api/trial-application": "体験申し込み一覧を閲覧",
  "GET /api/trial-application/:id": "体験申し込みを閲覧",
  "POST /api/trial-notices": "体験申込者へメールを送信",
  // 公開サイトの投稿
  "POST /api/news-post": "お知らせを投稿",
  "PATCH /api/news-post/:id": "お知らせを編集",
  "DELETE /api/news-post/:id": "お知らせを削除",
  "POST /api/media": "メディア情報を投稿",
  "PATCH /api/media/:id": "メディア情報を編集",
  "DELETE /api/media/:id": "メディア情報を削除",
  "POST /api/achievement": "実績を投稿",
  "PATCH /api/achievement/:id": "実績を編集",
  "DELETE /api/achievement/:id": "実績を削除",
  "POST /api/match-results": "試合結果を投稿",
  "PATCH /api/match-results/:id": "試合結果を編集",
  "DELETE /api/match-results/:id": "試合結果を削除",
  "POST /api/match-results/:id/images/:kind": "試合結果の画像を登録",
  "DELETE /api/match-results/:id/images/:kind": "試合結果の画像を削除",
  "POST /api/gameImg": "試合風景を投稿",
  "PATCH /api/gameImg/:id/:imageId": "試合風景の画像を差し替え",
  "DELETE /api/gameImg/:id": "試合風景を削除",
  "PATCH /api/gameImg/images/:imageId/consent": "画像の掲載同意を変更",
  "POST /api/gameImg/images/:imageId/mosaic": "画像にモザイクをかける",
  "DELETE /api/gameImg/images/:imageId/mosaic": "画像のモザイクを外す",
  // 関係者エリア
  "POST /api/notices": "関係者向けお知らせを投稿",
  "PATCH /api/notices/:id": "関係者向けお知らせを編集",
  "DELETE /api/notices/:id": "関係者向けお知らせを削除",
  "POST /api/notices/:id/read": "関係者向けお知らせを既読にする",
  "POST /api/surveys": "アンケートを作成",
  "PATCH /api/surveys/:id": "アンケートを編集",
  "DELETE /api/surveys/:id": "アンケートを削除",
  "POST /api/surveys/:id/responses": "アンケートに回答",
  "POST /api/documents": "資料を追加",
  "PATCH /api/documents/:id": "資料を編集",
  "DELETE /api/documents/:id": "資料を削除",
  "GET /api/documents/:id/download": "資料をダウンロード",
  "GET /api/members/gallery/:imageId/download": "原本の写真をダウンロード",
  "POST /api/submissions": "投稿を申請",
  "PATCH /api/submissions/:id/approve": "投稿申請を承認",
  "PATCH /api/submissions/:id/reject": "投稿申請を却下",
  "POST /api/consent-requests": "写真の取り下げを依頼",
  "PATCH /api/consent-requests/:id": "写真の取り下げ依頼に対応",
};

/** ログインしていなくても使える操作。これ以外は、ログインしていない人のリクエストを記録しない */
const PUBLIC_ACTIONS = new Set([
  "POST /api/admin/login",
  "POST /api/admin/register",
  "POST /api/admin/account-recover",
  "POST /api/admin/forgot-password",
  "POST /api/admin/reset-password",
  "POST /api/inquiry",
  "POST /api/trial-application",
]);

/**
 * 誰でも送れるフォーム。入力エラーはレートリミットに数えられず（skipFailedRequests）何度でも送れるので、
 * 成功したものだけを記録する
 */
const PUBLIC_FORMS = new Set(["POST /api/inquiry", "POST /api/trial-application"]);

/** 記録の書き込みを待つ上限。DBが詰まっていても、利用者への応答をこれ以上は遅らせない */
const WRITE_WAIT_MS = 2000;

/**
 * 認証ミドルウェアを通らない操作（ログインなど）で、どのアカウントの話かを記録に残す。
 * ログイン・復活の失敗では「狙われたアカウント」を指す（本人が操作したとは限らない）
 */
export const setAuditUser = (c: Context, user: AuditUser | undefined): void => {
  if (user) c.set("auditUser", { id: user.id, name: user.name, role: user.role });
};

/** 「誰に対して」「何に変えたか」などの補足を残す。お客さまの個人情報は渡さないこと */
export const setAuditDetail = (c: Context, detail: string): void => {
  c.set("auditDetail", detail.slice(0, 300));
};

/**
 * 操作ログを記録するミドルウェア。ハンドラごとに書かず1箇所で記録するので、APIを足しても漏れない。
 * csrf の内側に置く（CSRF拒否は monitoring.ts の csrf_rejected で数える）。
 */
export const auditLog = (): MiddlewareHandler => async (c, next) => {
  await next();

  // HEAD と OPTIONS は操作ではない
  const method = c.req.method;
  if (method === "HEAD" || method === "OPTIONS") return;

  // 一致したルートのうち、ミドルウェア（ALL）を除いたもの。無ければ存在しないパスなので記録しない
  // （脆弱性スキャンでテーブルが埋まるのを防ぐ。件数は monitoring.ts の probe で数えている）
  const route = matchedRoutes(c).find((r) => r.method === method && r.path.startsWith("/api/"));
  if (!route) return;

  const key = `${method} ${route.path}`;
  const action = AUDIT_ACTIONS[key];
  if (method === "GET" && !action) return;

  const status = c.res.status;
  const user = (c.get("user") ?? c.get("auditUser")) as AuditUser | undefined;
  // ログインしていない人が大量に送っても増え続けないようにする（monitoring.ts の rate_limited などで数えている）
  if (status === 429 || (!user && !PUBLIC_ACTIONS.has(key))) return;
  if (status >= 400 && PUBLIC_FORMS.has(key)) return;

  const write = db
    .insert(auditLogs)
    .values({
      user_id: user?.id,
      user_name: user?.name,
      user_role: user?.role,
      action: action ?? key.slice(0, 100),
      detail: c.get("auditDetail") as string | undefined,
      method,
      // クエリ文字列は含まない
      path: c.req.path.slice(0, 300),
      status,
      ip: clientIp(c).slice(0, 64),
      request_id: c.get("requestId") as string | undefined,
    })
    .then(
      () => {},
      // 操作自体は済んでいるので、記録の失敗で利用者にエラーを返さない。CloudWatch 側に残して気づけるようにする
      (e: unknown) =>
        logAppError("auditLog.insert", e, {
          requestId: c.get("requestId"),
          userId: user?.id,
          method,
          path: c.req.path,
          status,
        }),
    );

  // 上限を過ぎても書き込みは裏で続く（失敗すれば上の logAppError に残る）
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    write,
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, WRITE_WAIT_MS);
    }),
  ]);
  clearTimeout(timer);
};
