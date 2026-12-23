// Redis の接続が切れたときのテスト（db/redis.ts）

import { createClient } from "redis";
import { expect, it, vi } from "vitest";
import { redisClient } from "../db/redis.js";

it("サーバー側から接続を切られてもプロセスが落ちず、つなぎ直して使える", async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const killer = createClient({
    url: process.env.REDIS_URL ?? "redis://localhost:6380",
  });
  await killer.connect();
  try {
    const id = await redisClient.sendCommand(["CLIENT", "ID"]);
    await killer.sendCommand(["CLIENT", "KILL", "ID", String(id)]);
    await vi.waitFor(() =>
      expect(error.mock.calls.flat().join()).toContain("[redis] 接続エラー"),
    );
    expect(await redisClient.ping()).toBe("PONG");
    expect(await redisClient.sendCommand(["CLIENT", "ID"])).not.toBe(id);
  } finally {
    await killer.quit();
    error.mockRestore();
  }
});
