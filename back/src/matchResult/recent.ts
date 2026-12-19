// 公開サイトの「過去1年の実績」に出す試合結果の選び方

/** 過去1年の件数がこれより少なければ、1年より前の結果で補う */
export const RECENT_MIN = 5;

/** 「過去1年」の範囲（日本時間の今日と、ちょうど1年前の日付。どちらも YYYY-MM-DD） */
export function recentRange(now: Date = new Date()): { since: string; today: string } {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(now);
  const [year, month, day] = today.split("-");
  // 2月29日の1年前は実在しない日付になり、Postgres の date 型と比べられないため 2月28日にする
  const sinceDay = month === "02" && day === "29" ? "28" : day;
  return { since: `${Number(year) - 1}-${month}-${sinceDay}`, today };
}
