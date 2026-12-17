"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { GitCommitHorizontal, Loader2, MessageSquare, SendHorizonal, Waypoints } from "lucide-react";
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
          <strong key={`${keyPrefix}-b${i}-${j}`} className="text-[#EDEDED] font-medium">
            {s.slice(2, -2)}
          </strong>
        );
      }
      if (s.startsWith("`") && s.endsWith("`") && s.length > 2) {
        return (
          <code
            key={`${keyPrefix}-k${i}-${j}`}
            className="px-1.5 py-0.5 rounded bg-[#232325] text-[#EDEDED] text-xs font-mono border border-white/[0.08]"
          >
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
      <ul key={`ul-${listKey++}`} className="my-2 space-y-1.5 pl-1">
        {items.map((item, i) => (
          <li key={i} className="flex items-start gap-2 text-[13px] leading-5 text-[#A1A1A6]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#85858B] mt-2 shrink-0" />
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
        <h3 key={`h-${idx}`} className="text-sm font-medium text-[#EDEDED] mt-2 mb-2 flex items-center gap-2">
          <GitCommitHorizontal size={16} strokeWidth={1.5} className="text-[#85858B] shrink-0" />
          <span>{renderInline(line.slice(3), `h-${idx}`, onCitationClick)}</span>
        </h3>
      );
    } else if (/^\d+\.\s/.test(line)) {
      blocks.push(
        <p key={`n-${idx}`} className="text-[13px] leading-5 text-[#A1A1A6] my-1">
          {renderInline(line, `n-${idx}`, onCitationClick)}
        </p>
      );
    } else if (line.trim() === "") {
      blocks.push(<div key={`sp-${idx}`} className="h-2" />);
    } else {
      blocks.push(
        <p key={`p-${idx}`} className="text-[13px] leading-5 text-[#A1A1A6]">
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
    <aside className="flex flex-col h-full bg-[#111214]">
      <div className="flex items-center gap-2.5 px-3 py-2 bg-[#161719] border-b border-white/[0.08]">
        <span className="w-6 h-6 rounded-[4px] bg-[#1D1F22] border border-white/[0.08] flex items-center justify-center shrink-0">
          <MessageSquare size={13} strokeWidth={1.5} className="text-[#10B981]" />
        </span>
        <div className="min-w-0">
          <div className="text-xs font-medium text-[#EDEDED]">Architecture chat</div>
          <div className="text-[11px] text-[#71717A] truncate">Citation-grounded Graph-RAG</div>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto scrollbar-thin p-3 space-y-3">
        {messages.length === 0 && (
          <div className="space-y-3">
            <div className="rounded-[5px] border border-white/[0.08] bg-[#161719] p-3 space-y-1">
              <div className="text-xs font-medium text-[#EDEDED]">Query the architecture</div>
              <p className="text-[11.5px] text-[#A1A1AA] leading-5">
                Answers are built from the dependency graph and semantic index, with source line citations on every claim.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED.map((s) => (
                <button
                  key={s}
                  onClick={() => ask(s)}
                  className="text-left text-[11px] px-2.5 py-1.5 rounded-[5px] border border-white/[0.08] bg-[#161719] text-[#A1A1AA] hover:bg-[#1D1F22] hover:border-[#10B981]/35 hover:text-[#EDEDED] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981]"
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
              <div className="max-w-[88%] bg-[#1D1F22] border border-white/[0.08] text-[#EDEDED] text-xs leading-5 px-3 py-2 rounded-[5px]">
                {msg.content}
              </div>
            </div>
          ) : (
            <div key={i} className="flex justify-start">
              <div className="max-w-[96%] bg-[#161719] border border-white/[0.08] rounded-[5px] p-3 space-y-2.5">
                {typeof msg.confidence === "number" && msg.confidenceLabel && (
                  <ConfidenceBadge score={msg.confidence} label={msg.confidenceLabel} />
                )}
                <MarkdownLite content={msg.content} onCitationClick={onCitationClick} />
                {msg.subgraph && msg.subgraph.nodes.length > 0 && (
                  <button
                    onClick={() => onViewSubgraph(msg.subgraph!.nodes)}
                    className="h-7 flex items-center gap-1.5 text-[11px] font-medium text-[#EDEDED] bg-[#1D1F22] hover:bg-[#24272B] border border-white/[0.08] hover:border-[#10B981]/40 rounded-[5px] px-2.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981]"
                  >
                    <Waypoints size={13} strokeWidth={1.5} className="text-[#10B981]" />
                    <span className="tabular-nums">Highlight {msg.subgraph.nodes.length} evidence nodes</span>
                  </button>
                )}
              </div>
            </div>
          )
        )}

        {pending && (
          <div className="flex justify-start">
            <div className="bg-[#161719] border border-white/[0.08] rounded-[5px] px-3 py-2 flex items-center gap-2 text-xs text-[#A1A1AA]">
              <Loader2 size={14} strokeWidth={1.5} className="text-[#10B981] animate-spin shrink-0" />
              <span>Retrieving graph context</span>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-white/[0.08] p-2.5 bg-[#111214]">
        <div className="flex items-center gap-2 bg-[#0B0B0C] border border-white/[0.08] focus-within:border-[#10B981]/60 rounded-[5px] px-2.5 py-0.5 transition-colors duration-150">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") ask(input);
            }}
            placeholder="Ask about architecture"
            className="flex-1 bg-transparent text-xs text-[#EDEDED] placeholder:text-[#71717A] py-1.5 outline-none font-sans"
          />
          <button
            onClick={() => ask(input)}
            disabled={pending || input.trim() === ""}
            className="w-7 h-7 flex items-center justify-center rounded-[4px] text-[#34D399] hover:bg-[#1D1F22] disabled:text-[#71717A] disabled:hover:bg-transparent transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981]"
            aria-label="Send"
          >
            <SendHorizonal size={14} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </aside>
  );
}
