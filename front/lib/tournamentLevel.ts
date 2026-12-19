// 大会の規模（管理画面と公開ページで共有する）。値は back/src/db/schema.ts の TOURNAMENT_LEVELS と同じ

export const TOURNAMENT_LEVELS = ["national", "tokai", "other"] as const;

export type TournamentLevel = (typeof TOURNAMENT_LEVELS)[number];

export const tournamentLevelLabel: Record<TournamentLevel, string> = {
	national: "全国大会",
	tokai: "東海大会",
	other: "その他の大会",
};
