"use client";

import { useEffect, useState, type FormEvent } from "react";
import { FolderGit2, GitBranch, Loader2, RotateCcw, X } from "lucide-react";
import { getRepos, importRepo, resetRepos } from "@/services/api";
import type { RepoConfig } from "@/lib/manifest";

interface Props {
  open: boolean;
  onClose: () => void;
  onUpdated: () => Promise<void> | void;
}

export default function ConnectRepoModal({ open, onClose, onUpdated }: Props) {
  const [repos, setRepos] = useState<RepoConfig[]>([]);
  const [url, setUrl] = useState("");
  const [role, setRole] = useState<"auto" | "frontend" | "backend">("auto");
  const [language, setLanguage] = useState<"auto" | RepoConfig["language"]>("auto");
  const [replaceAll, setReplaceAll] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setStatusMsg(null);
    getRepos()
      .then((res) => setRepos(res.repositories))
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleImport = async (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim() || loading) return;
    setLoading(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await importRepo({
        url: url.trim(),
        role: role === "auto" ? undefined : role,
        language: language === "auto" ? undefined : language,
        replaceAll,
      });
      setRepos(res.repositories);
      setUrl("");
      setStatusMsg(
        `Connected ${res.imported.name} (${res.imported.language}) — scanned ${res.components} components in ${res.durationMs}ms`
      );
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await resetRepos();
      setRepos(res.repositories);
      setStatusMsg(`Restored default repositories — ${res.components} components, ${res.edges} edges`);
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 sm:p-6" onClick={onClose}>
      <div
        className="w-full max-w-2xl bg-[#111214] border border-white/[0.1] rounded-[6px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 bg-[#161719] border-b border-white/[0.08] gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-7 h-7 rounded-[5px] bg-[#1D1F22] border border-white/[0.08] flex items-center justify-center shrink-0">
              <FolderGit2 size={15} strokeWidth={1.5} className="text-[#10B981]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-medium text-[#EDEDED]">Repository connections</h2>
              <p className="text-xs text-[#85858B] truncate">
                Import any public GitHub repo (JS, TS/NestJS, Java, Python) via shallow git clone + BFS scan
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close repository connections"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#EDEDED] hover:bg-[#2A2A2D] transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#38BDF8]"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto scrollbar-thin p-6 space-y-5">
          <form onSubmit={handleImport} className="space-y-3 bg-[#141415] border border-white/[0.08] rounded-xl p-4">
            <div className="text-xs font-medium text-[#EDEDED]">Connect GitHub repository</div>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/owner/repository"
              disabled={loading}
              className="w-full h-9 bg-[#19191B] border border-white/[0.08] rounded-lg px-3 text-xs font-mono text-[#EDEDED] placeholder-[#85858B] outline-none focus:border-[#38BDF8] transition-colors duration-150"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs text-[#85858B]">
                <span>Role</span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as typeof role)}
                  disabled={loading}
                  className="w-full h-8 bg-[#19191B] border border-white/[0.08] rounded-lg px-2 text-xs text-[#EDEDED] outline-none focus:border-[#38BDF8]"
                >
                  <option value="auto">Auto-detect</option>
                  <option value="frontend">Frontend</option>
                  <option value="backend">Backend</option>
                </select>
              </label>
              <label className="space-y-1 text-xs text-[#85858B]">
                <span>Language</span>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as typeof language)}
                  disabled={loading}
                  className="w-full h-8 bg-[#19191B] border border-white/[0.08] rounded-lg px-2 text-xs text-[#EDEDED] outline-none focus:border-[#38BDF8]"
                >
                  <option value="auto">Auto-detect</option>
                  <option value="typescript">TypeScript / NestJS / Next</option>
                  <option value="javascript">JavaScript / React</option>
                  <option value="java">Java / Spring Boot</option>
                  <option value="python">Python / FastAPI / Flask</option>
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs text-[#A1A1A6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={replaceAll}
                  onChange={(e) => setReplaceAll(e.target.checked)}
                  disabled={loading}
                  className="accent-[#38BDF8] w-3.5 h-3.5 rounded"
                />
                <span>Replace sample repo for matching role</span>
              </label>
              <button
                type="submit"
                disabled={loading || !url.trim()}
                className="h-8 px-4 rounded-[5px] bg-[#10B981]/15 border border-[#10B981]/40 text-xs font-medium text-[#EDEDED] hover:bg-[#10B981]/25 disabled:opacity-40 flex items-center gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981]"
              >
                {loading ? <Loader2 size={15} strokeWidth={1.5} className="animate-spin text-[#10B981]" /> : <GitBranch size={15} strokeWidth={1.5} className="text-[#10B981]" />}
                <span>{loading ? "Cloning & scanning" : "Connect & scan"}</span>
              </button>
            </div>
            {error && (
              <div className="text-xs text-[#E5484D] bg-[#E5484D]/10 border border-[#E5484D]/25 rounded-lg px-3 py-2">
                {error}
              </div>
            )}
            {statusMsg && (
              <div className="text-xs text-[#4CC38A] bg-[#4CC38A]/10 border border-[#4CC38A]/25 rounded-lg px-3 py-2">
                {statusMsg}
              </div>
            )}
          </form>

          <div className="space-y-2">
            <div className="text-xs font-medium text-[#85858B] tabular-nums">
              Active repositories ({repos.length})
            </div>
            <div className="border border-white/[0.08] rounded-xl bg-[#141415] divide-y divide-white/[0.06]">
              {repos.map((r) => (
                <div key={`${r.name}-${r.path}`} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-[#EDEDED] truncate">{r.name}</span>
                      <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#232325] text-[#A1A1A6] border border-white/[0.06]">
                        {r.type}
                      </span>
                      <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#38BDF8]/10 text-[#38BDF8] border border-[#38BDF8]/25">
                        {r.language}
                      </span>
                    </div>
                    <div className="text-xs font-mono text-[#85858B] truncate mt-1">
                      {r.remoteUrl ?? r.path}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-[#232325] border-t border-white/[0.08] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleReset}
            disabled={loading}
            className="h-9 text-xs font-medium px-3 rounded-lg bg-[#19191B] border border-white/[0.08] text-[#A1A1A6] hover:text-[#EDEDED] hover:bg-[#2A2A2D] hover:border-white/[0.16] flex items-center gap-2 transition-colors duration-150 disabled:opacity-40"
          >
            <RotateCcw size={16} strokeWidth={1.5} />
            <span>Reset to sample repos</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-9 text-xs font-medium px-4 rounded-lg bg-[#19191B] border border-white/[0.08] text-[#EDEDED] hover:bg-[#2A2A2D] hover:border-white/[0.16] transition-colors duration-150"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
