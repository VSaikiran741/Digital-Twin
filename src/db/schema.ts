import { sql } from "drizzle-orm";
import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";

export const components = pgTable("cc_components", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  type: text("type").notNull(),
  repo: text("repo").notNull(),
  file: text("file").notNull(),
  startLine: integer("start_line").notNull().default(1),
  endLine: integer("end_line").notNull().default(1),
  summary: text("summary").notNull().default(""),
  payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
  firstSeen: timestamp("first_seen", { withTimezone: true })
    .notNull()
    .defaultNow(),
  isActive: boolean("is_active").notNull().default(true),
});

export const edges = pgTable("cc_edges", {
  id: serial("id").primaryKey(),
  source: text("source").notNull(),
  target: text("target").notNull(),
  type: text("type").notNull(),
  protocol: text("protocol").notNull().default(""),
  firstSeen: timestamp("first_seen", { withTimezone: true })
    .notNull()
    .defaultNow(),
  isActive: boolean("is_active").notNull().default(true),
});

export const scanRuns = pgTable("cc_scan_runs", {
  id: serial("id").primaryKey(),
  finishedAt: timestamp("finished_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  componentCount: integer("component_count").notNull().default(0),
  edgeCount: integer("edge_count").notNull().default(0),
  durationMs: integer("duration_ms").notNull().default(0),
  changedFiles: jsonb("changed_files").notNull().default(sql`'[]'::jsonb`),
});

export type ComponentRow = typeof components.$inferSelect;
export type EdgeRow = typeof edges.$inferSelect;
