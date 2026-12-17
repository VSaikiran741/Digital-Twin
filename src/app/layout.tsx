import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "CodeContext AI v2 — Architecture Digital Twin",
  description:
    "Codebase intelligence workbench: architecture graph, citation-grounded Graph-RAG chat, blast-radius analysis, and drift checks.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#0B0B0C] text-[#EDEDED] font-sans antialiased selection:bg-[#10B981]/25 selection:text-[#EDEDED]">
        {children}
      </body>
    </html>
  );
}
