// 新しい問い合わせの管理者向け通知メール（POST /api/inquiry）統合テスト
//
// 実送信は NODE_ENV=test でスキップされるため、mail.ts の送信口（mailTransport.send）を
// spyOn して「誰に」送ろうとしたかを検証する。通知は問い合わせ処理を待たずに送るので、
// 送信が呼ばれるまで vi.waitFor で待つ。

import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { app } from "../app.js";
import { mailTransport } from "../utils/mail.js";
import { cleanDb } from "./setup.js";
import { registerAndLogin } from "./testHelpers.js";

const D = "@inquiry-notification.test";
const ORIGIN = "http://localhost:3000";
const SUBJECT = "【西尾ブレイズ】新しい問い合わせが届きました";

let sendSpy: MockInstance<typeof mailTransport.send>;

beforeEach(async () => {
  await cleanDb();
  sendSpy = vi.spyOn(mailTransport, "send");
});

afterEach(() => {
  sendSpy.mockRestore();
});

async function postInquiry() {
  const fd = new FormData();
  fd.append("name", "佐藤 次郎");
  fd.append("email", "guest@example.com");
  fd.append("title", "入団について");
  fd.append("body", "練習日を教えてください。");
  return app.request("/api/inquiry", { method: "POST", headers: { Origin: ORIGIN }, body: fd });
}

const notificationMails = () =>
  sendSpy.mock.calls.map(([message]) => message).filter((m) => m.subject === SUBJECT);

describe("問い合わせの管理者通知", () => {
  it("owner / admin に bcc で届き、member には届かない", async () => {
    await registerAndLogin("Owner", `owner${D}`);
    await registerAndLogin("Admin", `admin${D}`, undefined, "admin");
    await registerAndLogin("Member", `member${D}`, undefined, "member");

    const res = await postInquiry();
    expect(res.status).toBe(200);
    const { data } = (await res.json()) as { data: { id: string } };

    await vi.waitFor(() => expect(notificationMails()).toHaveLength(1));
    const [mail] = notificationMails();
    expect([...(mail?.bcc ?? [])].sort()).toEqual([`admin${D}`, `owner${D}`].sort());
    // 本文には管理画面の詳細ページへのリンクを入れ、問い合わせ内容そのものは載せない
    expect(mail?.html).toContain(`/admin/inquiry/${data.id}`);
    for (const personal of ["佐藤 次郎", "入団について", "練習日を教えてください。"]) {
      expect(mail?.html).not.toContain(personal);
    }
  });

  it("通知をオフにした人には届かない", async () => {
    const ownerCookie = await registerAndLogin("Owner", `owner2${D}`);
    await registerAndLogin("Admin", `admin2${D}`, undefined, "admin");
    await app.request("/api/notification-settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: ownerCookie, Origin: ORIGIN },
      body: JSON.stringify({ inquiry_email: false }),
    });

    await postInquiry();

    await vi.waitFor(() => expect(notificationMails()).toHaveLength(1));
    expect(notificationMails()[0]?.bcc).toEqual([`admin2${D}`]);
  });
});
