-- 誰がアカウントを削除したかを記録し、オーナーが削除済みアカウントを元に戻せるようにする
--
-- 自分で削除した場合は本人、削除依頼の承認で削除した場合は依頼したオーナーの id を入れる。
-- 削除した人のアカウントが完全に消えたら NULL に戻る（名前は残らない）。
ALTER TABLE "users" ADD COLUMN "deleted_by" uuid;
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_deleted_by_users_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "users"("id") ON DELETE SET NULL;
--> statement-breakpoint
-- これより前に削除されたアカウントは誰が削除したか分からない。オーナーが削除した人が自分で戻せてしまわないよう、
-- 本人による復活を止め、オーナーが画面から戻す形にそろえる（削除から30日で完全に消えるので対象は一時的）
UPDATE "users" SET "deleted_by_owner" = true WHERE "deleted_at" IS NOT NULL;
