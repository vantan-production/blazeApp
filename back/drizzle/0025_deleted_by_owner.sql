-- オーナーの承認で削除されたアカウントを、本人が account-recover で元に戻せないようにする
--
-- 削除は deleted_at を立てるだけのソフトデリートで、自分で削除した場合も削除依頼の承認で削除された場合も
-- 区別していなかった。そのため承認で削除された人も、30日以内なら自分のパスワードで復活できてしまっていた。
-- 既存の削除済みアカウントはどちらで削除されたか分からないため false（従来どおり復活可）にしておく。
ALTER TABLE "users" ADD COLUMN "deleted_by_owner" boolean DEFAULT false NOT NULL;
