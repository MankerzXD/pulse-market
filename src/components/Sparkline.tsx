"use client";

interface SparklineProps {
  points: number[];
  isPositive: boolean;
  width?: number;
  height?: number;
}

export function Sparkline({
  points,
  isPositive,
  width = 68,
  height = 22,
}: SparklineProps) {
  if (!points || points.length < 2) {
    return <span className="text-xs text-[var(--muted)]">—</span>;
  }

  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;

  const coords = points
    .map((v, i) => {
      const x = (i / (points.length - 1)) * (width - 4) + 2;
      const y = height - 3 - ((v - min) / span) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const stroke = isPositive ? "var(--success)" : "var(--error)";

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      className="inline-block shrink-0"
      aria-hidden="true"
    >
      <polyline
        points={coords}
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
