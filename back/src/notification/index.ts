// 通知設定 API とメール通知の送信
//
// GET   /api/notification-settings — 自分の通知設定（member 以上）
// PATCH /api/notification-settings — 通知設定の変更（member 以上）
//
// inquiry_email（新しい問い合わせの通知）は admin / owner だけに送る。member の設定値は使わない。
// 設定行が無いユーザーは既定（すべて受け取る）として扱う。
// 全員分の行をあらかじめ作らずに済むよう、変更時に初めて行を作る。

import { Hono } from "hono";
import { eq, z } from "../index.js";
import { isNull, and, or, inArray } from "drizzle-orm";
import {
  db,
  admin,
  notificationSettings,
  authToken,
  sendInquiryAdminNotificationEmail,
  sendNoticeNotificationEmail,
  sendSurveyNotificationEmail,
} from "../shared/index.js";
import { requireMember } from "../db/roleGuard.js";
import type { Context } from "hono";

const app = new Hono();

const DEFAULT_SETTINGS = {
  notice_email: true,
  survey_email: true,
  inquiry_email: true,
};

const updateSchema = z
  .object({
    notice_email: z.boolean().optional(),
    survey_email: z.boolean().optional(),
    inquiry_email: z.boolean().optional(),
  })
  .refine(
    (v) =>
      v.notice_email !== undefined ||
      v.survey_email !== undefined ||
      v.inquiry_email !== undefined,
    "変更する項目を指定してください。",
  );

// GET /api/notification-settings
async function getSettings(c: Context) {
  const user = c.get("user") as { id: string };

  const rows = await db
    .select()
    .from(notificationSettings)
    .where(eq(notificationSettings.user_id, user.id));

  const row = rows[0];

  return c.json(
    {
      success: true,
      data: {
        notice_email: row?.notice_email ?? DEFAULT_SETTINGS.notice_email,
        survey_email: row?.survey_email ?? DEFAULT_SETTINGS.survey_email,
        inquiry_email: row?.inquiry_email ?? DEFAULT_SETTINGS.inquiry_email,
      },
    },
    200,
  );
}

// PATCH /api/notification-settings
async function updateSettings(c: Context) {
  const user = c.get("user") as { id: string };

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ success: false, errors: "リクエストのJSON形式が不正です" }, 400);
  }

  const result = updateSchema.safeParse(body);
  if (!result.success) {
    return c.json(
      {
        success: false,
        errors: result.error.issues.map((i) => ({
          field: i.path.join("."),
          message: i.message,
        })),
      },
      400,
    );
  }

  const next = { ...DEFAULT_SETTINGS, ...result.data };

  const saved = await db
    .insert(notificationSettings)
    .values({ user_id: user.id, ...next })
    .onConflictDoUpdate({
      target: notificationSettings.user_id,
      set: result.data,
    })
    .returning();

  return c.json(
    {
      success: true,
      message: "通知設定を更新しました。",
      data: {
        notice_email: saved[0]?.notice_email ?? next.notice_email,
        survey_email: saved[0]?.survey_email ?? next.survey_email,
        inquiry_email: saved[0]?.inquiry_email ?? next.inquiry_email,
      },
    },
    200,
  );
}

app.get("/api/notification-settings", authToken, requireMember, (c) => getSettings(c));
app.patch("/api/notification-settings", authToken, requireMember, (c) =>
  updateSettings(c),
);

export default app;

// ---------------------------------------------------------------------------
// 通知の送信
// ---------------------------------------------------------------------------

type NotificationKind = "notice" | "survey" | "inquiry";

const NOTIFICATION_COLUMNS = {
  notice: notificationSettings.notice_email,
  survey: notificationSettings.survey_email,
  inquiry: notificationSettings.inquiry_email,
} as const;

/**
 * 通知を受け取る設定のユーザーのメールアドレスを集める。
 * 設定行が無いユーザーも既定で受け取る対象に含める。
 */
async function recipientsFor(kind: NotificationKind): Promise<string[]> {
  const column = NOTIFICATION_COLUMNS[kind];

  const rows = await db
    .select({ email: admin.email })
    .from(admin)
    .leftJoin(notificationSettings, eq(notificationSettings.user_id, admin.id))
    .where(
      and(
        isNull(admin.deleted_at),
        // 問い合わせは管理画面で対応する人（admin / owner）だけに知らせる
        kind === "inquiry" ? inArray(admin.role, ["admin", "owner"]) : undefined,
        // 設定行が無い＝既定で受け取る
        or(isNull(notificationSettings.id), eq(column, true)),
      ),
    );

  return rows.map((r) => r.email);
}

/**
 * 新しいお知らせ／アンケートを関係者にメールで知らせる。
 *
 * 投稿処理からは待たずに呼ぶ（await しない）。通知が失敗しても投稿自体は成功させ、
 * ログだけ残して後追いできるようにする方針のため（設計書 §10 G）。
 */
export function notifyMembers(
  kind: Exclude<NotificationKind, "inquiry">,
  title: string,
): void {
  void (async () => {
    try {
      const recipients = await recipientsFor(kind);
      if (recipients.length === 0) return;

      await (kind === "notice"
        ? sendNoticeNotificationEmail(recipients, title)
        : sendSurveyNotificationEmail(recipients, title));
    } catch (e) {
      console.error(`[notification] ${kind} の通知メール送信に失敗:`, e);
    }
  })();
}

/**
 * 新しい問い合わせを管理者（admin / owner）にメールで知らせる。
 *
 * notifyMembers と同じく問い合わせ処理からは待たずに呼ぶ。通知に失敗しても問い合わせ自体は成功させる。
 */
export function notifyStaffOfInquiry(data: {
  id: string;
  name: string;
  title: string;
}): void {
  void (async () => {
    try {
      const recipients = await recipientsFor("inquiry");
      if (recipients.length === 0) return;
      await sendInquiryAdminNotificationEmail(recipients, data);
    } catch (e) {
      console.error("[notification] inquiry の通知メール送信に失敗:", e);
    }
  })();
}
