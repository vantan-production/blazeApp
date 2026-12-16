// 操作ログ API（owner専用）
// GET /api/admin/audit-logs               — 一覧（新しい順・10件ずつ。userId / result で絞り込み）
// GET /api/admin/audit-logs/users         — 記録に出てくる人（絞り込みの選択肢。削除済みの人も含む）
// GET /api/admin/audit-logs/export?days=&userId=  — CSV でダウンロード（不具合の調査などで担当者に渡す用）

import { and, count, desc, eq, gte, isNotNull, lt, type SQL } from "drizzle-orm";
import type { Context } from "hono";
import { requireOwner } from "../db/roleGuard.js";
import { auditLogs } from "../db/schema.js";
import { Hono, z } from "../index.js";
import { authToken, buildPagination, db, parsePage } from "../shared/index.js";
import { setAuditDetail } from "../utils/auditLog.js";
import { isUuid } from "../utils/uuidParam.js";

const app = new Hono();

const DAY_MS = 24 * 60 * 60 * 1000;
// メモリを使い切らないための上限。超えたら新しいものだけを出す
const EXPORT_MAX_ROWS = 50_000;

app.get("/api/admin/audit-logs", authToken, requireOwner, async (c: Context) => {
  const { page, limit, offset } = parsePage(c);
  const userId = c.req.query("userId");
  const result = c.req.query("result");

  if (userId !== undefined && !isUuid(userId)) {
    return c.json({ success: false, errors: "userId の形式が正しくありません。" }, 400);
  }

  const conditions: SQL[] = [];
  if (userId) conditions.push(eq(auditLogs.user_id, userId));
  if (result === "success") conditions.push(lt(auditLogs.status, 400));
  if (result === "failure") conditions.push(gte(auditLogs.status, 400));
  const where = and(...conditions);

  const [rows, totals] = await Promise.all([
    db
      .select()
      .from(auditLogs)
      .where(where)
      // 同じ時刻の行がページをまたいで重複・欠落しないよう、id でも並べる
      .orderBy(desc(auditLogs.created_at), desc(auditLogs.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(auditLogs).where(where),
  ]);

  return c.json(
    {
      success: true,
      data: rows,
      pagination: buildPagination(page, limit, Number(totals[0]?.total ?? 0)),
    },
    200,
  );
});

// ユーザー一覧（/api/admin/users）は削除済みの人を返さないので、記録のほうから引く。
// 削除された人の操作も調べられ、本人から開示を求められたときに1人分だけを出せるようにするため
app.get("/api/admin/audit-logs/users", authToken, requireOwner, async (c) => {
  const rows = await db
    .selectDistinctOn([auditLogs.user_id], { id: auditLogs.user_id, name: auditLogs.user_name })
    .from(auditLogs)
    .where(isNotNull(auditLogs.user_id))
    .orderBy(auditLogs.user_id, desc(auditLogs.created_at));
  return c.json({ success: true, total: rows.length, data: rows }, 200);
});

const jstFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  dateStyle: "medium",
  timeStyle: "medium",
});

/**
 * CSV の1セル。名前などは利用者が決められるため、= や + で始まる値を
 * 表計算ソフトが数式として実行しないよう、先頭に ' を付ける
 */
export const csvCell = (value: string | number | null): string => {
  const text = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};

app.get("/api/admin/audit-logs/export", authToken, requireOwner, async (c) => {
  const days = z.coerce.number().int().min(1).max(365).safeParse(c.req.query("days") ?? "30");
  if (!days.success) {
    return c.json({ success: false, errors: "期間は1〜365日で指定してください。" }, 400);
  }
  // 本人から開示を求められたときに、ほかの人の分まで渡さずに済むよう、人でも絞り込める
  const userId = c.req.query("userId");
  if (userId !== undefined && !isUuid(userId)) {
    return c.json({ success: false, errors: "userId の形式が正しくありません。" }, 400);
  }
  setAuditDetail(c, `直近${days.data}日分${userId ? "（1人分）" : ""}`);

  const rows = await db
    .select()
    .from(auditLogs)
    .where(
      and(
        gte(auditLogs.created_at, new Date(Date.now() - days.data * DAY_MS)),
        userId ? eq(auditLogs.user_id, userId) : undefined,
      ),
    )
    .orderBy(desc(auditLogs.created_at), desc(auditLogs.id))
    .limit(EXPORT_MAX_ROWS);

  const header = [
    "日時（日本時間）",
    "名前",
    "権限",
    "操作",
    "補足",
    "結果",
    "ステータス",
    "メソッド",
    "パス",
    "IPアドレス",
    "ユーザーID",
    "リクエストID",
  ];
  const lines = rows.map((row) => [
    jstFormat.format(row.created_at),
    row.user_name,
    row.user_role,
    row.action,
    row.detail,
    row.status < 400 ? "成功" : "失敗",
    row.status,
    row.method,
    row.path,
    row.ip,
    row.user_id,
    row.request_id,
  ]);

  // 先頭の BOM は、Excel で開いたときに日本語が文字化けしないようにするため
  const csv = `﻿${[header, ...lines].map((line) => line.map(csvCell).join(",")).join("\r\n")}\r\n`;
  return c.body(csv, 200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="audit-log-${days.data}days.csv"`,
    "Cache-Control": "no-store",
  });
});

export default app;
