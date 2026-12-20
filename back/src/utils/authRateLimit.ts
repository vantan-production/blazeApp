// ログインまわりの API（ログイン・登録・パスワード再設定・アカウント復旧）のレートリミット
//
// カウンタは API ごとに prefix で分ける。分けないと全 API が同じ Redis キー（既定の "rl:" + IP）を
// 共有し、ログインを数回間違えただけで「パスワードを忘れた」の送信まで 429 になってしまう。
// NODE_ENV=test での素通しは呼び出し側（各ルート）で行う。
// ここではテストからも本番と同じ設定のリミッターを組み立てられるようにしておく（rateLimit.test.ts）。

import type { Context } from "hono";
import { RedisStore, rateLimiter } from "../index.js";
import { redisClient } from "../shared/index.js";
import { clientIp } from "./monitoring.js";

const RETRY_MESSAGE = "試行回数の上限に達しました。1分後に再試行してください。";

// limit は1つの接続元（IP）が1分間に試せる回数。失敗した試行も数える（総当たり対策）
export const AUTH_RATE_LIMITS = {
  login: {
    prefix: "rl:login:",
    limit: 5,
    message: "ログイン試行回数の上限に達しました、1分後に再試行してください。",
  },
  // 招待トークンが無いと登録できないので、入力ミスを直して送り直せる回数にしている
  register: { prefix: "rl:register:", limit: 5, message: RETRY_MESSAGE },
  // メールが届くため少なめにする
  forgotPassword: { prefix: "rl:forgot-password:", limit: 3, message: RETRY_MESSAGE },
  resetPassword: { prefix: "rl:reset-password:", limit: 5, message: RETRY_MESSAGE },
  accountRecover: { prefix: "rl:account-recover:", limit: 3, message: RETRY_MESSAGE },
} as const;

/**
 * ログインまわりの API 用のレートリミッターを組み立てる
 * @param name - どの API か（回数・文言・カウンタの分け方が決まる）
 * @param keyGenerator - 接続元を識別するキー。既定の clientIp は、ALB配下で接続元IPが常に
 *   ALBになるため X-Forwarded-For から実IPを取る（monitoring.ts参照）
 */
export function createAuthRateLimiter(
  name: keyof typeof AUTH_RATE_LIMITS,
  keyGenerator: (c: Context) => string | Promise<string> = (c) => clientIp(c),
) {
  const { prefix, limit, message } = AUTH_RATE_LIMITS[name];
  return rateLimiter({
    windowMs: 60 * 1000,
    limit,
    message,
    keyGenerator,
    store: new RedisStore({
      sendCommand: (...args: string[]) => redisClient.sendCommand(args),
      prefix,
      // biome-ignore lint/suspicious/noExplicitAny: express-rate-limit 用 Store と hono-rate-limiter の Store の型差を吸収する
    }) as any,
  });
}
