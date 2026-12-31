import type { Metadata } from "next";

// Tab title: "Spend Jot - Loans" (template lives in the root layout).
export const metadata: Metadata = { title: "Loans" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
