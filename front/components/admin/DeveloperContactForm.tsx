"use client";

import { useState } from "react";
import { z } from "zod";
import { AdminButton } from "@/components/admin/AdminButton";
import {
	AdminFieldError,
	AdminTextField,
} from "@/components/admin/AdminTextField";
import { sendJson, toErrorMessage } from "@/lib/admin/api";
import { type FieldErrors, validateForm } from "@/lib/admin/form";
import { bodySchema } from "@/lib/validation/schemas";

// back/src/developerContact/index.ts と同じ制約
const contactSchema = z.object({ body: bodySchema });
type ContactValues = z.input<typeof contactSchema>;

/** 開発担当への質問フォーム（管理画面と関係者ページで共用）。POST /api/developer-contact */
export function DeveloperContactForm() {
	const [body, setBody] = useState("");
	const [errors, setErrors] = useState<FieldErrors<ContactValues>>({});
	const [submitError, setSubmitError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [done, setDone] = useState(false);

	const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setSubmitError(null);
		const result = validateForm(contactSchema, { body });
		if (!result.success) {
			setErrors(result.errors);
			return;
		}
		setErrors({});
		setPending(true);
		try {
			await sendJson("/api/developer-contact", result.data);
			setDone(true);
		} catch (error) {
			setSubmitError(
				toErrorMessage(
					error,
					"送信に失敗しました。時間をおいて再度お試しください。",
				),
			);
		} finally {
			setPending(false);
		}
	};

	if (done) {
		return (
			<p
				role="status"
				className="w-full text-[16px] leading-[26px] text-brand-white"
			>
				開発担当に送信しました。
				<br />
				返信は、ログインに使っているメールアドレスに届きます。
			</p>
		);
	}

	return (
		<form
			onSubmit={handleSubmit}
			noValidate
			className="-mt-4 flex w-full flex-col gap-6"
		>
			<div className="flex flex-col gap-2 text-[15px] leading-[24px] text-brand-white">
				<p>
					サイトの不具合や使い方の質問を、開発担当にメールで送れます。どの画面で、何をしたときに困ったかを書いてください。
				</p>
				<p>
					お名前とメールアドレスも一緒に送られます。返信は、ログインに使っているメールアドレスに届きます。パスワードは書かないでください。
				</p>
			</div>
			<AdminTextField
				multiline
				tone="dark"
				label="質問の内容"
				placeholder="例：試合写真の「保存する」を押しても、写真が保存されません。"
				value={body}
				onChange={(event) => setBody(event.target.value)}
				error={errors.body}
				// 送信中に書き換えた内容は送られないまま消えるので、触れないようにする
				disabled={pending}
			/>
			{submitError && <AdminFieldError message={submitError} tone="dark" />}
			<AdminButton type="submit" variant="light" disabled={pending}>
				{pending ? "送信中…" : "送信"}
			</AdminButton>
		</form>
	);
}
