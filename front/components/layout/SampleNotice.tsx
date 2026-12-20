/** 見本専用サイトの全ページに出す注意書き。仮の戦績や写真が本物と誤解されないようにする */
export function SampleNotice() {
	return (
		<p className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-sp bg-brand-black/85 px-2 py-1.5 text-center font-bold text-[12px] text-white leading-snug">
			見本のページです。大会結果やお知らせは架空の内容です
		</p>
	);
}
