"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Navbar from "@/components/Navbar";
import LeftSidebar from "@/components/LeftSidebar";
import GraphCanvas from "@/components/GraphCanvas";
import RightSidebar from "@/components/RightSidebar";
import BlastRadiusModal from "@/components/BlastRadiusModal";
import ConnectRepoModal from "@/components/ConnectRepoModal";
import DriftReportModal from "@/components/DriftReportModal";
import EvaluateModal from "@/components/EvaluateModal";
import SecurityModal from "@/components/SecurityModal";
import {
  getBlastRadius,
  getDrift,
  getEvaluation,
  getGraph,
  getHistory,
  getRepos,
  getSecurityReport,
  getStatus,
  triggerScan,
} from "@/services/api";
import type { RepoConfig } from "@/lib/manifest";
import type {
  BlastRadiusResult,
  ChatMessage,
  DriftViolation,
  EvaluationReport,
  GitCommitEntry,
  GraphEdge,
  GraphNode,
  SecurityReport,
  StatusResponse,
} from "@/types";

export default function App() {
  const [status, setStatus] = useState<(StatusResponse & { error?: string | null }) | null>(null);
  const [graph, setGraph] = useState<{ nodes: GraphNode[]; edges: GraphEdge[] }>({
    nodes: [],
    edges: [],
  });
  const [repos, setRepos] = useState<RepoConfig[]>([]);
  const [graphLoading, setGraphLoading] = useState(true);
  const [scanning, setScanning] = useState(false);

  // Sidebars & resizing
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(264);
  const [rightWidth, setRightWidth] = useState(340);
  const [rightTab, setRightTab] = useState<"inspector" | "chat">("inspector");
  const [mobilePane, setMobilePane] = useState<"left" | "graph" | "right">("graph");

  // Selection & inspection
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [inspectorBlast, setInspectorBlast] = useState<BlastRadiusResult | null>(null);
  const [inspectorBlastLoading, setInspectorBlastLoading] = useState(false);

  // Chat
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  // Blast mode modal overlay
  const [blastMode, setBlastMode] = useState(false);
  const [blastSelection, setBlastSelection] = useState<{
    component: string;
    result: BlastRadiusResult;
  } | null>(null);
  const [blastModalOpen, setBlastModalOpen] = useState(false);

  // Diagnostics / Security / Repos / Evaluate / History
  const [driftOpen, setDriftOpen] = useState(false);
  const [driftLoading, setDriftLoading] = useState(false);
  const [violations, setViolations] = useState<DriftViolation[] | null>(null);

  const [evaluating, setEvaluating] = useState(false);
  const [evalReport, setEvalReport] = useState<EvaluationReport | null>(null);

  const [reposOpen, setReposOpen] = useState(false);

  const [securityOpen, setSecurityOpen] = useState(false);
  const [securityLoading, setSecurityLoading] = useState(false);
  const [securityReport, setSecurityReport] = useState<SecurityReport | null>(null);

  const [historySource, setHistorySource] = useState<"git" | "timeline">("timeline");
  const [commits, setCommits] = useState<GitCommitEntry[]>([]);

  const [highlightNodes, setHighlightNodes] = useState<string[]>([]);
  const [focusRequest, setFocusRequest] = useState<{ file: string; line: number; seq: number } | null>(
    null
  );
  const focusSeq = useRef(0);
  const lastSyncRef = useRef<string | null>(null);

  const refreshGraph = useCallback(async () => {
    setGraphLoading(true);
    try {
      const [g, s, h, d, sec, r] = await Promise.all([
        getGraph(),
        getStatus(),
        getHistory(),
        getDrift(),
        getSecurityReport(),
        getRepos(),
      ]);
      setGraph(g);
      setStatus(s);
      lastSyncRef.current = s.lastSync ?? null;
      setHistorySource(h.source);
      setCommits(h.commits);
      setViolations(d);
      setSecurityReport(sec);
      setRepos(r.repositories);

      // Default inspector selection to the primary controller or API bridge if nothing selected yet
      setSelectedNodeId((prev) => {
        if (prev && g.nodes.some((n) => n.id === prev)) return prev;
        const preferred =
          g.nodes.find((n) => n.data.componentType === "CONTROLLER") ??
          g.nodes.find((n) => n.data.componentType === "API_SERVICE") ??
          g.nodes[0];
        return preferred ? preferred.id : null;
      });
    } catch (err) {
      console.error(err);
    } finally {
      setGraphLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshGraph();
  }, [refreshGraph]);

  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const nextStatus = await getStatus();
        setStatus(nextStatus);
        if (
          nextStatus.lastSync &&
          lastSyncRef.current &&
          nextStatus.lastSync !== lastSyncRef.current &&
          nextStatus.status !== "scanning"
        ) {
          void refreshGraph();
        }
      } catch {
        /* keep last known status */
      }
    }, 2500);
    return () => clearInterval(t);
  }, [refreshGraph]);

  // Load real blast-radius data whenever the selected component changes
  const loadInspectorBlast = useCallback(
    async (component: string, action: "modify" | "rename_endpoint" | "remove" = "modify") => {
      setInspectorBlastLoading(true);
      try {
        const res = await getBlastRadius(component, 3, action);
        setInspectorBlast(res);
      } catch {
        setInspectorBlast(null);
      } finally {
        setInspectorBlastLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!selectedNodeId) {
      setInspectorBlast(null);
      return;
    }
    void loadInspectorBlast(selectedNodeId, "modify");
  }, [selectedNodeId, loadInspectorBlast]);

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph.nodes, selectedNodeId]
  );

  const handleSelectNode = useCallback((node: GraphNode | null) => {
    if (!node) {
      setSelectedNodeId(null);
      return;
    }
    setSelectedNodeId(node.id);
    setRightOpen(true);
    setRightTab("inspector");
    focusSeq.current += 1;
    setFocusRequest({ file: node.data.file, line: node.data.startLine, seq: focusSeq.current });
  }, []);

  const handleRescan = async () => {
    setScanning(true);
    try {
      await triggerScan();
      await refreshGraph();
    } catch (err) {
      console.error(err);
    } finally {
      setScanning(false);
    }
  };

  const handleRequestBlast = async (
    component: string,
    action: "modify" | "rename_endpoint" | "remove" = "modify"
  ) => {
    try {
      const result = await getBlastRadius(component, 3, action);
      setBlastSelection({ component, result });
      setBlastModalOpen(true);
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenDrift = async () => {
    setDriftOpen(true);
    setDriftLoading(true);
    try {
      setViolations(await getDrift());
    } catch (err) {
      console.error(err);
      setViolations([]);
    } finally {
      setDriftLoading(false);
    }
  };

  const handleOpenSecurity = async () => {
    setSecurityOpen(true);
    setSecurityLoading(true);
    try {
      setSecurityReport(await getSecurityReport());
    } catch (err) {
      console.error(err);
      setSecurityReport(null);
    } finally {
      setSecurityLoading(false);
    }
  };

  const handleEvaluate = async () => {
    setEvaluating(true);
    try {
      setEvalReport(await getEvaluation());
    } catch (err) {
      console.error(err);
    } finally {
      setEvaluating(false);
    }
  };

  const handleCitationClick = useCallback(
    (file: string, line: number) => {
      const matchingNode =
        graph.nodes.find(
          (n) => n.data.file === file && line >= n.data.startLine && line <= n.data.endLine
        ) ?? graph.nodes.find((n) => n.data.file === file);
      if (matchingNode) setSelectedNodeId(matchingNode.id);
      focusSeq.current += 1;
      setFocusRequest({ file, line, seq: focusSeq.current });
      setMobilePane("graph");
    },
    [graph.nodes]
  );

  const handleViewSubgraph = useCallback((nodes: string[]) => {
    setHighlightNodes(nodes);
    setMobilePane("graph");
  }, []);

  // Mouse drag handlers for collapsible/resizable sidebars
  const startResize = (side: "left" | "right", startX: number) => {
    const startW = side === "left" ? leftWidth : rightWidth;
    const onMove = (e: MouseEvent) => {
      const delta = e.clientX - startX;
      if (side === "left") {
        setLeftWidth(Math.min(380, Math.max(200, startW + delta)));
      } else {
        setRightWidth(Math.min(480, Math.max(270, startW - delta)));
      }
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0B0B0C] text-[#EDEDED] flex flex-col font-sans">
      <Navbar
        status={status}
        scanning={scanning}
        blastMode={blastMode}
        onToggleBlastMode={(v) => {
          setBlastMode(v);
          if (!v) setBlastSelection(null);
          if (v) setMobilePane("graph");
        }}
        onRescan={handleRescan}
        onOpenRepos={() => setReposOpen(true)}
        onOpenDrift={handleOpenDrift}
        onOpenSecurity={handleOpenSecurity}
        onEvaluate={handleEvaluate}
        evaluating={evaluating}
        leftOpen={leftOpen}
        onToggleLeft={() => setLeftOpen((v) => !v)}
        rightOpen={rightOpen}
        onToggleRight={() => setRightOpen((v) => !v)}
        mobilePane={mobilePane}
        onChangeMobilePane={setMobilePane}
      />

      <main className="flex-1 flex flex-row overflow-hidden min-h-0">
        {/* Left Sidebar (Desktop resizable + Mobile switchable) */}
        <div
          style={{ width: leftOpen ? `${leftWidth}px` : "0px" }}
          className={`shrink-0 h-full min-h-0 overflow-hidden ${
            mobilePane === "left" ? "block !w-full lg:!w-auto" : leftOpen ? "hidden lg:block" : "hidden"
          }`}
        >
          <LeftSidebar
            nodes={graph.nodes}
            edges={graph.edges}
            repos={repos}
            violations={violations}
            securityReport={securityReport}
            selectedNodeId={selectedNodeId}
            onSelectNode={(n) => {
              handleSelectNode(n);
              setMobilePane("graph");
            }}
          />
        </div>

        {/* Left resize handle */}
        {leftOpen && (
          <div
            onMouseDown={(e) => startResize("left", e.clientX)}
            title="Drag to resize left sidebar"
            className="hidden lg:block w-1 cursor-col-resize bg-transparent hover:bg-[#10B981]/50 transition-colors shrink-0"
          />
        )}

        {/* Center Graph Workspace */}
        <section
          className={`relative flex-1 min-w-0 min-h-0 h-full bg-[#0B0B0C] ${
            mobilePane === "graph" ? "block" : "hidden lg:block"
          }`}
        >
          <GraphCanvas
            nodes={graph.nodes}
            edges={graph.edges}
            blastMode={blastMode}
            loading={graphLoading || scanning}
            highlightNodes={highlightNodes}
            selectedNodeId={selectedNodeId}
            focusRequest={focusRequest}
            onSelectNode={handleSelectNode}
            onRequestBlast={handleRequestBlast}
            blastSelection={blastSelection}
            onClearBlast={() => {
              setBlastSelection(null);
              setBlastMode(false);
            }}
            historySource={historySource}
            commits={commits}
            storageMode={status?.storageMode}
          />
        </section>

        {/* Right resize handle */}
        {rightOpen && (
          <div
            onMouseDown={(e) => startResize("right", e.clientX)}
            title="Drag to resize right sidebar"
            className="hidden lg:block w-1 cursor-col-resize bg-transparent hover:bg-[#10B981]/50 transition-colors shrink-0"
          />
        )}

        {/* Right Sidebar (Inspector | AI Chat) */}
        <div
          style={{ width: rightOpen ? `${rightWidth}px` : "0px" }}
          className={`shrink-0 h-full min-h-0 overflow-hidden ${
            mobilePane === "right" ? "block !w-full lg:!w-auto" : rightOpen ? "hidden lg:block" : "hidden"
          }`}
        >
          <RightSidebar
            activeTab={rightTab}
            onChangeTab={setRightTab}
            selectedNode={selectedNode}
            nodes={graph.nodes}
            edges={graph.edges}
            blastResult={inspectorBlast}
            blastLoading={inspectorBlastLoading}
            onChangeBlastAction={(act) =>
              selectedNodeId && void loadInspectorBlast(selectedNodeId, act)
            }
            violations={violations}
            securityReport={securityReport}
            highlightLine={selectedNode?.data.file === focusRequest?.file ? focusRequest?.line : null}
            onSelectNode={handleSelectNode}
            messages={messages}
            setMessages={setMessages}
            onCitationClick={handleCitationClick}
            onViewSubgraph={handleViewSubgraph}
          />
        </div>
      </main>

      {blastModalOpen && blastSelection && (
        <BlastRadiusModal
          component={blastSelection.component}
          result={blastSelection.result}
          onChangeAction={(action) => handleRequestBlast(blastSelection.component, action)}
          onClose={() => setBlastModalOpen(false)}
        />
      )}
      {driftOpen && (
        <DriftReportModal
          violations={violations}
          loading={driftLoading}
          onClose={() => setDriftOpen(false)}
        />
      )}
      {securityOpen && (
        <SecurityModal
          open={securityOpen}
          loading={securityLoading}
          report={securityReport}
          onClose={() => setSecurityOpen(false)}
        />
      )}
      {reposOpen && (
        <ConnectRepoModal
          open={reposOpen}
          onClose={() => setReposOpen(false)}
          onUpdated={refreshGraph}
        />
      )}
      {evalReport && <EvaluateModal report={evalReport} onClose={() => setEvalReport(null)} />}
    </div>
  );
}
