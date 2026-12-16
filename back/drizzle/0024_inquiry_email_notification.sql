-- 新しい問い合わせを管理者（admin / owner）にメールで知らせる
--
-- これまでは問い合わせが届いても管理者に通知が無く、管理画面を見に行かないと気付けなかった。
-- お知らせ・アンケートの通知と同じく、既定は「受け取る」。不要な人はアカウント画面で止められる。
ALTER TABLE "notification_settings" ADD COLUMN "inquiry_email" boolean DEFAULT true NOT NULL;
