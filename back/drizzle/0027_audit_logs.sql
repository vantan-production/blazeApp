-- 操作ログ（誰が・いつ・何をしたか）
--
-- CloudWatch のログは開発者しか見られず、1ヶ月で消える。オーナーが管理画面で確認できるように DB に残す。
-- user_id は外部キーにしない。アカウントが完全に消えたあとも、誰の操作だったかを追えるようにするため
-- （同じ理由で、操作した時点の名前と権限も一緒に残す）。1年で自動的に消える（app.ts の定期処理）。
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"user_id" uuid,
	"user_name" varchar(100),
	"user_role" varchar(10),
	"action" varchar(100) NOT NULL,
	"detail" varchar(300),
	"method" varchar(10) NOT NULL,
	"path" varchar(300) NOT NULL,
	"status" integer NOT NULL,
	"ip" varchar(64),
	"request_id" varchar(255)
);
--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" ("created_at");
