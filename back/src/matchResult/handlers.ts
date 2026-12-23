// 試合結果の取得・作成・更新・削除

import { getTableColumns } from "drizzle-orm";
import { and, count, gte, lte, ne, sql } from "drizzle-orm";
import type { Context } from "hono";
import { setAuditDetail } from "../utils/auditLog.js";
import { desc, eq, z } from "../index.js";
import {
  admin,
  buildPagination,
  db,
  deleteFromS3,
  matchResults,
  parsePage,
  processImageUpload,
  TABLE_MAX_EDGE,
  toMediaUrl,
} from "../shared/index.js";
import { RECENT_MIN, recentRange } from "./recent.js";
import {
  createMatchResultSchema,
  opponentAndSetsSchema,
  toFieldErrors,
  updateMatchResultSchema,
} from "./schemas.js";

// uuid 型の列に形式外の文字列を渡すと Postgres が例外を投げ 500 になるため、先に形だけ検証する
const idSchema = z.guid();

const NOT_FOUND = "試合結果が見つかりません。";

// 試合日の新しい順。同じ日に複数試合あるときは後から登録したものを先にする
const ORDER = [desc(matchResults.played_on), desc(matchResults.created_at)];

const selectWithAdminName = () =>
  db
    .select({ ...getTableColumns(matchResults), admin_name: admin.name })
    .from(matchResults)
    .leftJoin(admin, eq(matchResults.admin_id, admin.id));

type Row = Awaited<ReturnType<ReturnType<typeof selectWithAdminName>["execute"]>>[number];

// S3のパスは返さず、期限つきの画像URLにして返す
const toImageUrls = async ({ bracket_img, prelim_img }: Pick<Row, "bracket_img" | "prelim_img">) => {
  const [bracket_img_url, prelim_img_url] = await Promise.all([
    toMediaUrl(bracket_img),
    toMediaUrl(prelim_img),
  ]);
  return { bracket_img_url, prelim_img_url };
};

const toResponse = async ({ bracket_img, prelim_img, ...row }: Row) => ({
  ...row,
  ...(await toImageUrls({ bracket_img, prelim_img })),
  admin_name: row.admin_name ?? "元管理者",
});

/** 画像URLを作る。DBの変更は済んでいるので、作れなくても利用者の操作は成功として扱い、URLは null にする */
const toMediaUrlOrNull = async (path: string | null): Promise<string | null> => {
  try {
    return await toMediaUrl(path);
  } catch (err) {
    console.error("試合結果の画像URLを作れませんでした", err);
    return null;
  }
};

/** 作成・更新の応答。admin_name は持たない */
const toSavedResponse = async ({
  bracket_img,
  prelim_img,
  ...row
}: typeof matchResults.$inferSelect) => {
  const [bracket_img_url, prelim_img_url] = await Promise.all([
    toMediaUrlOrNull(bracket_img),
    toMediaUrlOrNull(prelim_img),
  ]);
  return { ...row, bracket_img_url, prelim_img_url };
};

/** 過去1年の試合結果。RECENT_MIN 件に満たなければさかのぼって補う。まだ来ていない日付の大会は含めない */
async function selectRecent(): Promise<Row[]> {
  const { since, today } = recentRange();
  const untilToday = lte(matchResults.played_on, today);
  const withinYear = await selectWithAdminName()
    .where(and(gte(matchResults.played_on, since), untilToday))
    .orderBy(...ORDER);
  if (withinYear.length >= RECENT_MIN) return withinYear;
  return selectWithAdminName().where(untilToday).orderBy(...ORDER).limit(RECENT_MIN);
}

/** リクエストボディをJSONとして読む（不正なら null） */
async function readJson(c: Context): Promise<unknown | null> {
  try {
    return await c.req.json();
  } catch {
    return null;
  }
}

// GET /api/match-results — 一覧（誰でも閲覧可。試合日の新しい順・10件ずつ）
//   ?level=major … 全国大会・東海大会だけ。全国大会を先に並べる
//   ?period=recent … 過去1年分。少ないときはさかのぼって補う（recent.ts）。ページ送りは無い
export async function getAll(c: Context) {
  if (c.req.query("period") === "recent") {
    const recent = await selectRecent();
    return c.json(
      {
        success: true,
        data: await Promise.all(recent.map(toResponse)),
        pagination: buildPagination(1, Math.max(recent.length, 1), recent.length),
      },
      200,
    );
  }

  const { page, limit, offset } = parsePage(c);
  const majorOnly = c.req.query("level") === "major";
  const where = majorOnly ? ne(matchResults.tournament_level, "other") : undefined;
  const order = majorOnly
    ? [desc(sql`${matchResults.tournament_level} = 'national'`), ...ORDER]
    : ORDER;

  const [rows, totalResult] = await Promise.all([
    selectWithAdminName().where(where).orderBy(...order).limit(limit).offset(offset),
    db.select({ total: count() }).from(matchResults).where(where),
  ]);
  const total = Number(totalResult[0]?.total ?? 0);

  return c.json(
    {
      success: true,
      data: await Promise.all(rows.map(toResponse)),
      pagination: buildPagination(page, limit, total),
    },
    200,
  );
}

// GET /api/match-results/:id — 詳細（誰でも閲覧可）
export async function getById(c: Context) {
  const parsed = idSchema.safeParse(c.req.param("id"));
  if (!parsed.success) return c.json({ success: false, errors: NOT_FOUND }, 404);

  const rows = await selectWithAdminName().where(eq(matchResults.id, parsed.data));
  const row = rows[0];
  if (!row) return c.json({ success: false, errors: NOT_FOUND }, 404);

  return c.json({ success: true, data: await toResponse(row) }, 200);
}

// POST /api/match-results — 作成（admin 以上）
export async function create(c: Context) {
  const user = c.get("user") as { id: string };

  const body = await readJson(c);
  if (body === null) {
    return c.json({ success: false, errors: "リクエストのJSON形式が不正です" }, 400);
  }
  const result = createMatchResultSchema.safeParse(body);
  if (!result.success) {
    return c.json({ success: false, errors: toFieldErrors(result.error) }, 400);
  }

  const { tournament_result, opponent_name, sets, ...rest } = result.data;
  const inserted = await db
    .insert(matchResults)
    .values({
      ...rest,
      tournament_result: tournament_result ?? null,
      opponent_name: opponent_name ?? null,
      sets: sets ?? [],
      admin_id: user.id,
    })
    .returning();

  return c.json(
    {
      success: true,
      message: "試合結果を登録しました。",
      data: await toSavedResponse(inserted[0]!),
    },
    200,
  );
}

// PATCH /api/match-results/:id — 更新（admin 以上。送ったフィールドだけ変える）
export async function update(c: Context) {
  const parsed = idSchema.safeParse(c.req.param("id"));
  if (!parsed.success) return c.json({ success: false, errors: NOT_FOUND }, 404);
  const id = parsed.data;

  const body = await readJson(c);
  if (body === null) {
    return c.json({ success: false, errors: "リクエストのJSON形式が不正です" }, 400);
  }
  const result = updateMatchResultSchema.safeParse(body);
  if (!result.success) {
    return c.json({ success: false, errors: toFieldErrors(result.error) }, 400);
  }

  // undefined（送られていない項目）は変更しない。大会成績の null・空文字は「成績なし」に戻す
  const { opponent_name: _opponent, sets: _sets, ...simpleFields } = result.data;
  const changes: Partial<typeof matchResults.$inferInsert> = {};
  for (const [key, value] of Object.entries(simpleFields)) {
    if (value !== undefined) Object.assign(changes, { [key]: value });
  }
  const sent = typeof body === "object" ? (body as Record<string, unknown>) : {};
  if ("tournament_result" in sent && result.data.tournament_result === undefined) {
    changes.tournament_result = null;
  }

  // 対戦相手と得点は組み合わせで意味を持つため、片方だけの変更は受け付けない
  const sendsOpponent = "opponent_name" in sent;
  const sendsSets = "sets" in sent;
  if (sendsOpponent !== sendsSets) {
    return c.json(
      {
        success: false,
        errors: [
          {
            field: sendsOpponent ? "sets" : "opponent_name",
            message: "対戦相手と得点（sets）は一緒に送ってください。",
          },
        ],
      },
      400,
    );
  }
  if (sendsSets) {
    const pair = opponentAndSetsSchema.safeParse({
      opponent_name: sent.opponent_name,
      sets: sent.sets,
    });
    if (!pair.success) {
      return c.json({ success: false, errors: toFieldErrors(pair.error) }, 400);
    }
    changes.opponent_name = pair.data.opponent_name ?? null;
    changes.sets = pair.data.sets;
  }
  if (Object.keys(changes).length === 0) {
    return c.json({ success: false, errors: "変更する項目がありません。" }, 400);
  }

  const updated = await db
    .update(matchResults)
    .set({ ...changes, updated_at: new Date() })
    .where(eq(matchResults.id, id))
    .returning();
  if (!updated[0]) return c.json({ success: false, errors: NOT_FOUND }, 404);

  return c.json(
    {
      success: true,
      message: "試合結果を更新しました。",
      data: await toSavedResponse(updated[0]),
    },
    200,
  );
}

// DELETE /api/match-results/:id — 削除（admin 以上）
export async function remove(c: Context) {
  const parsed = idSchema.safeParse(c.req.param("id"));
  if (!parsed.success) return c.json({ success: false, errors: NOT_FOUND }, 404);

  const deleted = await db
    .delete(matchResults)
    .where(eq(matchResults.id, parsed.data))
    .returning();
  const row = deleted[0];
  if (!row) return c.json({ success: false, errors: NOT_FOUND }, 404);
  setAuditDetail(c, `「${row.tournament_name}」（${row.played_on}）`);
  await deleteImages([row.bracket_img, row.prelim_img]);

  return c.json({ success: true, message: "試合結果を削除しました。" }, 200);
}

// 画像の種類（URLの :kind）→ 列
const IMAGE_COLUMNS = { bracket: "bracket_img", prelim: "prelim_img" } as const;
const IMAGE_LABELS = { bracket: "トーナメント表", prelim: "予選の試合表" } as const;
const imageKindSchema = z.enum(["bracket", "prelim"]);

/** 使わなくなった画像をS3から消す。DBの変更は済んでいるので、失敗しても利用者の操作は成功として扱う */
async function deleteImages(paths: (string | null)[]): Promise<void> {
  const targets = paths.filter((path): path is string => path !== null);
  const results = await Promise.allSettled(targets.map((path) => deleteFromS3(path)));
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("試合結果の画像をS3から削除できませんでした", result.reason);
    }
  }
}

/** 画像の列を書き換え、前の画像を消す。対象の試合結果が無ければ null */
async function replaceImage(
  id: string,
  kind: z.infer<typeof imageKindSchema>,
  path: string | null,
) {
  const column = IMAGE_COLUMNS[kind];
  const result = await db.transaction(async (tx) => {
    // 同時に差し替えても前の画像を消し忘れないよう、行をロックしてから前のパスを読む
    const [before] = await tx
      .select()
      .from(matchResults)
      .where(eq(matchResults.id, id))
      .for("update");
    if (!before) return null;
    const [row] = await tx
      .update(matchResults)
      .set({ [column]: path, updated_at: new Date() })
      .where(eq(matchResults.id, id))
      .returning();
    return row ? { row, oldPath: before[column] } : null;
  });
  if (!result) return null;
  await deleteImages([result.oldPath]);
  return result.row;
}

// POST /api/match-results/:id/images/:kind — トーナメント表・予選の試合表の画像を登録・差し替え（admin 以上）
export async function uploadImage(c: Context) {
  const id = idSchema.safeParse(c.req.param("id"));
  const kind = imageKindSchema.safeParse(c.req.param("kind"));
  if (!id.success || !kind.success) {
    return c.json({ success: false, errors: NOT_FOUND }, 404);
  }
  // 無い試合結果のために画像を変換・保存しないよう、先に確かめる
  const [existing] = await db
    .select({ name: matchResults.tournament_name })
    .from(matchResults)
    .where(eq(matchResults.id, id.data));
  if (!existing) return c.json({ success: false, errors: NOT_FOUND }, 404);
  const label = IMAGE_LABELS[kind.data];
  setAuditDetail(c, `「${existing.name}」の${label}`);

  const body = await c.req.parseBody();
  const file = body["image"];
  if (!(file instanceof File)) {
    return c.json({ success: false, errors: `${label}の画像を選んでください。` }, 400);
  }
  const uploaded = await processImageUpload(
    file,
    `match-results/${id.data}/${kind.data}-${crypto.randomUUID()}`,
    TABLE_MAX_EDGE,
  );
  if (!uploaded.success) {
    return c.json({ success: false, errors: `${label}: ${uploaded.error}` }, uploaded.status);
  }

  let row: Awaited<ReturnType<typeof replaceImage>>;
  try {
    row = await replaceImage(id.data, kind.data, uploaded.path);
  } catch (err) {
    await deleteImages([uploaded.path]);
    throw err;
  }
  if (!row) {
    await deleteImages([uploaded.path]);
    return c.json({ success: false, errors: NOT_FOUND }, 404);
  }
  return c.json(
    { success: true, message: `${label}を登録しました。`, data: await toSavedResponse(row) },
    200,
  );
}

// DELETE /api/match-results/:id/images/:kind — 画像だけを外す（admin 以上）
export async function removeImage(c: Context) {
  const id = idSchema.safeParse(c.req.param("id"));
  const kind = imageKindSchema.safeParse(c.req.param("kind"));
  if (!id.success || !kind.success) {
    return c.json({ success: false, errors: NOT_FOUND }, 404);
  }
  const row = await replaceImage(id.data, kind.data, null);
  if (!row) return c.json({ success: false, errors: NOT_FOUND }, 404);
  const label = IMAGE_LABELS[kind.data];
  setAuditDetail(c, `「${row.tournament_name}」の${label}`);
  return c.json(
    { success: true, message: `${label}を外しました。`, data: await toSavedResponse(row) },
    200,
  );
}
