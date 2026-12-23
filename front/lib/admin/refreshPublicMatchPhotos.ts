import { revalidateMatchPhotos } from "./revalidateMatchPhotos";

/**
 * 試合風景の投稿・削除・掲載状態・モザイクを変えた直後に呼び、公開ページにすぐ反映する。
 * 子どもの写真を取り下げたあとも、キャッシュの期限まで公開され続けるのを防ぐ。
 * 失敗しても変更は済んでいるので、エラーにせず画面を進める（最長でもキャッシュの期限で反映される）
 */
export async function refreshPublicMatchPhotos(): Promise<void> {
	try {
		await revalidateMatchPhotos();
	} catch (error) {
		console.error("公開ページのキャッシュを更新できませんでした", error);
	}
}
