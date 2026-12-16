import { routes } from "@/lib/routes";
import { GuideCard, GuideLinkButton } from "./GuideParts";

/** ガイドを読んでも解決しないときの問い合わせ先。届く相手が違うので、内容で選んでもらう */
export function ContactLinks({
	developerContactHref,
}: {
	/** 管理画面と関係者ページで「戻る」の行き先が違うため、それぞれのフォームを渡す */
	developerContactHref: string;
}) {
	return (
		<GuideCard>
			<h2 className="text-[20px] leading-[28px] font-bold">質問する</h2>
			<div className="flex flex-col gap-2">
				<p className="text-[16px] leading-[26px]">
					サイトの不具合や、使い方が分からないとき。サイトの開発担当にメールで届きます。
				</p>
				<GuideLinkButton href={developerContactHref}>
					開発担当に質問する
				</GuideLinkButton>
			</div>
			<div className="flex flex-col gap-2">
				<p className="text-[16px] leading-[26px]">
					練習や試合など、チームについて聞きたいとき。オーナーと投稿担当の全員に届きます。
				</p>
				<GuideLinkButton href={routes.inquiry} variant="yellow">
					チームに問い合わせる
				</GuideLinkButton>
			</div>
		</GuideCard>
	);
}
