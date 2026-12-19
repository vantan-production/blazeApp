import { getMajorResults } from "@/components/results/api";
import { MajorResults } from "@/components/results/MajorResults";
import { SectionHeading } from "@/components/ui/SectionHeading";

/** トップページの実績欄。全国大会・東海大会の実績から先頭の1件だけを大きく見せる。無ければ何も出さない */
export async function MajorResultSection() {
	const [first] = await getMajorResults();
	if (!first) return null;
	return (
		<section className="flex w-full flex-col items-center gap-8">
			<SectionHeading>チームの実績</SectionHeading>
			<MajorResults items={[first]} />
		</section>
	);
}
