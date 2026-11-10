"use client";

import { History } from "lucide-react";

interface Props {
  total: number;
  value: number; // 0..100
  onChange: (value: number) => void;
  visible: number;
}

export default function TimeSlider({ total, value, onChange, visible }: Props) {
  return (
    <div className="w-full bg-[#111827] border-t border-[#263449] px-4 py-2 flex items-center gap-4 select-none">
      <span className="flex items-center gap-1.5 text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wider shrink-0">
        <History size={12} className="text-[#38BDF8]" />
        Evolution
      </span>
      <span className="text-[10px] text-[#64748B] font-mono shrink-0">scan start</span>
      <input
        type="range"
        min={5}
        max={100}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1 accent-[#22C7D6] cursor-pointer"
        aria-label="Reveal components over sync history"
      />
      <span className="text-[10px] text-[#64748B] font-mono shrink-0">latest</span>
      <span className="text-[11px] text-[#22C7D6] font-mono shrink-0 tabular-nums font-semibold">
        {visible}/{total} nodes
      </span>
    </div>
  );
}
