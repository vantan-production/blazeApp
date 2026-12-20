// 見本専用サイト（demo/sample-site ブランチ）用。back に接続せず、同梱した仮データを返す。
// このブランチは main / dev にマージしない。
import data from "./data.json";

type Item = { id: string; tournament_level?: string };
const lists = data as unknown as Record<string, Item[]>;
const LIMIT = 10;

const json = (body: unknown, status = 200) => Response.json(body, { status });

/** back の公開API（一覧・詳細の GET）と同じ形の応答を仮データから作る。fetch の代わりに使う */
export async function sampleFetch(
	input: string,
	_init?: RequestInit,
): Promise<Response> {
	const url = new URL(input, "http://sample.invalid");
	const [, , resource, id] = url.pathname.split("/");
	const all = lists[resource];
	if (!all) return json({ success: false, errors: "見つかりません" }, 404);

	if (id) {
		const item = all.find((entry) => entry.id === id);
		return item
			? json({ success: true, data: item })
			: json({ success: false, errors: "見つかりません" }, 404);
	}

	let items = [...all];
	if (url.searchParams.get("level") === "major") {
		const rank = (item: Item) => (item.tournament_level === "national" ? 0 : 1);
		items = items
			.filter((item) => item.tournament_level !== "other")
			.sort((a, b) => rank(a) - rank(b));
	}
	if (url.searchParams.get("order") === "asc") items.reverse();
	const page = Number(url.searchParams.get("page") ?? 1);
	return json({
		success: true,
		data: items.slice((page - 1) * LIMIT, page * LIMIT),
		pagination: {
			page,
			limit: LIMIT,
			total: items.length,
			totalPages: Math.ceil(items.length / LIMIT),
		},
	});
}
