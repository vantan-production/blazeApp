// 公開サイトの「過去1年の実績」に出す試合結果の選び方

/** 過去1年の件数がこれより少なければ、1年より前の結果で補う */
export const RECENT_MIN = 5;
/** 一度に返す件数の上限（1年でこれを超えることはまず無い） */
export const RECENT_FETCH_LIMIT = 50;

/** 日本時間の今日からちょうど1年前の日付（YYYY-MM-DD） */
export function oneYearAgo(now: Date = new Date()): string {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(now);
  const [year, month, day] = today.split("-");
  // 2月29日の1年前（存在しない2月29日）も、文字列の比較では2月28日と3月1日の間になるので問題ない
  return `${Number(year) - 1}-${month}-${day}`;
}

/** 試合日の新しい順に並んだ結果から、過去1年分（少なければ新しい順に RECENT_MIN 件）を選ぶ */
export function pickRecent<T extends { played_on: string }>(rows: T[], now?: Date): T[] {
  const since = oneYearAgo(now);
  const withinYear = rows.filter((row) => row.played_on >= since);
  return withinYear.length >= RECENT_MIN ? withinYear : rows.slice(0, RECENT_MIN);
}
