import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "CodeContext AI v2 — Codebase Intelligence & Digital Twin",
  description:
    "Enterprise codebase intelligence platform: architecture digital twin, Graph-RAG chat with grounded citations, blast-radius analysis, and drift detection.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#0B1120] text-[#E5E7EB] antialiased selection:bg-[#22C7D6]/20 selection:text-[#22C7D6]">{children}</body>
    </html>
  );
}
