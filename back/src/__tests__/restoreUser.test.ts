// オーナーによる削除済みアカウントの確認・復元の統合テスト

import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../app.js";
import { admin } from "../db/schema.js";
import { cleanDb, testDb } from "./setup.js";
import { getUsers, login, registerAndLogin } from "./testHelpers.js";

const D = "@restore.test";
const PW = "Test@Password1!";

type DeletedUser = {
  id: string;
  email: string;
  deleted_by: string | null;
  deleted_by_name: string | null;
};

let ownerCookie: string;

beforeEach(async () => {
  await cleanDb();
  ownerCookie = await registerAndLogin("Owner", `owner${D}`);
});

const idOf = async (email: string): Promise<string> => {
  const id = (await getUsers(ownerCookie)).find((u) => u.email === email)?.id;
  if (!id) throw new Error(`${email} が見つかりません`);
  return id;
};

const post = (path: string, cookie: string) =>
  app.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
  });

const listDeleted = async (cookie = ownerCookie) => {
  const res = await app.request("/api/admin/deleted-users", { headers: { Cookie: cookie } });
  expect(res.status).toBe(200);
  return ((await res.json()) as { data: DeletedUser[] }).data;
};

// オーナーが1人なので、依頼した時点で削除が成立する
async function deleteMember(email: string): Promise<string> {
  await registerAndLogin("Member", email);
  const id = await idOf(email);
  expect((await post(`/api/admin/users/${id}/delete-request`, ownerCookie)).status).toBe(200);
  return id;
}

describe("削除済みアカウントの復元", () => {
  it("誰が削除したかを記録し、オーナーが元に戻すとログインできる", async () => {
    const email = `kicked${D}`;
    const ownerId = await idOf(`owner${D}`);
    const id = await deleteMember(email);

    const [row] = await listDeleted();
    expect(row).toMatchObject({ id, email, deleted_by: ownerId, deleted_by_name: "Owner" });

    expect((await post(`/api/admin/users/${id}/restore`, ownerCookie)).status).toBe(200);
    expect(await listDeleted()).toHaveLength(0);
    expect(await login(email)).toContain("token=");

    const [user] = await testDb.select().from(admin).where(eq(admin.id, id));
    expect(user).toMatchObject({ deleted_at: null, deleted_by: null, deleted_by_owner: false });
  });

  it("自分で削除した場合は本人が記録され、オーナーからも戻せる", async () => {
    const email = `self${D}`;
    const cookie = await registerAndLogin("Self", email);
    const id = await idOf(email);
    const res = await app.request("/api/admin/account-delete", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ password: PW }),
    });
    expect(res.status).toBe(200);

    const [row] = await listDeleted();
    expect(row?.deleted_by).toBe(id);
    expect((await post(`/api/admin/users/${id}/restore`, ownerCookie)).status).toBe(200);
  });

  it("30日を過ぎたアカウントは一覧に出ず、戻せない（404）", async () => {
    const id = await deleteMember(`old${D}`);
    await testDb
      .update(admin)
      .set({ deleted_at: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) })
      .where(eq(admin.id, id));
    expect(await listDeleted()).toHaveLength(0);
    expect((await post(`/api/admin/users/${id}/restore`, ownerCookie)).status).toBe(404);
  });

  it("削除されていないアカウントは 404", async () => {
    await registerAndLogin("Active", `active${D}`);
    const id = await idOf(`active${D}`);
    expect((await post(`/api/admin/users/${id}/restore`, ownerCookie)).status).toBe(404);
  });

  it("owner 以外は一覧も復元も 403", async () => {
    const id = await deleteMember(`target${D}`);
    const cookie = await registerAndLogin("Admin", `admin${D}`, undefined, "admin");
    const list = await app.request("/api/admin/deleted-users", { headers: { Cookie: cookie } });
    expect(list.status).toBe(403);
    expect((await post(`/api/admin/users/${id}/restore`, cookie)).status).toBe(403);
  });

  it("削除済みのメールアドレスを招待すると、元に戻すよう案内する（409）", async () => {
    const email = `reinvite${D}`;
    const id = await deleteMember(email);
    const invite = async () => {
      const res = await app.request("/api/admin/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({ email, role: "member" }),
      });
      expect(res.status).toBe(409);
      return ((await res.json()) as { errors: string }).errors;
    };
    expect(await invite()).toContain("元に戻してください");

    // 30日を過ぎたものは戻せないので、戻すようには案内しない
    await testDb
      .update(admin)
      .set({ deleted_at: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) })
      .where(eq(admin.id, id));
    expect(await invite()).toContain("1時間ほど");
  });
});
