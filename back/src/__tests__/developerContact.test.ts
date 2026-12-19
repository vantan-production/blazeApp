// 開発担当への質問（POST /api/developer-contact）統合テスト
// 実送信は NODE_ENV=test でスキップされるため、mailTransport.send を spyOn して宛先と中身を検証する

import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { app } from "../app.js";
import { auditLogs } from "../db/schema.js";
import { mailTransport } from "../utils/mail.js";
import { cleanDb, testDb } from "./setup.js";
import { registerAndLogin } from "./testHelpers.js";

const D = "@developer-contact.test";
const ORIGIN = "http://localhost:3000";

let sendSpy: MockInstance<typeof mailTransport.send>;
let ownerCookie: string;

beforeEach(async () => {
  await cleanDb();
  vi.stubEnv("DEVELOPER_CONTACT_EMAIL", "dev1@example.com, dev2@example.com");
  ownerCookie = await registerAndLogin("Owner", `owner${D}`);
  sendSpy = vi.spyOn(mailTransport, "send");
});

afterEach(() => {
  sendSpy.mockRestore();
  vi.unstubAllEnvs();
});

const post = (body: unknown, cookie?: string) =>
  app.request("/api/developer-contact", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: ORIGIN,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  });

describe("POST /api/developer-contact", () => {
  it("関係者も送れて、開発担当の宛先に届き、返信先は質問した人になる", async () => {
    const cookie = await registerAndLogin("Member", `member${D}`, undefined, "member");
    sendSpy.mockClear();

    const res = await post({ body: "写真が<b>開けません</b>\n助けてください" }, cookie);
    expect(res.status).toBe(200);

    expect(sendSpy).toHaveBeenCalledTimes(1);
    const mail = sendSpy.mock.calls[0]?.[0];
    expect(mail?.to).toEqual(["dev1@example.com", "dev2@example.com"]);
    expect(mail?.bcc).toBeUndefined();
    expect(mail?.replyTo).toBe(`member${D}`);
    expect(mail?.html).toContain("関係者");
    // 入力はエスケープし、改行は残す
    expect(mail?.html).toContain("写真が&lt;b&gt;開けません&lt;/b&gt;<br />助けてください");
  });

  it("操作ログには送ったことだけを残し、質問の中身は残さない", async () => {
    await post({ body: "秘密の質問です" }, ownerCookie);
    const rows = await testDb.select().from(auditLogs);
    const row = rows.find((r) => r.action === "開発担当に質問を送信");
    expect(row).toMatchObject({ user_name: "Owner", status: 200 });
    expect(JSON.stringify(row)).not.toContain("秘密の質問です");
  });

  it("ログインしていなければ 401、本文が空なら 400 で、メールは送らない", async () => {
    expect((await post({ body: "質問" })).status).toBe(401);
    expect((await post({ body: "" }, ownerCookie)).status).toBe(400);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it("宛先が未設定なら 503 を返す（送れたように見せない）", async () => {
    vi.stubEnv("DEVELOPER_CONTACT_EMAIL", " , ");
    expect((await post({ body: "質問" }, ownerCookie)).status).toBe(503);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it("同じ質問の送り直しは同じ冪等キーになり、違う質問では変わる", async () => {
    for (const body of ["同じ質問", "同じ質問", "別の質問"]) await post({ body }, ownerCookie);
    const keys = sendSpy.mock.calls.map(([, options]) => options?.idempotencyKey);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it("メールを送れなければ 502 を返す", async () => {
    sendSpy.mockResolvedValueOnce({ error: { message: "down" } });
    expect((await post({ body: "質問" }, ownerCookie)).status).toBe(502);
  });
});
