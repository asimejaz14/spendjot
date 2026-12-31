import type { Metadata } from "next";

// Tab title: "Spend Jot - Expenses" (template lives in the root layout).
export const metadata: Metadata = { title: "Expenses" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
