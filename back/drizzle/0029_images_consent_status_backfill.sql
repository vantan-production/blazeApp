-- images.consent_status（掲載同意）が無いDBに列を足す
--
-- 0007 は journal の when が 0006 より古い。drizzle は「最後に適用したものより新しい when」だけを流すため、
-- 0006 以降まで適用済みだったDB（本番）では 0007 が飛ばされ、列が無いままになっていた。
-- 適用済みのDB（dev・新しく作ったDB）では何もしない。
ALTER TABLE "images" ADD COLUMN IF NOT EXISTS "consent_status" varchar(10) DEFAULT 'pending' NOT NULL;
