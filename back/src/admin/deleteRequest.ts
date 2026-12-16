// 他者アカウント削除（owner合意制）
// POST   /api/admin/users/:userId/delete-request         — 削除リクエスト作成
// GET    /api/admin/delete-requests                      — 承認待ちリスト
// POST   /api/admin/delete-requests/:requestId/approve   — 承認
// DELETE /api/admin/delete-requests/:requestId           — キャンセル

import type { Context } from "hono";
import { Hono, eq, and } from "../index.js";
import { isNull, isNotNull, sql } from "drizzle-orm";
import { db, admin, authToken } from "../shared/index.js";
import { deletionRequests, deletionApprovals } from "../db/schema.js";
import { requireOwner } from "../db/roleGuard.js";
import { setAuditDetail } from "../utils/auditLog.js";
import { requireUuidParams } from "../utils/uuidParam.js";

type Variables = { user: typeof admin.$inferSelect };

const app = new Hono<{ Variables: Variables }>();

// 依頼の対象になっている人の名前を操作ログに残す（依頼は承認・取り消しで消えるので、あとからは辿れない）
async function auditTarget(c: Context, targetUserId: string, suffix = ""): Promise<void> {
  const rows = await db
    .select({ name: admin.name })
    .from(admin)
    .where(eq(admin.id, targetUserId));
  if (rows[0]) setAuditDetail(c, `${rows[0].name}さん${suffix}`);
}

// 全ownerが承認済みか確認し、済みなら対象ユーザーをソフトデリートして実行
async function tryExecuteDeletion(requestId: string): Promise<boolean> {
  const reqs = await db
    .select()
    .from(deletionRequests)
    .where(eq(deletionRequests.id, requestId));

  const req = reqs[0];
  if (!req) return false;
  if (req.expires_at < new Date()) return false;

  // 対象ユーザーが完全削除済みなら終了。
  // 承認がそろう前に本人が自分で削除していた場合は、ここで止めずに下で復活禁止の印を付ける
  // （止めると、先に自分で削除しておけば30日以内に自分で戻せてしまう）
  const targets = await db
    .select()
    .from(admin)
    .where(eq(admin.id, req.target_user_id));
  const target = targets[0];
  if (!target) return false;

  // 非targetの全activeオーナーを取得
  const allUsers = await db.select().from(admin).where(isNull(admin.deleted_at));
  const activeOwners = allUsers.filter(
    (u) => u.role === "owner" && u.id !== req.target_user_id,
  );

  // 承認数を取得
  const approvals = await db
    .select()
    .from(deletionApprovals)
    .where(eq(deletionApprovals.request_id, requestId));

  const approvedIds = new Set(approvals.map((a) => a.approved_by));
  const allApproved = activeOwners.every((o) => approvedIds.has(o.id));
  if (!allApproved) return false;

  // 全員承認 → ソフトデリート実行。
  // オーナーの判断で削除したので、本人が account-recover で勝手に戻せないよう印を付ける
  return db.transaction(async (tx) => {
    // オーナーの復元（deletedUsers.ts）と同時に走っても結果が混ざらないよう、どちらも対象ユーザーの行を先にロックする
    await tx
      .select({ id: admin.id })
      .from(admin)
      .where(eq(admin.id, req.target_user_id))
      .for("update");

    // リクエスト削除（cascadeでapprovalsも消える）。
    // 待っている間に取り消し・復元で消えていたら、その承認は無効なので削除しない
    const claimed = await tx
      .delete(deletionRequests)
      .where(eq(deletionRequests.id, requestId))
      .returning({ id: deletionRequests.id });
    if (claimed.length === 0) return false;

    await tx
      .update(admin)
      .set({
        token: null,
        // 既に本人が削除していたら日時は変えない（30日後の完全削除を先延ばしにしない）
        deleted_at: sql`COALESCE(${admin.deleted_at}, ${sql.param(new Date(), admin.deleted_at)})`,
        deleted_by_owner: true,
        deleted_by: req.requested_by,
      })
      .where(eq(admin.id, req.target_user_id));

    return true;
  });
}

// 削除リクエスト作成
app.post("/api/admin/users/:userId/delete-request", authToken, requireOwner, requireUuidParams, async (c) => {
  const targetId = c.req.param("userId");
  if (!targetId) {
    return c.json({ success: false, errors: "ユーザーIDが指定されていません。" }, 400);
  }

  const me = c.get("user");
  if (targetId === me.id) {
    return c.json(
      { success: false, errors: "自分自身の削除はアカウント削除エンドポイントを使用してください。" },
      400,
    );
  }

  // 対象ユーザーの存在確認
  const targets = await db
    .select()
    .from(admin)
    .where(and(eq(admin.id, targetId), isNull(admin.deleted_at)));
  if (!targets[0]) {
    return c.json({ success: false, errors: "ユーザーが見つかりません。" }, 404);
  }

  setAuditDetail(c, `${targets[0].name}さん`);

  // ownerはdelete-requestの対象にできない（自己削除や専用フローを使用すること）
  if (targets[0].role === "owner") {
    return c.json(
      { success: false, errors: "ownerアカウントはこの方法では削除できません。" },
      400,
    );
  }

  // 有効な既存リクエストの確認
  const existing = await db
    .select()
    .from(deletionRequests)
    .where(eq(deletionRequests.target_user_id, targetId));
  const activeExisting = existing.filter((r) => r.expires_at > new Date());
  if (activeExisting.length > 0) {
    return c.json(
      { success: false, errors: "このユーザーへの削除リクエストが既に存在します。" },
      409,
    );
  }

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const inserted = await db
    .insert(deletionRequests)
    .values({ target_user_id: targetId, requested_by: me.id, expires_at: expiresAt })
    .returning();

  const newReqId = inserted[0]?.id;
  if (!newReqId) {
    return c.json({ success: false, errors: "リクエストの作成に失敗しました。" }, 500);
  }

  // リクエスト者を自動承認
  await db
    .insert(deletionApprovals)
    .values({ request_id: newReqId, approved_by: me.id });

  // 他にownerがいなければ即実行
  const executed = await tryExecuteDeletion(newReqId);
  if (executed) {
    setAuditDetail(c, `${targets[0].name}さん（アカウントを削除）`);
    return c.json(
      { success: true, message: "他にownerがいないためアカウントを削除しました。" },
      200,
    );
  }

  return c.json(
    {
      success: true,
      message: "削除リクエストを作成しました。他のownerの承認が必要です。",
      data: { request_id: newReqId, expires_at: expiresAt },
    },
    200,
  );
});

// 承認待ちリスト取得
app.get("/api/admin/delete-requests", authToken, requireOwner, async (c) => {
  const now = new Date();
  const requests = await db
    .select()
    .from(deletionRequests)
    .where(isNotNull(deletionRequests.id));

  const active = requests.filter((r) => r.expires_at > now);
  return c.json({ success: true, total: active.length, data: active }, 200);
});

// 承認
app.post("/api/admin/delete-requests/:requestId/approve", authToken, requireOwner, requireUuidParams, async (c) => {
  const requestId = c.req.param("requestId");
  if (!requestId) {
    return c.json({ success: false, errors: "リクエストIDが指定されていません。" }, 400);
  }

  const me = c.get("user");

  const reqs = await db
    .select()
    .from(deletionRequests)
    .where(eq(deletionRequests.id, requestId));
  const req = reqs[0];
  if (!req) {
    return c.json({ success: false, errors: "削除リクエストが見つかりません。" }, 404);
  }
  await auditTarget(c, req.target_user_id);
  if (req.expires_at < new Date()) {
    return c.json({ success: false, errors: "削除リクエストの有効期限が切れています。" }, 410);
  }

  // 重複承認チェック
  const existing = await db
    .select()
    .from(deletionApprovals)
    .where(
      and(
        eq(deletionApprovals.request_id, requestId),
        eq(deletionApprovals.approved_by, me.id),
      ),
    );
  if (existing.length > 0) {
    return c.json({ success: false, errors: "既に承認済みです。" }, 409);
  }

  await db
    .insert(deletionApprovals)
    .values({ request_id: requestId, approved_by: me.id });

  const executed = await tryExecuteDeletion(requestId);
  if (executed) {
    await auditTarget(c, req.target_user_id, "（全員の承認がそろいアカウントを削除）");
    return c.json(
      { success: true, message: "全ownerが承認したためアカウントを削除しました。" },
      200,
    );
  }

  return c.json(
    { success: true, message: "承認しました。他のownerの承認を待っています。" },
    200,
  );
});

// リクエストキャンセル
app.delete("/api/admin/delete-requests/:requestId", authToken, requireOwner, requireUuidParams, async (c) => {
  const requestId = c.req.param("requestId");
  if (!requestId) {
    return c.json({ success: false, errors: "リクエストIDが指定されていません。" }, 400);
  }

  const reqs = await db
    .select()
    .from(deletionRequests)
    .where(eq(deletionRequests.id, requestId));
  if (!reqs[0]) {
    return c.json({ success: false, errors: "削除リクエストが見つかりません。" }, 404);
  }

  await auditTarget(c, reqs[0].target_user_id);

  await db
    .delete(deletionRequests)
    .where(eq(deletionRequests.id, requestId));

  return c.json({ success: true, message: "削除リクエストをキャンセルしました。" }, 200);
});

export default app;
