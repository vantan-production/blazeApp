// 起動時のマイグレーション（db/migrate.ts）のテスト

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runMigrations } from "../db/migrate.js";
import { testPool } from "./setup.js";

describe("runMigrations", () => {
  let pool: pg.Pool;
  let dbName: string;

  const run = () =>
    runMigrations({ db: drizzle(pool), pool } as unknown as Parameters<
      typeof runMigrations
    >[0]);
  const hasConsentStatus = async () => {
    const res = await pool.query(
      "SELECT 1 FROM information_schema.columns WHERE table_name = 'images' AND column_name = 'consent_status'",
    );
    return res.rowCount === 1;
  };

  // ほかのテストやDBに触れないよう、テストごとに専用のDBを作り、全件適用済みの状態から始める
  beforeEach(async () => {
    dbName = `migrate_test_${randomUUID().replaceAll("-", "")}`;
    await testPool.query(`CREATE DATABASE ${dbName}`);
    const url = new URL(
      process.env.DATABASE_URL ?? "postgres://test:test@localhost:5433/test_db",
    );
    url.pathname = `/${dbName}`;
    pool = new pg.Pool({ connectionString: url.toString(), ssl: false });
    await run();
  });

  afterEach(async () => {
    await pool.end();
    await testPool.query(`DROP DATABASE ${dbName}`);
  });

  it("新しいDBに全件を適用でき、2回目は何もしない", async () => {
    expect(await hasConsentStatus()).toBe(true);

    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await run();
    expect(log.mock.calls.flat().join()).toContain("DBは最新です");
    log.mockRestore();
  });

  it("0007 が飛ばされて consent_status が無いDB（本番と同じ状態）に列を足し、既存の画像を残す", async () => {
    await pool.query("ALTER TABLE images DROP COLUMN consent_status");
    await pool.query(
      "DELETE FROM drizzle.__drizzle_migrations WHERE created_at IN (1751760000000, 1784850110000)",
    );
    await pool.query("INSERT INTO images (path) VALUES ('game/before.webp')");

    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await run();
    const logged = log.mock.calls.flat().join();
    log.mockRestore();

    expect(await hasConsentStatus()).toBe(true);
    const rows = await pool.query("SELECT path, consent_status FROM images");
    expect(rows.rows).toEqual([
      { path: "game/before.webp", consent_status: "pending" },
    ]);
    // 飛ばされた 0007 を「適用完了」と記録しない
    expect(logged).toContain("0029_images_consent_status_backfill");
    expect(logged).not.toContain("0007_consent_status");
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("飛ばされたマイグレーションがあればエラーとして記録する", async () => {
    await pool.query(
      "DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1784850100000",
    );
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await run();
    expect(error.mock.calls.flat().join()).toContain(
      "0028_match_result_level_images",
    );
    // 足りないものがあるのに「最新です」と記録しない
    expect(log.mock.calls.flat().join()).not.toContain("DBは最新です");
    log.mockRestore();
    error.mockRestore();
  });

  it("journal の when は古い順に並んでいる（飛ばされるマイグレーションを増やさない）", () => {
    const journal = JSON.parse(
      readFileSync(
        new URL("../../drizzle/meta/_journal.json", import.meta.url),
        "utf-8",
      ),
    ) as { entries: { when: number; tag: string }[] };
    const whens = journal.entries
      .filter((e) => e.tag !== "0007_consent_status")
      .map((e) => e.when);
    expect(whens).toEqual([...new Set(whens)].sort((a, b) => a - b));
  });
});
