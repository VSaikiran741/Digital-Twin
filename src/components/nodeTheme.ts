import {
  Monitor,
  Box,
  Cloud,
  Server,
  Cog,
  Database,
  Table2,
  HardDrive,
  GitBranch,
  Shapes,
  Braces,
  Settings2,
  Network,
  type LucideIcon,
} from "lucide-react";
import type { ComponentType } from "@/types";

export interface TypeTheme {
  icon: LucideIcon;
  chip: string; // badge classes
  border: string; // left border color class
  halo: string; // clean outline for selection
  fill: string; // icon color
}

export const TYPE_THEME: Record<ComponentType | "MODULE", TypeTheme> = {
  PAGE: {
    icon: Monitor,
    chip: "bg-[#38BDF8]/10 text-[#38BDF8] border-[#38BDF8]/30",
    border: "border-l-[#38BDF8]",
    halo: "0 0 0 1.5px #38BDF8",
    fill: "text-[#38BDF8]",
  },
  COMPONENT: {
    icon: Box,
    chip: "bg-[#22C7D6]/10 text-[#22C7D6] border-[#22C7D6]/30",
    border: "border-l-[#22C7D6]",
    halo: "0 0 0 1.5px #22C7D6",
    fill: "text-[#22C7D6]",
  },
  ROUTE: {
    icon: GitBranch,
    chip: "bg-[#60A5FA]/10 text-[#60A5FA] border-[#60A5FA]/30",
    border: "border-l-[#60A5FA]",
    halo: "0 0 0 1.5px #60A5FA",
    fill: "text-[#60A5FA]",
  },
  API_SERVICE: {
    icon: Cloud,
    chip: "bg-[#14B8A6]/10 text-[#14B8A6] border-[#14B8A6]/30",
    border: "border-l-[#14B8A6]",
    halo: "0 0 0 1.5px #14B8A6",
    fill: "text-[#14B8A6]",
  },
  STORE: {
    icon: Shapes,
    chip: "bg-[#EAB308]/10 text-[#EAB308] border-[#EAB308]/30",
    border: "border-l-[#EAB308]",
    halo: "0 0 0 1.5px #EAB308",
    fill: "text-[#EAB308]",
  },
  TYPE: {
    icon: Braces,
    chip: "bg-[#64748B]/10 text-[#94A3B8] border-[#64748B]/30",
    border: "border-l-[#64748B]",
    halo: "0 0 0 1.5px #94A3B8",
    fill: "text-[#94A3B8]",
  },
  CONTROLLER: {
    icon: Server,
    chip: "bg-[#818CF8]/10 text-[#818CF8] border-[#818CF8]/30",
    border: "border-l-[#818CF8]",
    halo: "0 0 0 1.5px #818CF8",
    fill: "text-[#818CF8]",
  },
  SERVICE: {
    icon: Cog,
    chip: "bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/30",
    border: "border-l-[#22C55E]",
    halo: "0 0 0 1.5px #22C55E",
    fill: "text-[#22C55E]",
  },
  REPOSITORY: {
    icon: Database,
    chip: "bg-[#F97316]/10 text-[#F97316] border-[#F97316]/30",
    border: "border-l-[#F97316]",
    halo: "0 0 0 1.5px #F97316",
    fill: "text-[#F97316]",
  },
  ENTITY: {
    icon: Table2,
    chip: "bg-[#10B981]/10 text-[#10B981] border-[#10B981]/30",
    border: "border-l-[#10B981]",
    halo: "0 0 0 1.5px #10B981",
    fill: "text-[#10B981]",
  },
  CONFIG: {
    icon: Settings2,
    chip: "bg-[#A855F7]/10 text-[#A855F7] border-[#A855F7]/30",
    border: "border-l-[#A855F7]",
    halo: "0 0 0 1.5px #A855F7",
    fill: "text-[#A855F7]",
  },
  DTO: {
    icon: Braces,
    chip: "bg-[#64748B]/10 text-[#94A3B8] border-[#64748B]/30",
    border: "border-l-[#64748B]",
    halo: "0 0 0 1.5px #94A3B8",
    fill: "text-[#94A3B8]",
  },
  CLIENT: {
    icon: Network,
    chip: "bg-[#F43F5E]/10 text-[#F43F5E] border-[#F43F5E]/30",
    border: "border-l-[#F43F5E]",
    halo: "0 0 0 1.5px #F43F5E",
    fill: "text-[#F43F5E]",
  },
  DATABASE: {
    icon: HardDrive,
    chip: "bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/30",
    border: "border-l-[#22C55E]",
    halo: "0 0 0 1.5px #22C55E",
    fill: "text-[#22C55E]",
  },
  MODULE: {
    icon: Box,
    chip: "bg-[#64748B]/10 text-[#94A3B8] border-[#64748B]/30",
    border: "border-l-[#64748B]",
    halo: "0 0 0 1.5px #94A3B8",
    fill: "text-[#94A3B8]",
  },
};

export const EDGE_STYLE: Record<string, { stroke: string; animated?: boolean; dash?: string; width: number }> = {
  CALLS_REMOTE: { stroke: "#22C7D6", animated: true, width: 1.5 },
  INJECTS: { stroke: "#818CF8", width: 1.25 },
  RENDERS: { stroke: "#38BDF8", width: 1.25 },
  MAPS_TO: { stroke: "#A78BFA", dash: "3 3", width: 1.25 },
  PERSISTS_TO: { stroke: "#22C55E", dash: "5 3", width: 1.25 },
  READS_STATE: { stroke: "#EAB308", dash: "2 4", width: 1.25 },
  WRITES_STATE: { stroke: "#F97316", dash: "2 4", width: 1.25 },
  CALLS_API: { stroke: "#38BDF8", width: 1.25 },
  USES: { stroke: "#475569", dash: "3 3", width: 1.25 },
  BELONGS_TO: { stroke: "#22C55E", dash: "6 3", width: 1.25 },
};

export const ALL_EDGE_TYPES = Object.keys(EDGE_STYLE);
