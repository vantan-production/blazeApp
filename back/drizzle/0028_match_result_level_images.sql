-- 全国大会・東海大会の実績を公開サイトで大きく見せ、トーナメント表と予選の試合表の画像を載せられるようにする
--
-- 既存の試合結果はどの規模の大会か分からないため other（これまでどおりの表示）にしておく。
-- 全国・東海だったものは、管理画面の編集で選び直す。
ALTER TABLE "match_results" ADD COLUMN "tournament_level" varchar(10) DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE "match_results" ADD COLUMN "bracket_img" varchar(500);--> statement-breakpoint
ALTER TABLE "match_results" ADD COLUMN "prelim_img" varchar(500);
