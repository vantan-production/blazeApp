"use client";

import { AdminFilePicker } from "@/components/admin/AdminFilePicker";

type Props = {
	label: string;
	hint: string;
	/** 登録済みの画像のURL。無ければ null */
	currentUrl: string | null;
	/** 選び直した画像（まだ送っていない） */
	files: File[];
	onFilesChange: (files: File[]) => void;
	/** 登録済みの画像を外すか */
	removed: boolean;
	onRemovedChange: (removed: boolean) => void;
	/** 保存中は true。途中で選び直した画像が、保存の完了時に消えるのを防ぐ */
	disabled: boolean;
};

/** トーナメント表・予選の試合表の画像欄。登録済みなら今の画像を見せ、差し替えるか外すかを選べる */
export function MatchResultImageField({
	label,
	hint,
	currentUrl,
	files,
	onFilesChange,
	removed,
	onRemovedChange,
	disabled,
}: Props) {
	const showCurrent = currentUrl !== null && files.length === 0 && !removed;

	return (
		<fieldset className="flex w-full flex-col gap-2">
			<legend className="mb-1 text-[12px] leading-[22px] font-medium text-brand-white">
				{label}の画像（任意）
			</legend>
			{showCurrent && (
				// biome-ignore lint/performance/noImgElement: 縦横比が分からない画像を、切り抜かずにそのまま見せる
				<img
					src={currentUrl}
					alt={`登録済みの${label}`}
					className="max-h-[240px] w-full rounded-[10px] bg-brand-white object-contain"
				/>
			)}
			<AdminFilePicker
				placeholder={
					showCurrent ? `別の${label}に差し替える` : `${label}の画像を選択`
				}
				accept="image/*"
				files={files}
				onChange={onFilesChange}
				disabled={disabled}
			/>
			{currentUrl !== null && files.length === 0 && (
				<button
					type="button"
					onClick={() => onRemovedChange(!removed)}
					disabled={disabled}
					className="self-end text-[12px] leading-[22px] text-brand-white underline disabled:opacity-50"
				>
					{removed ? "画像を外すのをやめる" : "この画像を外す"}
				</button>
			)}
			{removed && files.length === 0 && (
				<p className="text-[12px] leading-[18px] text-brand-yellow">
					「更新」を押すと、{label}の画像が外れます。
				</p>
			)}
			<p className="text-[11px] leading-[18px] tracking-[0.5px] text-brand-white/80">
				{hint}
			</p>
		</fieldset>
	);
}
