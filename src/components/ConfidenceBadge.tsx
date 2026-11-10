interface Props {
  score: number; // 0..1
  label: string;
}

export default function ConfidenceBadge({ score, label }: Props) {
  const pct = Math.round(score * 100);
  const isHigh = label === "HIGH";
  const isMed = label === "MEDIUM";

  const dotColor = isHigh ? "bg-[#22C55E]" : isMed ? "bg-[#EAB308]" : "bg-[#EF4444]";
  const textColor = isHigh ? "text-[#22C55E]" : isMed ? "text-[#EAB308]" : "text-[#EF4444]";
  const text = isHigh ? "High confidence" : isMed ? "Medium confidence" : "Low evidence";

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#182235] border border-[#263449] text-[#94A3B8]"
      title="Blend of semantic similarity, graph evidence volume and retrieval agreement"
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
      <span className={textColor}>{text}</span>
      <span className="font-mono text-[#E5E7EB]">{pct}%</span>
    </span>
  );
}
