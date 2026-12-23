"use server";

import { updateTag } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { MATCH_PHOTOS_CACHE_TAG } from "@/lib/cacheTags";

/**
 * 公開ページの試合風景のキャッシュを捨て、次の表示で最新の内容を読み直させる。
 * 画面からは refreshPublicMatchPhotos を使う。
 * Server Action は誰でも呼べるため、admin 以上でログインしているときだけ捨てる
 */
export async function revalidateMatchPhotos(): Promise<void> {
	const user = await getCurrentUser();
	if (!user || user.role === "member") return;
	updateTag(MATCH_PHOTOS_CACHE_TAG);
}
