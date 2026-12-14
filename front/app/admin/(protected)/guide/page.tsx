import { AdminPageLayout } from "@/components/admin/AdminPageLayout";
import {
	GuideCard,
	GuideFaq,
	GuideLinkButton,
	GuideNotes,
	GuideSteps,
} from "@/components/admin/guide/GuideParts";
import { adminRoutes, guideTopicPath } from "@/lib/admin/routes";

export const metadata = {
	title: "使い方ガイド | 西尾ブレイズ 管理画面",
};

/** よく使う操作（詳しい説明の該当箇所へ移動できる） */
const quickTasks = [
	{
		title: "ホームページにお知らせを載せる",
		steps: [
			"メニューの「お知らせ投稿」を選ぶ",
			"右下の「＋」を押す",
			"タイトルと本文を入力して「投稿」を押す",
		],
		href: adminRoutes.news,
		detailId: "news",
	},
	{
		title: "問い合わせに返信する",
		steps: [
			"メニューの「問い合わせ一覧」を選ぶ",
			"「未対応」を押して、問い合わせを開く",
			"画面下の欄に返信を入力し、改行キーで送信する",
		],
		href: adminRoutes.inquiry,
		detailId: "inquiry",
	},
	{
		title: "体験の申し込みを確認する",
		steps: [
			"メニューの「体験申し込み」を選ぶ",
			"名前を押すと、連絡先などが表示される",
		],
		href: adminRoutes.trialApplications,
		detailId: "trial-applications",
	},
];

const faqs = [
	{
		q: "間違えて投稿してしまった",
		a: "記事を開いて「編集する」で修正するか、削除できます。",
	},
	{ q: "前の画面に戻りたい", a: "画面左上の「戻る」を押します。" },
	{
		q: "パスワードを忘れた",
		a: "ログイン画面の「パスワードを忘れた方」から再設定できます。",
	},
	{
		q: "写真が選べない・載らない",
		a: "写真は1枚10MBまでです。スマホで撮影した写真であれば、ほぼ問題ありません。",
	},
	{
		q: "それでも解決しない",
		a: "画面のスクリーンショットを撮って担当者に見せると、状況が伝わりやすくなります。",
	},
];

/** 管理画面の使い方ガイド（概要版）。ここだけ読めば使い始められる内容にしている */
export default function AdminGuidePage() {
	return (
		<AdminPageLayout title="使い方ガイド" backHref={adminRoutes.top}>
			<div className="-mt-4 flex w-full flex-col gap-6">
				<GuideCard>
					<h2 className="text-[22px] leading-[30px] font-bold">基本の操作</h2>
					<p className="text-[16px] leading-[26px]">
						管理画面の基本的な使い方をまとめています。
						<br />
						まずは以下の流れをご確認ください。
					</p>
					<GuideSteps
						steps={[
							"管理画面のメニューから、使いたい項目を選びます。",
							"新しく作成するときは、画面右下の「＋」ボタンを押します。",
							"入力が終わったら「投稿」などのボタンを押します。画面下に「〜しました。」と表示されれば完了です。",
						]}
					/>
					<GuideNotes
						title="ご注意ください"
						notes={[
							"「投稿」を押すと、すぐにホームページに公開されます（下書き機能はありません）。押す前に内容をご確認ください。",
							"修正するときは対象を開いて「編集する」、削除するときは「削除」を押します。削除したものは元に戻せません。",
						]}
					/>
				</GuideCard>

				<section className="flex flex-col gap-4">
					<h2 className="px-1 text-[20px] leading-[28px] font-bold text-brand-white">
						よく使う操作
					</h2>
					{quickTasks.map((task) => (
						<GuideCard key={task.title}>
							<h3 className="text-[20px] leading-[28px] font-bold">
								{task.title}
							</h3>
							<GuideSteps steps={task.steps} />
							<GuideLinkButton href={task.href}>この画面を開く</GuideLinkButton>
							<a
								href={guideTopicPath(task.detailId)}
								className="text-center text-[16px] leading-[24px] text-brand-blue underline underline-offset-4"
							>
								詳しい手順を見る
							</a>
						</GuideCard>
					))}
				</section>

				<GuideFaq title="困ったときは" items={faqs} />

				<div className="flex flex-col gap-3 pt-2">
					<p className="text-center text-[16px] leading-[24px] text-brand-white">
						その他の画面の使い方は、こちらにまとめています
					</p>
					<GuideLinkButton href={adminRoutes.guideDetails} variant="yellow">
						詳しい説明を見る
					</GuideLinkButton>
				</div>
			</div>
		</AdminPageLayout>
	);
}
