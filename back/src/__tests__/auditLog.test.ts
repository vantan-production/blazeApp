// 操作ログの統合テスト（誰が・いつ・何をしたかが残ること、余計なものを残さないこと）

import { desc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { app, cleanupExpiredAccounts } from "../app.js";
import { csvCell } from "../auditLog/index.js";
import { admin, auditLogs } from "../db/schema.js";
import { AUDIT_ACTIONS } from "../utils/auditLog.js";
import { cleanDb, testDb } from "./setup.js";
import { getUsers, registerAndLogin } from "./testHelpers.js";

const D = "@audit.test";
const DAY_MS = 24 * 60 * 60 * 1000;

let ownerCookie: string;

beforeEach(async () => {
  await cleanDb();
  ownerCookie = await registerAndLogin("Owner", `owner${D}`);
});

const logs = () => testDb.select().from(auditLogs).orderBy(desc(auditLogs.created_at));
const logOf = async (action: string) => (await logs()).find((log) => log.action === action);

const send = (method: string, path: string, cookie?: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? null : JSON.stringify(body),
  });

describe("操作名の対応表", () => {
  it("変更を伴う全ルートに操作名がある", () => {
    const missing = app.routes
      .filter((r) => r.method !== "ALL" && r.method !== "GET" && r.path.startsWith("/api/"))
      .map((r) => `${r.method} ${r.path}`)
      .filter((key) => !AUDIT_ACTIONS[key]);
    expect([...new Set(missing)]).toEqual([]);
  });

  it("存在しないルートの操作名が残っていない", () => {
    const routes = new Set(app.routes.map((r) => `${r.method} ${r.path}`));
    expect(Object.keys(AUDIT_ACTIONS).filter((key) => !routes.has(key))).toEqual([]);
  });
});

describe("操作ログの記録", () => {
  it("誰が・誰に・何をしたかを残す", async () => {
    await registerAndLogin("Member", `member${D}`);
    const target = (await getUsers(ownerCookie)).find((u) => u.email === `member${D}`);
    const res = await send("PATCH", `/api/admin/users/${target?.id}/role`, ownerCookie, {
      role: "admin",
    });
    expect(res.status).toBe(200);

    expect(await logOf("ロールを変更")).toMatchObject({
      user_name: "Owner",
      user_role: "owner",
      detail: "Memberさん: member → admin",
      path: `/api/admin/users/${target?.id}/role`,
      status: 200,
    });
  });

  it("失敗した操作も残す", async () => {
    const cookie = await registerAndLogin("Member", `member${D}`);
    await send("POST", "/api/admin/invitations", cookie, { email: `x${D}`, role: "member" });
    expect(await logOf("招待を発行")).toMatchObject({ user_name: "Member", status: 403 });
  });

  it("ログインの成功と失敗を残し、パスワードとメールアドレスは残さない", async () => {
    const email = `owner${D}`;
    await send("POST", "/api/admin/login", undefined, { email, password: "Wrong@Password9!" });
    const rows = (await logs()).filter((log) => log.action === "ログイン");
    expect(rows.map((log) => log.status).sort()).toEqual([200, 401]);
    expect(rows.every((log) => log.user_name === "Owner")).toBe(true);

    const all = JSON.stringify(await logs());
    expect(all).not.toContain("Password");
    expect(all).not.toContain(email);
  });

  it("未ログインの拒否・存在しないパス・個人情報でない閲覧は残さない", async () => {
    const before = (await logs()).length;
    await send("POST", "/api/admin/invitations", undefined, {});
    await send("POST", "/api/no-such-path", ownerCookie, {});
    await app.request("/api/news-post");
    await getUsers(ownerCookie);
    expect(await logs()).toHaveLength(before);
  });

  it("公開フォームの入力エラーは残さない（何度でも送れてテーブルが増え続けるため）", async () => {
    const before = (await logs()).length;
    const res = await send("POST", "/api/trial-application", undefined, {});
    expect(res.status).toBe(400);
    expect(await logs()).toHaveLength(before);
  });

  it("個人情報の閲覧は残す", async () => {
    await app.request("/api/inquiry", { headers: { Cookie: ownerCookie } });
    expect(await logOf("問い合わせ一覧を閲覧")).toMatchObject({ user_name: "Owner", status: 200 });
  });
});

describe("自動処理", () => {
  it("30日を過ぎたアカウントの完全削除を残し、1年を過ぎた記録を消す", async () => {
    await registerAndLogin("Old", `old${D}`);
    const target = (await getUsers(ownerCookie)).find((u) => u.email === `old${D}`);
    await testDb
      .update(admin)
      .set({ deleted_at: new Date(Date.now() - 31 * DAY_MS) })
      .where(eq(admin.id, target?.id ?? ""));
    await testDb.insert(auditLogs).values({
      created_at: new Date(Date.now() - 400 * DAY_MS),
      action: "古い操作",
      method: "POST",
      path: "/api/old",
      status: 200,
    });

    await cleanupExpiredAccounts();

    const rows = await logs();
    expect(rows.find((log) => log.method === "SYSTEM")?.detail).toBe("Oldさん");
    expect(rows.some((log) => log.action === "古い操作")).toBe(false);
  });
});

describe("操作ログの閲覧", () => {
  it("owner 以外は一覧もCSVも 403", async () => {
    const cookie = await registerAndLogin("Admin", `admin${D}`, undefined, "admin");
    for (const path of [
      "/api/admin/audit-logs",
      "/api/admin/audit-logs/users",
      "/api/admin/audit-logs/export",
    ]) {
      const res = await app.request(path, { headers: { Cookie: cookie } });
      expect(res.status).toBe(403);
    }
  });

  it("人と結果で絞り込める", async () => {
    const cookie = await registerAndLogin("Member", `member${D}`);
    const member = (await getUsers(ownerCookie)).find((u) => u.email === `member${D}`);
    await send("POST", "/api/admin/invitations", cookie, {});

    const res = await app.request(
      `/api/admin/audit-logs?userId=${member?.id}&result=failure`,
      { headers: { Cookie: ownerCookie } },
    );
    const body = (await res.json()) as {
      data: Array<{ action: string }>;
      pagination: { total: number };
    };
    expect(body.pagination.total).toBe(1);
    expect(body.data[0]?.action).toBe("招待を発行");

    const bad = await app.request("/api/admin/audit-logs?userId=abc", {
      headers: { Cookie: ownerCookie },
    });
    expect(bad.status).toBe(400);
  });

  it("CSV でダウンロードでき、ダウンロードしたことも残る", async () => {
    const res = await app.request("/api/admin/audit-logs/export?days=7", {
      headers: { Cookie: ownerCookie },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(await res.text()).toContain('"Owner","owner","ログイン"');
    expect(await logOf("操作ログをダウンロード")).toMatchObject({ detail: "直近7日分" });

    const bad = await app.request("/api/admin/audit-logs/export?days=0", {
      headers: { Cookie: ownerCookie },
    });
    expect(bad.status).toBe(400);
  });

  it("完全に削除された人も絞り込みの選択肢に出る", async () => {
    await registerAndLogin("Gone", `gone${D}`);
    await testDb.delete(admin).where(eq(admin.email, `gone${D}`));
    const res = await app.request("/api/admin/audit-logs/users", {
      headers: { Cookie: ownerCookie },
    });
    const { data } = (await res.json()) as { data: Array<{ name: string }> };
    expect(data.map((u) => u.name).sort()).toEqual(["Gone", "Owner"]);
  });

  it("CSV を1人分に絞り込める", async () => {
    await registerAndLogin("Member", `member${D}`);
    const member = (await getUsers(ownerCookie)).find((u) => u.email === `member${D}`);
    const res = await app.request(`/api/admin/audit-logs/export?userId=${member?.id}`, {
      headers: { Cookie: ownerCookie },
    });
    const csv = await res.text();
    expect(csv).toContain('"Member"');
    expect(csv).not.toContain('"Owner"');
  });

  it("CSV の値を数式として実行させない", () => {
    expect(csvCell("=1+1")).toBe(`"'=1+1"`);
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell(null)).toBe('""');
  });
});
