type Point = [x: number, y: number];

// 月桂樹の枝（左側）の茎。下の中央寄りから左にふくらみ、上へ伸びる3次ベジェ曲線
const STEM: [Point, Point, Point, Point] = [
	[42, 98],
	[4, 84],
	[2, 34],
	[26, 6],
];
const LEAF_PAIRS = 7;

const round = (value: number) => Math.round(value * 100) / 100;

/** 茎の上の位置 t（0〜1）の座標と、伸びる向き（度） */
function pointOnStem(t: number) {
	const [a, b, c, d] = STEM;
	const u = 1 - t;
	const at = (i: 0 | 1) =>
		u ** 3 * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t ** 3 * d[i];
	const slope = (i: 0 | 1) =>
		3 * u * u * (b[i] - a[i]) +
		6 * u * t * (c[i] - b[i]) +
		3 * t * t * (d[i] - c[i]);
	return {
		x: at(0),
		y: at(1),
		angle: (Math.atan2(slope(1), slope(0)) * 180) / Math.PI,
	};
}

/** 葉は茎の外側と内側に1枚ずつ。先にいくほど小さくし、先端に1枚を足す */
const leaves = [
	...Array.from({ length: LEAF_PAIRS }, (_, i) => {
		const t = 0.08 + (i / LEAF_PAIRS) * 0.9;
		const { x, y, angle } = pointOnStem(t);
		const scale = 1.08 - t * 0.35;
		return [-38, 34].map((open) => ({ x, y, angle: angle + open, scale }));
	}).flat(),
	{ ...pointOnStem(1), scale: 0.75 },
].map(
	({ x, y, angle, scale }) =>
		`translate(${round(x)} ${round(y)}) rotate(${round(angle)}) scale(${round(scale)})`,
);

/** 成績の左右に添える月桂樹の枝。右側は flip で左右を反転する */
export function LaurelBranch({
	flip = false,
	className = "",
}: {
	flip?: boolean;
	className?: string;
}) {
	return (
		<svg
			aria-hidden="true"
			viewBox="-8 -10 54 112"
			fill="currentColor"
			className={`${flip ? "-scale-x-100" : ""} ${className}`}
		>
			<path
				d={`M${STEM[0]} C${STEM[1]} ${STEM[2]} ${STEM[3]}`}
				fill="none"
				stroke="currentColor"
				strokeWidth={1.6}
				strokeLinecap="round"
			/>
			{leaves.map((transform) => (
				<path
					key={transform}
					transform={transform}
					d="M0 0 C4 -6.5 13 -6.5 19 0 C13 4.5 5 4.5 0 0Z"
				/>
			))}
		</svg>
	);
}
