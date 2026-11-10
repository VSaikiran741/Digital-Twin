"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Navbar from "@/components/Navbar";
import GraphCanvas from "@/components/GraphCanvas";
import ChatPanel from "@/components/ChatPanel";
import BlastRadiusModal from "@/components/BlastRadiusModal";
import DriftReportModal from "@/components/DriftReportModal";
import EvaluateModal from "@/components/EvaluateModal";
import {
  getBlastRadius,
  getDrift,
  getEvaluation,
  getGraph,
  getStatus,
  triggerScan,
} from "@/services/api";
import type {
  BlastRadiusResult,
  ChatMessage,
  DriftViolation,
  EvaluationReport,
  GraphEdge,
  GraphNode,
  StatusResponse,
} from "@/types";

export default function App() {
  const [status, setStatus] = useState<(StatusResponse & { error?: string | null }) | null>(null);
  const [graph, setGraph] = useState<{ nodes: GraphNode[]; edges: GraphEdge[] }>({ nodes: [], edges: [] });
  const [graphLoading, setGraphLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [blastMode, setBlastMode] = useState(false);
  const [blastSelection, setBlastSelection] = useState<{ component: string; result: BlastRadiusResult } | null>(null);
  const [blastModalOpen, setBlastModalOpen] = useState(false);
  const [driftOpen, setDriftOpen] = useState(false);
  const [driftLoading, setDriftLoading] = useState(false);
  const [violations, setViolations] = useState<DriftViolation[] | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [evalReport, setEvalReport] = useState<EvaluationReport | null>(null);
  const [highlightNodes, setHighlightNodes] = useState<string[]>([]);
  const [focusRequest, setFocusRequest] = useState<{ file: string; line: number; seq: number } | null>(null);
  const focusSeq = useRef(0);

  const refreshGraph = useCallback(async () => {
    setGraphLoading(true);
    try {
      const [g, s] = await Promise.all([getGraph(), getStatus()]);
      setGraph(g);
      setStatus(s);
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
        setStatus(await getStatus());
      } catch {
        /* keep last known status */
      }
    }, 6000);
    return () => clearInterval(t);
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

  const handleRequestBlast = async (component: string) => {
    try {
      const result = await getBlastRadius(component, 3);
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

  const handleCitationClick = useCallback((file: string, line: number) => {
    focusSeq.current += 1;
    setFocusRequest({ file, line, seq: focusSeq.current });
  }, []);

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0B1120] text-[#E5E7EB] flex flex-col font-sans select-none">
      <Navbar
        status={status}
        scanning={scanning}
        blastMode={blastMode}
        onToggleBlastMode={(v) => {
          setBlastMode(v);
          if (!v) setBlastSelection(null);
        }}
        onRescan={handleRescan}
        onOpenDrift={handleOpenDrift}
        onEvaluate={handleEvaluate}
        evaluating={evaluating}
        highlightActive={highlightNodes.length > 0}
        onClearHighlight={() => setHighlightNodes([])}
      />

      <main className="flex-1 flex overflow-hidden">
        <section className="relative flex-1 min-w-0 h-full bg-[#0B1120]">
          <GraphCanvas
            nodes={graph.nodes}
            edges={graph.edges}
            blastMode={blastMode}
            loading={graphLoading || scanning}
            highlightNodes={highlightNodes}
            focusRequest={focusRequest}
            onRequestBlast={handleRequestBlast}
            blastSelection={blastSelection}
            onClearBlast={() => {
              setBlastSelection(null);
              setBlastMode(false);
            }}
          />
        </section>
        <div className="w-[420px] shrink-0 h-full max-w-[45vw]">
          <ChatPanel
            messages={messages}
            setMessages={setMessages}
            onCitationClick={handleCitationClick}
            onViewSubgraph={(nodes) => setHighlightNodes(nodes)}
          />
        </div>
      </main>

      {blastModalOpen && blastSelection && (
        <BlastRadiusModal
          component={blastSelection.component}
          result={blastSelection.result}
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
      {evalReport && <EvaluateModal report={evalReport} onClose={() => setEvalReport(null)} />}
    </div>
  );
}
