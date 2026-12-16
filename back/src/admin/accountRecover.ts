import { randomBytes } from "node:crypto";
import { hashToken } from "../db/token.js";
import {
  Hono,
  z,
  rateLimiter,
  RedisStore,
  bcrypt,
  eq,
  and,
} from "../index.js";
import {
  db,
  admin,
  emailSchema,
  passwordBaseSchema,
  redisClient,
} from "../shared/index.js";
import { clientIp } from "../utils/monitoring.js";
import { tokenCookie } from "../utils/authCookie.js";
import { setAuditUser } from "../utils/auditLog.js";

const app = new Hono();

// ブルートフォース対策：1分間に3回まで（テスト環境ではスキップ）
const recoverLimiter =
  process.env.NODE_ENV === "test"
    ? (_c: unknown, next: () => Promise<void>) => next()
    : rateLimiter({
        windowMs: 60 * 1000,
        limit: 3,
        message: "試行回数の上限に達しました。1分後に再試行してください。",
        // ALB配下では接続元IPが常にALBになるため、X-Forwarded-For から実IPを取る。
        // 素の接続元IPで数えると、全利用者が1つのバケットを共有してしまう（monitoring.ts参照）
        keyGenerator: (c) => clientIp(c),
        store: new RedisStore({
          sendCommand: (...args: string[]) => redisClient.sendCommand(args),
        }) as any,
      });

// タイミング攻撃対策用ダミーハッシュ
const DUMMY_HASH =
  "$2b$10$ucIQ1FyfVwNqFMLtewRsn.NQtZluHjjNAb7sgNh/W0SOTf1lOVWnC";

const DELETED_BY_OWNER_MESSAGE =
  "このアカウントはご自身では元に戻せません。利用を再開したい場合はオーナーにご相談ください。";

app.post("/api/admin/account-recover", recoverLimiter, async (c) => {
  const recoverSchema = z.object({
    email: emailSchema,
    password: passwordBaseSchema,
  });

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      { success: false, errors: "リクエストのJSON形式が不正です" },
      400,
    );
  }

  const result = recoverSchema.safeParse(body);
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

  const { email, password } = result.data;

  // 削除済みを含む全ユーザーを検索
  const existingUsers = await db
    .select()
    .from(admin)
    .where(eq(admin.email, email));

  const user = existingUsers[0];
  setAuditUser(c, user);

  // タイミング攻撃対策：常にbcrypt.compareを実行
  const isPasswordValid = await bcrypt.compare(
    password,
    user?.password ?? DUMMY_HASH,
  );

  if (!user || !isPasswordValid) {
    return c.json(
      {
        success: false,
        errors: "メールアドレスまたはパスワードが正しくありません。",
      },
      401,
    );
  }

  // 削除されていないアカウントは復活不要
  if (!user.deleted_at) {
    return c.json(
      { success: false, errors: "このアカウントは削除されていません。" },
      400,
    );
  }

  // オーナーの承認（削除依頼）で削除されたアカウントは、本人の操作では戻せない
  if (user.deleted_by_owner) {
    return c.json({ success: false, errors: DELETED_BY_OWNER_MESSAGE }, 403);
  }

  // 30日超過チェック
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  if (user.deleted_at < thirtyDaysAgo) {
    return c.json(
      {
        success: false,
        errors:
          "削除から30日が経過しているため、アカウントを復活できません。",
      },
      403,
    );
  }

  // 復活：deleted_at をクリアして新しいトークンを発行
  const rawToken = randomBytes(32).toString("hex");
  const hashedToken = hashToken(rawToken);
  const tokenIssuedAt = new Date();

  // 上の確認のあとにオーナーの承認が成立していたら復活させない（更新の条件でも確かめる）
  const restored = await db
    .update(admin)
    .set({ deleted_at: null, deleted_by: null, token: hashedToken, token_issued_at: tokenIssuedAt })
    .where(and(eq(admin.id, user.id), eq(admin.deleted_by_owner, false)))
    .returning({ id: admin.id });
  if (restored.length === 0) {
    return c.json({ success: false, errors: DELETED_BY_OWNER_MESSAGE }, 403);
  }

  c.header("Set-Cookie", tokenCookie(rawToken));

  return c.json(
    {
      success: true,
      message: "アカウントを復活しました。",
      data: { name: user.name, email: user.email },
    },
    200,
  );
});

export default app;
