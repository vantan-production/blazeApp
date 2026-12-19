/** 優勝カップの線画。カードの背景に薄く敷く飾りなので、読み上げの対象にしない */
export function TrophyLineArt({ className = "" }: { className?: string }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="8 10 124 184"
			fill="none"
			stroke="currentColor"
			strokeWidth={1.4}
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
		>
			{/* 器と脚 */}
			<ellipse cx={70} cy={20} rx={36} ry={7} />
			<path d="M34 20C34 66 44 92 64 102V124C64 134 58 140 48 146H92C82 140 76 134 76 124V102C96 92 106 66 106 20" />
			<path d="M64 102H76M60 110H80M36 46C54 52 86 52 104 46" />
			{/* 取っ手 */}
			<path d="M34 28C10 22 8 62 43 76M35 35C18 30 18 58 40 68M106 28C130 22 132 62 97 76M105 35C122 30 122 58 100 68" />
			{/* 台座 */}
			<path d="M44 146H96V154H44ZM38 154H102V192H38ZM50 164H90V182H50Z" />
			{/* 陰影の線 */}
			<path
				d="M78 54V94M83 54V91M88 53V86M93 52V79M98 51V68M72 112V124"
				opacity={0.6}
			/>
		</svg>
	);
}
