interface Props {
  score: number; // 0..1
  label: string;
}

export default function ConfidenceBadge({ score, label }: Props) {
  const pct = Math.round(score * 100);
  const isHigh = label === "HIGH";
  const isMed = label === "MEDIUM";

  const dotColor = isHigh ? "bg-[#10B981]" : isMed ? "bg-[#EAB308]" : "bg-[#EF4444]";
  const textColor = isHigh ? "text-[#34D399]" : isMed ? "text-[#EAB308]" : "text-[#EF4444]";
  const text = isHigh ? "High confidence" : isMed ? "Medium confidence" : "Low evidence";

  return (
    <span
      className="inline-flex items-center gap-2 px-2 py-0.5 rounded-[4px] text-[11px] font-normal bg-[#1D1F22] border border-white/[0.08] text-[#A1A1AA]"
      title="Blend of semantic similarity, graph evidence volume and retrieval agreement"
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
      <span className={textColor}>{text}</span>
      <span className="font-mono text-[#EDEDED] tabular-nums">{pct}%</span>
    </span>
  );
}
