import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "LeadOps Intelligence",
    template: "%s · LeadOps Intelligence",
  },
  description: "Multi-tenant B2B lead-generation CRM for LeadOps teams.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
