import { FileCode2 } from "lucide-react";

interface Props {
  file: string;
  line: number;
  onClick?: (file: string, line: number) => void;
}

export default function CitationLink({ file, line, onClick }: Props) {
  return (
    <button
      type="button"
      onClick={() => onClick?.(file, line)}
      title={`Jump to ${file}:${line} on the graph`}
      className="inline-flex items-center gap-1 align-baseline mx-1 px-1.5 py-0.5 rounded-[4px] bg-[#1D1F22] hover:bg-[#25282C] border border-white/[0.08] hover:border-[#10B981]/40 text-[#34D399] hover:text-[#EDEDED] text-[11px] font-mono tabular-nums cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981]"
    >
      <FileCode2 size={12} strokeWidth={1.5} className="text-[#71717A] shrink-0" />
      <span>{file}:{line}</span>
    </button>
  );
}
