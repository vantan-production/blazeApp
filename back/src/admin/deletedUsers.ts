// 削除済みアカウントの確認と復元（owner専用）
// GET  /api/admin/deleted-users          — 削除から30日以内のアカウント一覧（誰が削除したかを含む）
// POST /api/admin/users/:userId/restore  — アカウントを元に戻す
//
// オーナーの承認で削除されたアカウントは本人では戻せない（accountRecover.ts）ため、
// 間違えて削除したときの戻し口としてオーナー用に用意している。

import { and, desc, eq, gt, isNotNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { requireOwner } from "../db/roleGuard.js";
import { deletionRequests } from "../db/schema.js";
import { Hono } from "../index.js";
import { admin, authToken, db } from "../shared/index.js";
import { setAuditDetail } from "../utils/auditLog.js";
import { requireUuidParams } from "../utils/uuidParam.js";

const app = new Hono();

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

// 30日を過ぎたアカウントは定期処理で完全に消える（app.ts の cleanupExpiredAccounts）。消える前でも対象にしない
const restorable = () =>
  and(isNotNull(admin.deleted_at), gt(admin.deleted_at, new Date(Date.now() - RETENTION_MS)));

app.get("/api/admin/deleted-users", authToken, requireOwner, async (c) => {
  const deleter = alias(admin, "deleter");
  const rows = await db
    .select({
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      deleted_at: admin.deleted_at,
      deleted_by: admin.deleted_by,
      deleted_by_name: deleter.name,
    })
    .from(admin)
    .leftJoin(deleter, eq(admin.deleted_by, deleter.id))
    .where(restorable())
    .orderBy(desc(admin.deleted_at));

  const data = rows.map((row) => ({
    ...row,
    // 完全に消える日時（これ以降は元に戻せない）
    expires_at: row.deleted_at ? new Date(row.deleted_at.getTime() + RETENTION_MS) : null,
  }));

  return c.json({ success: true, total: data.length, data }, 200);
});

app.post(
  "/api/admin/users/:userId/restore",
  authToken,
  requireOwner,
  requireUuidParams,
  async (c) => {
    const userId = c.req.param("userId");
    if (!userId) {
      return c.json({ success: false, errors: "ユーザーIDが指定されていません。" }, 400);
    }

    const restored = await db.transaction(async (tx) => {
      const rows = await tx
        .update(admin)
        // token は消したままにし、本人が今までのパスワードでログインし直す
        .set({ deleted_at: null, deleted_by: null, deleted_by_owner: false, token: null })
        .where(and(eq(admin.id, userId), restorable()))
        .returning({ name: admin.name });
      // 残っている削除依頼を消す（残すと、戻した直後に古い依頼の承認で再び削除されうる）
      if (rows.length > 0) {
        await tx.delete(deletionRequests).where(eq(deletionRequests.target_user_id, userId));
      }
      return rows[0];
    });

    if (!restored) {
      return c.json(
        {
          success: false,
          errors: "元に戻せるアカウントが見つかりません。既に元に戻したか、削除から30日が過ぎています。",
        },
        404,
      );
    }

    setAuditDetail(c, `${restored.name}さん`);
    return c.json(
      {
        success: true,
        message: `${restored.name}さんのアカウントを元に戻しました。今までのメールアドレスとパスワードでログインできます。`,
      },
      200,
    );
  },
);

export default app;
