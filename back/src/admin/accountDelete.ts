import { Hono, z, eq, and, bcrypt } from "../index.js";
import { isNull } from "drizzle-orm";
import { db, admin, passwordBaseSchema, authToken } from "../shared/index.js";
import { clearedTokenCookie } from "../utils/authCookie.js";

type Variables = {
  user: typeof admin.$inferSelect;
};

const app = new Hono<{ Variables: Variables }>();

app.delete("/api/admin/account-delete", authToken, async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      { success: false, errors: "リクエストのJSON形式が不正です" },
      400,
    );
  }

  const deleteSchema = z.object({
    password: passwordBaseSchema,
  });

  const result = deleteSchema.safeParse(body);
  if (!result.success) {
    return c.json(
      {
        success: false,
        errors: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
      400,
    );
  }

  const user = c.get("user");

  // パスワード照合（本人確認）
  const isPasswordValid = await bcrypt.compare(
    result.data.password,
    user.password,
  );
  if (!isPasswordValid) {
    return c.json(
      { success: false, errors: "パスワードが正しくありません。" },
      401,
    );
  }

  // ownerが自分1人の場合は削除不可（管理不能になるのを防ぐ）
  if (user.role === "owner") {
    const allUsers = await db.select().from(admin).where(isNull(admin.deleted_at));
    const otherOwners = allUsers.filter((u) => u.role === "owner" && u.id !== user.id);
    if (otherOwners.length === 0) {
      return c.json(
        {
          success: false,
          errors: "ownerが1人しかいないため、アカウントを削除できません。先に別のユーザーをownerに昇格してください。",
        },
        400,
      );
    }
  }

  // ソフトデリート：物理削除せず deleted_at をセット（30日以内は /api/admin/account-recover で復活可能）
  // 処理中にオーナーの承認で先に削除されていたら更新しない（復活禁止の印 deleted_by_owner を消さないため）
  const deleted = await db
    .update(admin)
    .set({ token: null, deleted_at: new Date(), deleted_by_owner: false, deleted_by: user.id })
    .where(and(eq(admin.id, user.id), isNull(admin.deleted_at)))
    .returning({ id: admin.id });
  if (deleted.length === 0) {
    return c.json(
      { success: false, errors: "このアカウントは既に削除されています。" },
      409,
    );
  }

  // Cookieも削除
  c.header("Set-Cookie", clearedTokenCookie());

  return c.json(
    {
      success: true,
      message:
        "アカウントを削除しました。30日以内であれば復活できます。",
    },
    200,
  );
});

export default app;
