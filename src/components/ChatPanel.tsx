"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bot, CircuitBoard, SendHorizonal, Sparkles, Waypoints } from "lucide-react";
import { sendChat } from "@/services/api";
import type { ChatMessage } from "@/types";
import ConfidenceBadge from "./ConfidenceBadge";
import CitationLink from "./CitationLink";

interface Props {
  messages: ChatMessage[];
  setMessages: (fn: (prev: ChatMessage[]) => ChatMessage[]) => void;
  onCitationClick: (file: string, line: number) => void;
  onViewSubgraph: (nodes: string[]) => void;
}

const SUGGESTED = [
  "How does login work from the frontend to the database?",
  "Which pages call the article API?",
  "What breaks if UserApi changes?",
  "Show all frontend-to-backend connections",
  "What entities and tables exist in the backend?",
  "Which components violate the layered architecture?",
];

function renderInline(
  text: string,
  keyPrefix: string,
  onCitationClick: (file: string, line: number) => void
) {
  const parts = text.split(/(\[[^\][\n]+?:\d+\])/g);
  return parts.map((part, i) => {
    const cit = /^\[([^\][\n]+?):(\d+)\]$/.exec(part);
    if (cit) {
      return (
        <CitationLink
          key={`${keyPrefix}-c${i}`}
          file={cit[1]}
          line={Number(cit[2])}
          onClick={onCitationClick}
        />
      );
    }
    const sub = part.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return sub.map((s, j) => {
      if (s.startsWith("**") && s.endsWith("**")) {
        return (
          <strong key={`${keyPrefix}-b${i}-${j}`} className="text-[#E5E7EB] font-semibold">
            {s.slice(2, -2)}
          </strong>
        );
      }
      if (s.startsWith("`") && s.endsWith("`") && s.length > 2) {
        return (
          <code key={`${keyPrefix}-k${i}-${j}`} className="px-1 py-0.5 rounded bg-[#182235] text-[#38BDF8] text-[11px] font-mono border border-[#263449]">
            {s.slice(1, -1)}
          </code>
        );
      }
      return <span key={`${keyPrefix}-t${i}-${j}`}>{s}</span>;
    });
  });
}

function MarkdownLite({
  content,
  onCitationClick,
}: {
  content: string;
  onCitationClick: (file: string, line: number) => void;
}) {
  const lines = content.split("\n");
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let listKey = 0;

  const flushList = () => {
    if (list.length === 0) return;
    const items = list;
    blocks.push(
      <ul key={`ul-${listKey++}`} className="my-1.5 space-y-1 pl-1">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2 text-[13px] leading-relaxed text-[#94A3B8]">
            <span className="text-[#38BDF8] mt-1.5 shrink-0">▸</span>
            <span>{renderInline(item, `li-${listKey}-${i}`, onCitationClick)}</span>
          </li>
        ))}
      </ul>
    );
    list = [];
  };

  lines.forEach((line, idx) => {
    if (line.startsWith("- ")) {
      list.push(line.slice(2));
      return;
    }
    flushList();
    if (line.startsWith("## ")) {
      blocks.push(
        <h3 key={`h-${idx}`} className="text-sm font-semibold text-[#E5E7EB] mt-2 mb-1.5 flex items-center gap-2">
          <CircuitBoard size={14} className="text-[#38BDF8]" />
          {renderInline(line.slice(3), `h-${idx}`, onCitationClick)}
        </h3>
      );
    } else if (/^\d+\.\s/.test(line)) {
      blocks.push(
        <p key={`n-${idx}`} className="text-[13px] leading-relaxed text-[#94A3B8] my-1">
          {renderInline(line, `n-${idx}`, onCitationClick)}
        </p>
      );
    } else if (line.trim() === "") {
      blocks.push(<div key={`sp-${idx}`} className="h-1.5" />);
    } else {
      blocks.push(
        <p key={`p-${idx}`} className="text-[13px] leading-relaxed text-[#94A3B8]">
          {renderInline(line, `p-${idx}`, onCitationClick)}
        </p>
      );
    }
  });
  flushList();
  return <div>{blocks}</div>;
}

export default function ChatPanel({ messages, setMessages, onCitationClick, onViewSubgraph }: Props) {
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || pending) return;
    setInput("");
    setPending(true);
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    try {
      const res = await sendChat(q);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.answer,
          citations: res.citations,
          confidence: res.confidence,
          confidenceLabel: res.confidenceLabel,
          subgraph: res.subgraph,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `**Request failed** — ${err instanceof Error ? err.message : "unknown error"}. Make sure a scan has completed.`,
        },
      ]);
    } finally {
      setPending(false);
    }
  };

  return (
    <aside className="flex flex-col h-full bg-[#111827] border-l border-[#263449]">
      <div className="flex items-center gap-2.5 px-4 py-3 bg-[#151E2E] border-b border-[#263449]">
        <span className="w-7 h-7 rounded-md bg-[#182235] border border-[#263449] flex items-center justify-center">
          <Bot size={15} className="text-[#38BDF8]" />
        </span>
        <div>
          <div className="text-xs font-semibold text-[#E5E7EB]">Architecture Chat</div>
          <div className="text-[10px] text-[#64748B] font-mono">Graph-RAG · grounded answers · file citations</div>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto scrollbar-thin px-4 py-4 space-y-3">
        {messages.length === 0 && (
          <div className="space-y-4">
            <div className="rounded-md border border-[#263449] bg-[#151E2E] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#E5E7EB] mb-1">
                <Sparkles size={13} className="text-[#38BDF8]" />
                Ask about the digital twin
              </div>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Answers are synthesized from the live architecture graph + semantic retrieval. Every claim carries a source citation.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED.map((s) => (
                <button
                  key={s}
                  onClick={() => ask(s)}
                  className="text-left text-[11px] px-2.5 py-1.5 rounded-md border border-[#263449] bg-[#151E2E] text-[#94A3B8] hover:border-[#38BDF8] hover:text-[#E5E7EB] transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, i) =>
          msg.role === "user" ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[88%] bg-[#1E293B] border border-[#263449] text-[#E5E7EB] text-[13px] px-3.5 py-2 rounded-md">
                {msg.content}
              </div>
            </div>
          ) : (
            <div key={i} className="flex justify-start">
              <div className="max-w-[96%] bg-[#151E2E] border border-[#263449] rounded-md px-3.5 py-3 space-y-2">
                {typeof msg.confidence === "number" && msg.confidenceLabel && (
                  <ConfidenceBadge score={msg.confidence} label={msg.confidenceLabel} />
                )}
                <MarkdownLite content={msg.content} onCitationClick={onCitationClick} />
                {msg.subgraph && msg.subgraph.nodes.length > 0 && (
                  <button
                    onClick={() => onViewSubgraph(msg.subgraph!.nodes)}
                    className="flex items-center gap-1.5 text-[11px] font-medium text-[#22C7D6] hover:text-white bg-[#22C7D6]/10 hover:bg-[#22C7D6]/20 border border-[#22C7D6]/30 rounded-md px-2.5 py-1 transition-colors"
                  >
                    <Waypoints size={12} />
                    Highlight {msg.subgraph.nodes.length} evidence nodes on graph
                  </button>
                )}
              </div>
            </div>
          )
        )}

        {pending && (
          <div className="flex justify-start">
            <div className="bg-[#151E2E] border border-[#263449] rounded-md px-3.5 py-2.5 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8] animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8] animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8] animate-bounce" style={{ animationDelay: "300ms" }} />
              <span className="text-[11px] text-[#64748B] ml-1">retrieving graph context…</span>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-[#263449] p-3 bg-[#151E2E]">
        <div className="flex items-center gap-2 bg-[#0B1120] border border-[#263449] focus-within:border-[#38BDF8] rounded-md px-3 transition-colors">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") ask(input);
            }}
            placeholder="Ask about the architecture…"
            className="flex-1 bg-transparent text-xs text-[#E5E7EB] placeholder:text-[#64748B] py-2.5 outline-none font-sans"
          />
          <button
            onClick={() => ask(input)}
            disabled={pending || input.trim() === ""}
            className="text-[#38BDF8] hover:text-white disabled:text-[#64748B] transition-colors"
            aria-label="Send"
          >
            <SendHorizonal size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}
