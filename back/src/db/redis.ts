// Redis接続

import { createClient } from "../index.js";

if (!process.env.REDIS_URL) {
  throw new Error("REDIS_URL が .env に設定されていません");
}

const redisClient = createClient({ url: process.env.REDIS_URL });

// error の受け手が無いと、接続が切れただけで Node のプロセスごと落ちる。
// つなぎ直しはライブラリが自動で行うので、ここでは記録だけする
redisClient.on("error", (err: Error) => {
  console.error("[redis] 接続エラー（自動でつなぎ直します）:", err.message);
});

await redisClient.connect();

export { redisClient };
