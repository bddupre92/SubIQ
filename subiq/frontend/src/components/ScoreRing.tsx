"use client";

/**
 * SubIQ Score Ring - the visual centerpiece.
 * Renders a circular score gauge (0-100) with color coding.
 */

interface ScoreRingProps {
  score: number | null;
  confidence?: string | null;
  size?: number;
  showLabel?: boolean;
}

function getScoreColor(score: number): string {
  if (score >= 80) return "#059669"; // green
  if (score >= 60) return "#0D7377"; // teal
  if (score >= 40) return "#D97706"; // amber
  return "#DC2626"; // red
}

function getScoreLabel(score: number): string {
  if (score >= 80) return "Excellent";
  if (score >= 60) return "Good";
  if (score >= 40) return "Fair";
  return "At Risk";
}

export default function ScoreRing({
  score,
  confidence,
  size = 120,
  showLabel = true,
}: ScoreRingProps) {
  if (score === null || score === undefined) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-full border-4 border-gray-200"
        style={{ width: size, height: size }}
      >
        <span className="text-gray-400 text-sm">No Score</span>
      </div>
    );
  }

  const color = getScoreColor(score);
  const label = getScoreLabel(score);
  const radius = (size - 12) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = (score / 100) * circumference;
  const fontSize = size > 100 ? "text-3xl" : "text-2xl";

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          {/* Background circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#E5E7EB"
            strokeWidth="8"
          />
          {/* Score arc */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={`${progress} ${circumference - progress}`}
            style={{ transition: "stroke-dasharray 0.8s ease" }}
          />
        </svg>
        {/* Score number */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={`${fontSize} font-bold`} style={{ color }}>
            {score}
          </span>
          {confidence && (
            <span className="text-xs text-gray-400 capitalize">{confidence}</span>
          )}
        </div>
      </div>
      {showLabel && (
        <span className="text-sm font-medium" style={{ color }}>
          {label}
        </span>
      )}
    </div>
  );
}
