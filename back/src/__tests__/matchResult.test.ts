// 試合結果API 統合テスト

import { describe, it, expect, beforeEach, vi } from "vitest";
import { app } from "../app.js";
import { recentRange } from "../matchResult/recent.js";
import { cleanDb } from "./setup.js";
import { registerAndLogin } from "./testHelpers.js";

// ハンドラと同じ経路で S3 関数を参照する。isolate:false では他ファイルが先に
// db/s3.js を読み込むと、ここで直接 import したものとハンドラが呼ぶものが別物になりうる
const s3 = () => import("../shared/index.js");

const D = "@match.test";
const ORIGIN = "http://localhost:3000";

beforeEach(async () => {
  await cleanDb();
});

const setupOwner = () => registerAndLogin("Owner", `owner${D}`);

const json = (cookie: string) => ({
  "Content-Type": "application/json",
  Cookie: cookie,
});

const validBody = {
  tournament_name: "西尾市長杯ドッジボール大会",
  tournament_result: "ベスト8",
  played_on: "2026-10-04",
  opponent_name: "元江別レッド・ソルジャー",
  sets: [
    { our_score: 9, opponent_score: 8 },
    { our_score: 5, opponent_score: 7 },
    { our_score: 6, opponent_score: 4 },
  ],
};

type MatchResult = Omit<typeof validBody, "opponent_name"> & {
  id: string;
  tournament_result: string | null;
  opponent_name: string | null;
  admin_name: string;
};

async function create(cookie: string, overrides: Record<string, unknown> = {}) {
  const res = await app.request("/api/match-results", {
    method: "POST",
    headers: json(cookie),
    body: JSON.stringify({ ...validBody, ...overrides }),
  });
  if (res.status !== 200) {
    throw new Error(`create failed: ${res.status} ${await res.text()}`);
  }
  return ((await res.json()) as { data: MatchResult }).data;
}

describe("POST /api/match-results", () => {
  it("admin 以上は登録でき、未ログインでも一覧・詳細を見られる", async () => {
    const cookie = await setupOwner();
    const created = await create(cookie);
    expect(created.tournament_result).toBe("ベスト8");

    const list = await app.request("/api/match-results");
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as {
      data: MatchResult[];
      pagination: { total: number };
    };
    expect(listBody.pagination.total).toBe(1);
    expect(listBody.data[0]).toMatchObject({ ...validBody, admin_name: "Owner" });

    const detail = await app.request(`/api/match-results/${created.id}`);
    expect(detail.status).toBe(200);
  });

  it("大会成績は省略・空文字・null なら null で保存する", async () => {
    const cookie = await setupOwner();
    expect((await create(cookie, { tournament_result: undefined })).tournament_result).toBeNull();
    expect((await create(cookie, { tournament_result: "" })).tournament_result).toBeNull();
    // 管理画面のフォームは、空欄を null で送る
    expect((await create(cookie, { tournament_result: null })).tournament_result).toBeNull();
  });

  it("対戦相手は任意で、省略・空文字・null なら対戦相手なし（得点も空）で保存する", async () => {
    const cookie = await setupOwner();
    for (const opponent of [undefined, "", null]) {
      const created = await create(cookie, { opponent_name: opponent, sets: undefined });
      expect(created.opponent_name).toBeNull();
      expect(created.sets).toEqual([]);
    }
  });

  it("得点は1セットだけでも登録できる（3位決定戦など）", async () => {
    const cookie = await setupOwner();
    const created = await create(cookie, { sets: [{ our_score: 3, opponent_score: 1 }] });
    expect(created.sets).toEqual([{ our_score: 3, opponent_score: 1 }]);
  });

  it("未ログインは 401、member は 403", async () => {
    await setupOwner();
    const anon = await app.request("/api/match-results", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validBody),
    });
    expect(anon.status).toBe(401);

    const member = await registerAndLogin("Member", `member${D}`);
    const res = await app.request("/api/match-results", {
      method: "POST",
      headers: json(member),
      body: JSON.stringify(validBody),
    });
    expect(res.status).toBe(403);
  });

  it.each([
    ["大会名が空", { tournament_name: "" }],
    ["対戦相手があるのに得点が無い", { sets: [] }],
    ["対戦相手があるのに得点を省略", { sets: undefined }],
    ["対戦相手が無いのに得点がある", { opponent_name: "" }],
    ["得点が4セット", { sets: [...validBody.sets, { our_score: 1, opponent_score: 0 }] }],
    ["得点がマイナス", { sets: [{ our_score: -1, opponent_score: 0 }] }],
    ["得点が小数", { sets: [{ our_score: 1, opponent_score: 1.5 }] }],
    ["得点が上限超え", { sets: [{ our_score: 1000, opponent_score: 0 }] }],
    ["得点が文字列", { sets: [{ our_score: "9", opponent_score: 0 }] }],
    ["得点が配列でない", { sets: { our_score: 9, opponent_score: 8 } }],
    ["対戦相手が長すぎる", { opponent_name: "あ".repeat(51) }],
    ["試合日の形式違い", { played_on: "2026/10/04" }],
    ["大会成績が長すぎる", { tournament_result: "あ".repeat(31) }],
  ])("%s は 400", async (_label, overrides) => {
    const cookie = await setupOwner();
    const res = await app.request("/api/match-results", {
      method: "POST",
      headers: json(cookie),
      body: JSON.stringify({ ...validBody, ...overrides }),
    });
    expect(res.status).toBe(400);
  });
});

describe("GET /api/match-results", () => {
  it("試合日の新しい順に並ぶ（登録順ではない）", async () => {
    const cookie = await setupOwner();
    await create(cookie, { played_on: "2026-09-01", opponent_name: "A" });
    await create(cookie, { played_on: "2026-10-04", opponent_name: "B" });
    await create(cookie, { played_on: "2026-08-15", opponent_name: "C" });

    const res = await app.request("/api/match-results");
    const body = (await res.json()) as { data: MatchResult[] };
    expect(body.data.map((r) => r.opponent_name)).toEqual(["B", "A", "C"]);
  });

  it("存在しないID・UUIDでないIDは 404", async () => {
    for (const id of [crypto.randomUUID(), "not-a-uuid"]) {
      const res = await app.request(`/api/match-results/${id}`);
      expect(res.status).toBe(404);
    }
  });
});

describe("PATCH /api/match-results/:id", () => {
  it("送った項目だけ変わり、大会成績は null で消せる", async () => {
    const cookie = await setupOwner();
    const created = await create(cookie);

    const res = await app.request(`/api/match-results/${created.id}`, {
      method: "PATCH",
      headers: json(cookie),
      body: JSON.stringify({ played_on: "2026-10-05", tournament_result: null }),
    });
    expect(res.status).toBe(200);
    const updated = ((await res.json()) as { data: MatchResult }).data;
    expect(updated).toMatchObject({
      played_on: "2026-10-05",
      tournament_result: null,
      opponent_name: validBody.opponent_name,
      sets: validBody.sets,
    });
  });

  it("対戦相手と得点は一緒に変えられ、両方消すと対戦相手なしになる", async () => {
    const cookie = await setupOwner();
    const created = await create(cookie);

    const patch = (body: Record<string, unknown>) =>
      app.request(`/api/match-results/${created.id}`, {
        method: "PATCH",
        headers: json(cookie),
        body: JSON.stringify(body),
      });

    const changed = await patch({ opponent_name: "B", sets: [{ our_score: 2, opponent_score: 0 }] });
    expect(changed.status).toBe(200);
    expect(((await changed.json()) as { data: MatchResult }).data).toMatchObject({
      opponent_name: "B",
      sets: [{ our_score: 2, opponent_score: 0 }],
    });

    const cleared = await patch({ opponent_name: null, sets: [] });
    expect(cleared.status).toBe(200);
    expect(((await cleared.json()) as { data: MatchResult }).data).toMatchObject({
      opponent_name: null,
      sets: [],
    });
  });

  it.each([
    ["対戦相手だけ", { opponent_name: "B" }],
    ["得点だけ", { sets: [{ our_score: 1, opponent_score: 0 }] }],
    ["対戦相手を消して得点を残す", { opponent_name: null, sets: [{ our_score: 1, opponent_score: 0 }] }],
    ["得点を空にして対戦相手を残す", { opponent_name: "B", sets: [] }],
  ])("%s を送ると 400", async (_label, body) => {
    const cookie = await setupOwner();
    const created = await create(cookie);
    const res = await app.request(`/api/match-results/${created.id}`, {
      method: "PATCH",
      headers: json(cookie),
      body: JSON.stringify(body),
    });
    expect(res.status).toBe(400);
  });

  it("何も送らないと 400、存在しないIDは 404", async () => {
    const cookie = await setupOwner();
    const created = await create(cookie);

    const empty = await app.request(`/api/match-results/${created.id}`, {
      method: "PATCH",
      headers: json(cookie),
      body: JSON.stringify({}),
    });
    expect(empty.status).toBe(400);

    const missing = await app.request(`/api/match-results/${crypto.randomUUID()}`, {
      method: "PATCH",
      headers: json(cookie),
      body: JSON.stringify({ played_on: "2026-10-05" }),
    });
    expect(missing.status).toBe(404);
  });
});

describe("DELETE /api/match-results/:id", () => {
  it("削除すると詳細が 404 になる", async () => {
    const cookie = await setupOwner();
    const created = await create(cookie);

    const res = await app.request(`/api/match-results/${created.id}`, {
      method: "DELETE",
      headers: json(cookie),
    });
    expect(res.status).toBe(200);

    const detail = await app.request(`/api/match-results/${created.id}`);
    expect(detail.status).toBe(404);
  });
});

// 1×1 の PNG（sharp が読める最小の画像）
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
const imageForm = (name = "bracket.png") => {
  const form = new FormData();
  form.append("image", new File([PNG_1X1], name, { type: "image/png" }));
  return form;
};

describe("大会の種類（tournament_level）", () => {
  it("省略すると other になり、決まった値以外は 400", async () => {
    const cookie = await setupOwner();
    expect(await create(cookie)).toMatchObject({ tournament_level: "other" });
    const res = await app.request("/api/match-results", {
      method: "POST",
      headers: json(cookie),
      body: JSON.stringify({ ...validBody, tournament_level: "world" }),
    });
    expect(res.status).toBe(400);
  });

  it("?level=major は全国・東海だけを、日付が古くても全国を先にして返す", async () => {
    const cookie = await setupOwner();
    await create(cookie, { tournament_name: "市大会" });
    await create(cookie, {
      tournament_name: "東海",
      tournament_level: "tokai",
      played_on: "2026-09-01",
    });
    await create(cookie, {
      tournament_name: "全国",
      tournament_level: "national",
      played_on: "2024-08-01",
    });
    const res = await app.request("/api/match-results?level=major");
    const body = (await res.json()) as { data: MatchResult[]; pagination: { total: number } };
    expect(body.data.map((r) => r.tournament_name)).toEqual(["全国", "東海"]);
    expect(body.pagination.total).toBe(2);
  });

  it("更新で種類だけを変えられる", async () => {
    const cookie = await setupOwner();
    const { id } = await create(cookie);
    const res = await app.request(`/api/match-results/${id}`, {
      method: "PATCH",
      headers: json(cookie),
      body: JSON.stringify({ tournament_level: "national" }),
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { data: unknown }).data).toMatchObject({
      tournament_level: "national",
      tournament_name: validBody.tournament_name,
    });
  });
});

describe("過去1年の実績（?period=recent）", () => {
  /** 日本時間の今日から days 日後（負なら前）の日付 */
  const dayFromToday = (days: number) => {
    const date = new Date(`${recentRange().today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };
  const recentDates = async () => {
    const res = await app.request("/api/match-results?period=recent");
    expect(res.status).toBe(200);
    return ((await res.json()) as { data: MatchResult[] }).data.map((r) => r.played_on);
  };

  it("範囲は日本時間の今日から数える。2月29日の1年前は2月28日にする", () => {
    // UTC では 12/18、日本時間では 12/19
    expect(recentRange(new Date("2026-12-18T15:30:00Z"))).toEqual({
      since: "2025-12-19",
      today: "2026-12-19",
    });
    expect(recentRange(new Date("2028-02-29T03:00:00Z")).since).toBe("2027-02-28");
  });

  it("過去1年に5件以上あれば全件を返し、1年より前とまだ来ていない日付は出さない", async () => {
    const cookie = await setupOwner();
    for (let i = 0; i < 12; i++) await create(cookie, { played_on: dayFromToday(-i) });
    await create(cookie, { played_on: "2020-01-01" });
    await create(cookie, { played_on: dayFromToday(1) });
    expect(await recentDates()).toEqual(Array.from({ length: 12 }, (_, i) => dayFromToday(-i)));
  });

  it("5件に満たなければ、新しい順に5件までさかのぼる。まだ来ていない日付は数えない", async () => {
    const cookie = await setupOwner();
    const older = ["2022-06-01", "2021-06-01", "2020-06-01", "2019-06-01", "2018-06-01"];
    for (const played_on of [dayFromToday(1), dayFromToday(-1), ...older]) {
      await create(cookie, { played_on });
    }
    expect(await recentDates()).toEqual([dayFromToday(-1), ...older.slice(0, 4)]);
  });
});

describe("トーナメント表・予選の試合表の画像", () => {
  it("登録・差し替え・取り外しができ、使わなくなった画像はS3から消す", async () => {
    const { deleteFromS3 } = await s3();
    const cookie = await setupOwner();
    const { id } = await create(cookie);
    const upload = async (kind: string) => {
      const res = await app.request(`/api/match-results/${id}/images/${kind}`, {
        method: "POST",
        headers: { Cookie: cookie, Origin: ORIGIN },
        body: imageForm(),
      });
      expect(res.status).toBe(200);
      return ((await res.json()) as { data: Record<string, string | null> }).data;
    };
    const first = await upload("bracket");
    expect(first.bracket_img_url).toContain(`match-results/${id}/bracket-`);
    expect(first.prelim_img_url).toBeNull();
    expect(first).not.toHaveProperty("bracket_img");

    vi.mocked(deleteFromS3).mockClear();
    const second = await upload("bracket");
    expect(second.bracket_img_url).not.toBe(first.bracket_img_url);
    expect(deleteFromS3).toHaveBeenCalledTimes(1);
    await upload("prelim");

    const removed = await app.request(`/api/match-results/${id}/images/bracket`, {
      method: "DELETE",
      headers: { Cookie: cookie, Origin: ORIGIN },
    });
    expect(removed.status).toBe(200);
    const detail = await app.request(`/api/match-results/${id}`);
    const { data } = (await detail.json()) as { data: Record<string, string | null> };
    expect(data.bracket_img_url).toBeNull();
    expect(data.prelim_img_url).toContain("prelim-");

    vi.mocked(deleteFromS3).mockClear();
    await app.request(`/api/match-results/${id}`, {
      method: "DELETE",
      headers: { Cookie: cookie, Origin: ORIGIN },
    });
    expect(deleteFromS3).toHaveBeenCalledTimes(1);
  });

  it("保存後に画像URLを作れなくても、登録・更新・取り外しは成功として返す", async () => {
    const { getPresignedDownloadUrl } = await s3();
    const cookie = await setupOwner();
    const { id } = await create(cookie);
    const path = `/api/match-results/${id}`;
    const upload = (kind: string) =>
      app.request(`${path}/images/${kind}`, {
        method: "POST",
        headers: { Cookie: cookie, Origin: ORIGIN },
        body: imageForm(),
      });
    expect((await upload("prelim")).status).toBe(200);

    const sign = vi.mocked(getPresignedDownloadUrl);
    const original = sign.getMockImplementation();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    sign.mockRejectedValue(new Error("署名に失敗"));
    try {
      const responses = [
        await upload("bracket"),
        await app.request(path, {
          method: "PATCH",
          headers: json(cookie),
          body: JSON.stringify({ tournament_name: "変更後の大会" }),
        }),
        await app.request(`${path}/images/bracket`, {
          method: "DELETE",
          headers: { Cookie: cookie, Origin: ORIGIN },
        }),
      ];
      for (const res of responses) {
        expect(res.status).toBe(200);
        const { data } = (await res.json()) as { data: Record<string, string | null> };
        expect(data.prelim_img_url).toBeNull();
      }
      expect(log).toHaveBeenCalled();
    } finally {
      sign.mockImplementation(original!);
      log.mockRestore();
    }

    const detail = await app.request(path);
    const { data } = (await detail.json()) as { data: Record<string, string | null> };
    expect(data.tournament_name).toBe("変更後の大会");
    expect(data.bracket_img_url).toBeNull();
    expect(data.prelim_img_url).toContain("prelim-");
  });

  it("未ログインは 401、画像以外・画像なしは 400、知らない種類・無い試合結果は 404", async () => {
    const cookie = await setupOwner();
    const { id } = await create(cookie);
    const send = async (path: string, body: FormData, headers: Record<string, string>) =>
      (await app.request(`/api/match-results/${path}`, { method: "POST", headers: { Origin: ORIGIN, ...headers }, body })).status;
    const auth = { Cookie: cookie };
    expect(await send(`${id}/images/bracket`, imageForm(), {})).toBe(401);
    expect(await send(`${id}/images/bracket`, imageForm("table.pdf"), auth)).toBe(400);
    expect(await send(`${id}/images/bracket`, new FormData(), auth)).toBe(400);
    expect(await send(`${id}/images/other`, imageForm(), auth)).toBe(404);
    expect(await send(`${crypto.randomUUID()}/images/bracket`, imageForm(), auth)).toBe(404);
  });
});
