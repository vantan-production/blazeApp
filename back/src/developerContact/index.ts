// 開発担当への質問 API
// POST /api/developer-contact — サイトの不具合・使い方の質問を、開発担当にメールで送る（member 以上）
//
// 公開サイトの問い合わせ（/api/inquiry）はオーナー・投稿担当の全員が読めるため、別の窓口にしている。
// DBには保存しない。開発担当は届いたメールに返信すれば、そのまま質問した人に届く（Reply-To）。

import { createHash } from "node:crypto";
import type { Context } from "hono";
import { requireMember, type Role } from "../db/roleGuard.js";
import { Hono, z } from "../index.js";
import { authToken, bodySchema } from "../shared/index.js";
import { createFormRateLimiter } from "../utils/formRateLimit.js";
import { buildDeveloperContactEmail, sendMailMessage } from "../utils/mail.js";
import { logAppError } from "../utils/monitoring.js";
import { withTimeout } from "../utils/timeout.js";

const app = new Hono();

type ContactUser = { id: string; name: string; email: string; role: Role };

// メール送信を待つ上限。超えたら失敗として案内する（ALB のタイムアウトまで固まらせない）
const SEND_TIMEOUT_MS = 20_000;

// 連打でメールが大量に届かないように、1人1分に1回まで（失敗した送信は数えない・テスト環境ではスキップ）
const limiter =
  process.env.NODE_ENV === "test"
    ? (_c: unknown, next: () => Promise<void>) => next()
    : createFormRateLimiter({
        prefix: "rl:developer-contact:",
        keyGenerator: (c) => (c.get("user") as ContactUser).id,
      });

app.post("/api/developer-contact", authToken, requireMember, limiter, async (c: Context) => {
  const user = c.get("user") as ContactUser;

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ success: false, errors: "リクエストのJSON形式が不正です" }, 400);
  }

  const result = z.object({ body: bodySchema }).safeParse(body);
  if (!result.success) {
    return c.json(
      {
        success: false,
        errors: result.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      },
      400,
    );
  }

  const message = buildDeveloperContactEmail({
    name: user.name,
    email: user.email,
    role: user.role,
    body: result.data.body,
  });

  // 保存していないので、届かなかったのに「送信しました」と返すと質問が消える。必ず失敗として返す
  if (!message) {
    logAppError("developerContact.noRecipient", new Error("DEVELOPER_CONTACT_EMAIL が未設定です"), {
      requestId: c.get("requestId"),
    });
    return c.json(
      { success: false, errors: "開発担当の連絡先が設定されていないため、送信できません。" },
      503,
    );
  }

  // 時間切れで失敗と案内しても、裏で送信が終わっていることがある。送り直しても2通届かないように、
  // 同じ人の同じ質問は同じキーにする（Resend が24時間は1通にまとめる）
  const idempotencyKey = `developer-contact/${createHash("sha256")
    .update(JSON.stringify([user.id, message]))
    .digest("hex")}`;

  try {
    await withTimeout(
      sendMailMessage(message, "開発担当への質問メール", { idempotencyKey }),
      SEND_TIMEOUT_MS,
    );
  } catch (e) {
    logAppError("developerContact.send", e, { requestId: c.get("requestId"), userId: user.id });
    return c.json(
      { success: false, errors: "送信に失敗しました。時間をおいて再度お試しください。" },
      502,
    );
  }

  return c.json({ success: true, message: "開発担当に送信しました。" }, 200);
});

export default app;
