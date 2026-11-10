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
      className="inline-flex items-center gap-1 align-baseline mx-0.5 px-1.5 py-0.5 rounded bg-[#182235] hover:bg-[#1E293B] border border-[#263449] text-[#38BDF8] hover:text-[#E5E7EB] text-[11px] font-mono cursor-pointer transition-colors"
    >
      <FileCode2 size={11} className="text-[#38BDF8]" />
      {file}:{line}
    </button>
  );
}
