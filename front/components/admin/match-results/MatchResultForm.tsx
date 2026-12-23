"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { AdminActionDialog } from "@/components/admin/AdminActionDialog";
import { AdminButton } from "@/components/admin/AdminButton";
import {
	AdminFieldError,
	AdminTextField,
} from "@/components/admin/AdminTextField";
import { sendFormData, sendJson, toErrorMessage } from "@/lib/admin/api";
import {
	emptyMatchResultForm,
	emptyMatchSet,
	MATCH_RESULT_IMAGE_KINDS,
	MAX_MATCH_SETS,
	type MatchResult,
	type MatchResultFormErrors,
	type MatchResultFormValues,
	type MatchResultImageKind,
	type MatchSetFormValues,
	matchResultFormSchema,
	matchResultImageLabel,
	matchResultImagePath,
	toMatchResultForm,
	toMatchResultPayload,
	validateMatchResultForm,
} from "@/lib/admin/matchResults";
import { revalidateMatchResults } from "@/lib/admin/revalidateMatchResults";
import { adminMatchResultEditPath, adminRoutes } from "@/lib/admin/routes";
import { apiClient } from "@/lib/apiClient";
import { useToastStore } from "@/lib/store/useToastStore";
import { TOURNAMENT_LEVELS, tournamentLevelLabel } from "@/lib/tournamentLevel";
import { MatchResultImageField } from "./MatchResultImageField";

type Props = {
	/** 渡すと編集（PATCH /api/match-results/:id・削除も可）、省略すると新規登録（POST） */
	result?: MatchResult;
};

type ImageEdit = { files: File[]; removed: boolean };

const noImageEdit: ImageEdit = { files: [], removed: false };

const imageHint: Record<MatchResultImageKind, string> = {
	bracket:
		"写真や画面の写し（スクリーンショット）を選べます。PDFは選べないので、画像にしてから選んでください。",
	prelim:
		"予選リーグの対戦表や結果を載せたいときだけ選びます。選手の名前が写っていないかも確認してください。",
};

/**
 * 試合結果の登録・編集フォーム（大会名・大会成績・試合日・対戦相手とセットごとの得点）。
 * 対戦相手は任意で、決勝・3位決定戦など載せたい試合があるときだけ入れる。
 * 入れたときは得点を1〜3セット分入力する（決勝の3セットマッチまで）。
 * 公開ページの「前回の試合結果」には試合日が最も新しい1件が出る。
 * 全国大会・東海大会を選ぶと、公開ページで大きく表示される。
 * 画像（トーナメント表・予選の試合表）は、本体を保存したあとに1枚ずつ送る
 */
export function MatchResultForm({ result }: Props) {
	const router = useRouter();
	const showToast = useToastStore((state) => state.showToast);
	const isEdit = result !== undefined;

	const [values, setValues] = useState<MatchResultFormValues>(() =>
		result ? toMatchResultForm(result) : emptyMatchResultForm,
	);
	const [errors, setErrors] = useState<MatchResultFormErrors>({});
	const [submitError, setSubmitError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [deleteOpen, setDeleteOpen] = useState(false);
	const [images, setImages] = useState<Record<MatchResultImageKind, ImageEdit>>(
		{ bracket: noImageEdit, prelim: noImageEdit },
	);
	// いま公開されている画像。片方だけ保存に失敗して画面に残ったとき、保存できた方を正しく表示するために持つ
	const [currentUrls, setCurrentUrls] = useState<
		Record<MatchResultImageKind, string | null>
	>({
		bracket: result?.bracket_img_url ?? null,
		prelim: result?.prelim_img_url ?? null,
	});

	/** 1枚の保存が済んだら、今の画像を差し替えて選び直しの状態を消す（失敗した分は残してやり直せるようにする） */
	const finishImage = (kind: MatchResultImageKind, url: string | null) => {
		setCurrentUrls((prev) => ({ ...prev, [kind]: url }));
		setImages((prev) => ({ ...prev, [kind]: noImageEdit }));
	};

	// 必要な入力がそろったらボタンを有効にし、押せる状態だと見て分かるようにする
	const canSubmit = matchResultFormSchema.safeParse(values).success;

	const hasOpponent = values.opponentName.trim() !== "";

	const field =
		(key: Exclude<keyof MatchResultFormValues, "sets" | "tournamentLevel">) =>
		(event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
			setValues((prev) => ({ ...prev, [key]: event.target.value }));

	const setField =
		(index: number, key: keyof MatchSetFormValues) =>
		(event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
			setValues((prev) => ({
				...prev,
				sets: prev.sets.map((set, i) =>
					i === index ? { ...set, [key]: event.target.value } : set,
				),
			}));

	const addSet = () =>
		setValues((prev) => ({ ...prev, sets: [...prev.sets, emptyMatchSet] }));

	// セットを消すと後ろのセットの番号が詰まるため、エラー表示も一度消す
	const removeSet = (index: number) => {
		setValues((prev) => ({
			...prev,
			sets: prev.sets.filter((_, i) => i !== index),
		}));
		setErrors({});
	};

	// 公開ページの「前回の試合結果」のキャッシュを捨てる。失敗しても保存は済んでいるので画面は進める
	const refreshPublicPage = async () => {
		try {
			await revalidateMatchResults();
		} catch (error) {
			console.error("公開ページのキャッシュを更新できませんでした", error);
		}
	};

	/** 選んだ画像を送り、外すと決めた画像を消す。送れなかった画像の理由を返す（全部送れたら空） */
	const saveImages = async (id: string): Promise<string[]> => {
		const failures: string[] = [];
		for (const kind of MATCH_RESULT_IMAGE_KINDS) {
			const { files, removed } = images[kind];
			try {
				if (files[0]) {
					const formData = new FormData();
					formData.append("image", files[0]);
					const { data } = await sendFormData<MatchResult>(
						matchResultImagePath(id, kind),
						formData,
					);
					finishImage(kind, data[`${kind}_img_url`] ?? null);
				} else if (removed) {
					await apiClient(matchResultImagePath(id, kind), {
						method: "DELETE",
					});
					finishImage(kind, null);
				}
			} catch (error) {
				failures.push(
					toErrorMessage(
						error,
						`${matchResultImageLabel[kind]}の画像を保存できませんでした。`,
					),
				);
			}
		}
		return failures;
	};

	const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setSubmitError(null);

		const validationErrors = validateMatchResultForm(values);
		setErrors(validationErrors);
		if (Object.keys(validationErrors).length > 0) return;

		setPending(true);
		try {
			const payload = toMatchResultPayload(values);
			const { data: saved } = isEdit
				? await sendJson<MatchResult>(
						`/api/match-results/${result.id}`,
						payload,
						"PATCH",
					)
				: await sendJson<MatchResult>("/api/match-results", payload, "POST");
			const imageFailures = await saveImages(saved.id);
			await refreshPublicPage();
			if (imageFailures.length > 0) {
				// 文字の内容は保存済み。もう一度「登録」を押して二重に登録しないよう、新規なら編集画面へ移す
				const message = `試合結果は保存しましたが、画像を保存できませんでした。${imageFailures.join(" ")}`;
				if (isEdit) {
					setSubmitError(message);
					setPending(false);
				} else {
					showToast(message);
					router.replace(adminMatchResultEditPath(saved.id));
				}
				return;
			}
			showToast(
				isEdit ? "試合結果を更新しました。" : "試合結果を登録しました。",
			);
			router.push(adminRoutes.matchResults);
		} catch (error) {
			setSubmitError(
				toErrorMessage(
					error,
					isEdit ? "更新に失敗しました。" : "登録に失敗しました。",
				),
			);
			setPending(false);
		}
	};

	const handleDelete = async () => {
		if (!result) return;
		setPending(true);
		try {
			await apiClient(`/api/match-results/${result.id}`, { method: "DELETE" });
			showToast("試合結果を削除しました。");
			await refreshPublicPage();
			router.push(adminRoutes.matchResults);
		} catch (error) {
			setSubmitError(toErrorMessage(error, "削除に失敗しました。"));
			setPending(false);
			setDeleteOpen(false);
		}
	};

	const closeDelete = useCallback(() => setDeleteOpen(false), []);

	return (
		<form
			onSubmit={handleSubmit}
			noValidate
			className="flex w-full flex-col items-center gap-9"
		>
			<div className="flex w-full flex-col gap-5">
				<AdminTextField
					tone="dark"
					label="大会名"
					placeholder="例: 西尾市長杯ドッジボール大会"
					value={values.tournamentName}
					onChange={field("tournamentName")}
					error={errors.tournamentName}
				/>
				<fieldset className="flex w-full flex-col gap-2">
					<legend className="mb-1 text-[12px] leading-[22px] font-medium text-brand-white">
						大会の種類
					</legend>
					<div className="grid grid-cols-3 gap-2">
						{TOURNAMENT_LEVELS.map((level) => (
							<label
								key={level}
								className="flex min-h-11 cursor-pointer items-center justify-center rounded-[10px] border border-brand-white px-1 text-center text-[13px] leading-[18px] font-bold text-brand-white has-checked:border-brand-yellow has-checked:bg-brand-yellow has-checked:text-brand-blue has-focus-visible:ring-2 has-focus-visible:ring-brand-yellow has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-brand-blue"
							>
								<input
									type="radio"
									name="tournamentLevel"
									value={level}
									checked={values.tournamentLevel === level}
									onChange={() =>
										setValues((prev) => ({ ...prev, tournamentLevel: level }))
									}
									className="sr-only"
								/>
								{tournamentLevelLabel[level]}
							</label>
						))}
					</div>
					<p className="text-[11px] leading-[18px] tracking-[0.5px] text-brand-white/80">
						全国大会・東海大会を選ぶと、ホームページで大きく表示されます。
					</p>
				</fieldset>
				<AdminTextField
					tone="dark"
					label="大会成績（任意）"
					placeholder="例: ベスト8・準優勝・優勝"
					value={values.tournamentResult}
					onChange={field("tournamentResult")}
					error={errors.tournamentResult}
				/>
				<AdminTextField
					tone="dark"
					type="date"
					label="試合日"
					value={values.playedOn}
					onChange={field("playedOn")}
					error={errors.playedOn}
				/>
				<div className="flex w-full flex-col gap-1">
					<AdminTextField
						tone="dark"
						label="対戦相手（任意）"
						placeholder="例: 〇〇ドッジボールクラブ"
						value={values.opponentName}
						onChange={field("opponentName")}
						error={errors.opponentName}
					/>
					<p className="text-[11px] leading-[18px] tracking-[0.5px] text-brand-white/80">
						決勝・3位決定戦など、試合のスコアを載せたいときだけ入力します。入力すると得点の欄が出ます。
					</p>
				</div>
				{hasOpponent && (
					<fieldset className="flex w-full flex-col gap-4">
						<legend className="mb-2 text-[12px] leading-[22px] font-medium text-brand-white">
							得点（{MAX_MATCH_SETS}セットまで）
						</legend>
						{values.sets.map((set, index) => (
							<div
								// セットは並べ替えず、末尾への追加と削除だけなので番号をキーにしてよい
								// biome-ignore lint/suspicious/noArrayIndexKey: 上記のとおり
								key={index}
								className="flex flex-col gap-1 rounded-[10px] border border-brand-white/40 px-3 pt-2 pb-3"
							>
								<div className="flex items-center justify-between">
									<span className="text-[12px] leading-[22px] font-bold tracking-[1px] text-brand-white">
										{values.sets.length > 1 ? `第${index + 1}セット` : "スコア"}
									</span>
									{values.sets.length > 1 && (
										<button
											type="button"
											onClick={() => removeSet(index)}
											className="text-[12px] leading-[22px] tracking-[1px] text-[#ffb3b3] underline"
										>
											このセットを削除
										</button>
									)}
								</div>
								<div className="grid grid-cols-2 gap-3">
									<AdminTextField
										tone="dark"
										type="text"
										inputMode="numeric"
										label="西尾ブレイズ"
										placeholder="例: 9"
										value={set.ourScore}
										onChange={setField(index, "ourScore")}
										error={errors[`sets.${index}.ourScore`]}
									/>
									<AdminTextField
										tone="dark"
										type="text"
										inputMode="numeric"
										label="相手"
										placeholder="例: 8"
										value={set.opponentScore}
										onChange={setField(index, "opponentScore")}
										error={errors[`sets.${index}.opponentScore`]}
									/>
								</div>
							</div>
						))}
						{values.sets.length < MAX_MATCH_SETS && (
							<button
								type="button"
								onClick={addSet}
								className="self-start rounded-full border border-brand-white px-4 py-1 text-[12px] leading-[22px] tracking-[1px] text-brand-white transition-opacity hover:opacity-80"
							>
								＋ セットを追加
							</button>
						)}
					</fieldset>
				)}
				{MATCH_RESULT_IMAGE_KINDS.map((kind) => (
					<MatchResultImageField
						key={kind}
						label={matchResultImageLabel[kind]}
						hint={imageHint[kind]}
						currentUrl={currentUrls[kind]}
						files={images[kind].files}
						removed={images[kind].removed}
						disabled={pending}
						onFilesChange={(files) =>
							setImages((prev) => ({
								...prev,
								[kind]: { files, removed: false },
							}))
						}
						onRemovedChange={(removed) =>
							setImages((prev) => ({ ...prev, [kind]: { files: [], removed } }))
						}
					/>
				))}
			</div>
			<div className="flex w-full flex-col items-center gap-2 px-5">
				{submitError && <AdminFieldError message={submitError} tone="dark" />}
				<AdminButton
					type="submit"
					variant="light"
					size="sm"
					disabled={pending || !canSubmit}
				>
					{pending
						? isEdit
							? "更新中…"
							: "登録中…"
						: isEdit
							? "更新"
							: "登録"}
				</AdminButton>
				{isEdit && (
					<button
						type="button"
						onClick={() => setDeleteOpen(true)}
						disabled={pending}
						className="mt-4 text-[14px] leading-[22px] tracking-[1px] text-[#ffb3b3] underline disabled:opacity-50"
					>
						この試合結果を削除
					</button>
				)}
			</div>
			{isEdit && (
				<AdminActionDialog
					open={deleteOpen}
					tone="danger"
					title="この試合結果を削除しますか？"
					description="公開ページからも消えます。この操作は取り消せません。"
					confirmLabel="削除する"
					onConfirm={handleDelete}
					onCancel={closeDelete}
					pending={pending}
				/>
			)}
		</form>
	);
}
