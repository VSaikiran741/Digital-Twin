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
  dot: string;
  accentLine: string;
  chip: string;
  halo: string;
  label: string;
}

const HALO = "0 0 0 1.5px #10B981";
const CHIP = "bg-[#1D1F22] text-[#A1A1AA] border-white/[0.08]";

export const TYPE_THEME: Record<ComponentType | "MODULE", TypeTheme> = {
  PAGE: {
    icon: Monitor,
    dot: "bg-[#38BDF8]",
    accentLine: "border-l-[#38BDF8]/80",
    chip: CHIP,
    halo: HALO,
    label: "PAGE",
  },
  COMPONENT: {
    icon: Box,
    dot: "bg-[#60A5FA]",
    accentLine: "border-l-[#60A5FA]/70",
    chip: CHIP,
    halo: HALO,
    label: "COMPONENT",
  },
  ROUTE: {
    icon: GitBranch,
    dot: "bg-[#38BDF8]",
    accentLine: "border-l-[#38BDF8]/70",
    chip: CHIP,
    halo: HALO,
    label: "ROUTE",
  },
  API_SERVICE: {
    icon: Cloud,
    dot: "bg-[#A78BFA]",
    accentLine: "border-l-[#A78BFA]/80",
    chip: CHIP,
    halo: HALO,
    label: "API SERVICE",
  },
  STORE: {
    icon: Shapes,
    dot: "bg-[#F59E0B]",
    accentLine: "border-l-[#F59E0B]/70",
    chip: CHIP,
    halo: HALO,
    label: "STORE",
  },
  TYPE: {
    icon: Braces,
    dot: "bg-[#71717A]",
    accentLine: "border-l-[#71717A]/60",
    chip: CHIP,
    halo: HALO,
    label: "TYPE",
  },
  CONTROLLER: {
    icon: Server,
    dot: "bg-[#FBBF24]",
    accentLine: "border-l-[#FBBF24]/80",
    chip: CHIP,
    halo: HALO,
    label: "CONTROLLER",
  },
  SERVICE: {
    icon: Cog,
    dot: "bg-[#2DD4BF]",
    accentLine: "border-l-[#2DD4BF]/80",
    chip: CHIP,
    halo: HALO,
    label: "SERVICE",
  },
  REPOSITORY: {
    icon: Database,
    dot: "bg-[#34D399]",
    accentLine: "border-l-[#34D399]/80",
    chip: CHIP,
    halo: HALO,
    label: "REPOSITORY",
  },
  ENTITY: {
    icon: Table2,
    dot: "bg-[#10B981]",
    accentLine: "border-l-[#10B981]/80",
    chip: CHIP,
    halo: HALO,
    label: "ENTITY",
  },
  CONFIG: {
    icon: Settings2,
    dot: "bg-[#A1A1AA]",
    accentLine: "border-l-[#A1A1AA]/60",
    chip: CHIP,
    halo: HALO,
    label: "CONFIG",
  },
  DTO: {
    icon: Braces,
    dot: "bg-[#71717A]",
    accentLine: "border-l-[#71717A]/60",
    chip: CHIP,
    halo: HALO,
    label: "DTO",
  },
  CLIENT: {
    icon: Network,
    dot: "bg-[#EF4444]",
    accentLine: "border-l-[#EF4444]/70",
    chip: CHIP,
    halo: HALO,
    label: "CLIENT",
  },
  DATABASE: {
    icon: HardDrive,
    dot: "bg-[#10B981]",
    accentLine: "border-l-[#10B981]/90",
    chip: CHIP,
    halo: HALO,
    label: "DATABASE",
  },
  MODULE: {
    icon: Box,
    dot: "bg-[#71717A]",
    accentLine: "border-l-[#71717A]/60",
    chip: CHIP,
    halo: HALO,
    label: "MODULE",
  },
};

export const EDGE_STYLE: Record<
  string,
  { stroke: string; activeStroke: string; animated?: boolean; dash?: string; width: number }
> = {
  CALLS_REMOTE: { stroke: "#3F454A", activeStroke: "#34D399", animated: false, width: 1.5 },
  INJECTS: { stroke: "#32363B", activeStroke: "#10B981", width: 1.25 },
  RENDERS: { stroke: "#32363B", activeStroke: "#38BDF8", width: 1.25 },
  MAPS_TO: { stroke: "#32363B", activeStroke: "#10B981", dash: "3 3", width: 1.25 },
  PERSISTS_TO: { stroke: "#32363B", activeStroke: "#10B981", dash: "5 3", width: 1.25 },
  READS_STATE: { stroke: "#32363B", activeStroke: "#EAB308", dash: "2 4", width: 1.25 },
  WRITES_STATE: { stroke: "#32363B", activeStroke: "#F59E0B", dash: "2 4", width: 1.25 },
  CALLS_API: { stroke: "#32363B", activeStroke: "#34D399", width: 1.25 },
  USES: { stroke: "#2B2E33", activeStroke: "#A1A1AA", width: 1 },
  BELONGS_TO: { stroke: "#2B2E33", activeStroke: "#A1A1AA", dash: "3 3", width: 1 },
};

export const ALL_EDGE_TYPES = Object.keys(EDGE_STYLE);
