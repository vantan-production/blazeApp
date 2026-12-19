import { AdminPageLayout } from "@/components/admin/AdminPageLayout";
import { ContactLinks } from "@/components/admin/guide/ContactLinks";
import {
	GuideCard,
	GuideFaq,
	GuideLinkButton,
	GuideNotes,
	GuideSteps,
} from "@/components/admin/guide/GuideParts";
import { adminRoutes, guideTopicPath } from "@/lib/admin/routes";
import { getCurrentUser } from "@/lib/auth";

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

/** オーナーにだけ出す、よく使う操作 */
const ownerTasks = [
	{
		title: "新しい利用者を招待する",
		steps: [
			"メニューの「ユーザー管理」を選び、「招待」→「新しく招待する」を押す",
			"メールアドレスを入力し、役割を選ぶ",
			"「招待メールを送る」を押す",
		],
		href: adminRoutes.users,
		detailId: "users",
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
];

/** 対応できる人が違うので、答えをロールで分ける */
const ownerFaqs = [
	{
		q: "間違えてアカウントを削除した",
		a: "30日以内であれば、「ユーザー管理」の「削除済み」から元に戻せます。",
	},
	{
		q: "投稿が消えた・身に覚えのない変更がある",
		a: "「操作ログ」で、誰がいつ操作したかを確認できます。",
	},
];
const adminFaqs = [
	{
		q: "投稿が消えた・身に覚えのない変更がある",
		a: "誰がいつ操作したかはオーナーが確認できます。オーナーにご連絡ください。",
	},
	{
		q: "利用者を増やしたい・役割を変えたい",
		a: "オーナーだけができる操作です。オーナーにご連絡ください。",
	},
];

const lastFaqs = [
	{
		q: "それでも解決しない",
		a: "このページの下にある「開発担当に質問する」から送ってください。どの画面で何をしたときに困ったかを書くと、状況が伝わりやすくなります。",
	},
];

/**
 * 管理画面の使い方ガイド（概要版）。ここだけ読めば使い始められる内容にしている。
 * オーナーと投稿担当で使える操作が違うため、ロールに合わせて内容を出し分ける
 */
export default async function AdminGuidePage() {
	const user = await getCurrentUser();
	const isOwner = user?.role === "owner";
	const tasks = isOwner ? [...quickTasks, ...ownerTasks] : quickTasks;
	const items = [...faqs, ...(isOwner ? ownerFaqs : adminFaqs), ...lastFaqs];

	return (
		<AdminPageLayout title="使い方ガイド" backHref={adminRoutes.top}>
			<div className="-mt-4 flex w-full flex-col gap-6">
				<p className="px-1 text-[15px] leading-[24px] text-brand-white">
					{isOwner ? "オーナー" : "投稿担当"}
					の方が使える操作をご案内しています。
				</p>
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
							"新しく作成するときは、画面右下の「＋」ボタンを押します（「新しく送る」「招待」など、別の名前のボタンの画面もあります）。",
							"入力が終わったら「投稿」などのボタンを押します。画面下に「〜しました。」と表示されれば完了です。",
						]}
					/>
					<GuideNotes
						title="ご注意ください"
						notes={[
							"ホームページ用の記事は、「投稿」を押すとすぐに公開されます（下書き機能はありません）。押す前に内容をご確認ください。",
							"修正するときは対象を開いて「編集する」、削除するときは「削除」を押します。削除した投稿は元に戻せません。",
						]}
					/>
				</GuideCard>

				<section className="flex flex-col gap-4">
					<h2 className="px-1 text-[20px] leading-[28px] font-bold text-brand-white">
						よく使う操作
					</h2>
					{tasks.map((task) => (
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

				<GuideFaq title="困ったときは" items={items} />
				<ContactLinks developerContactHref={adminRoutes.developerContact} />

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
