import { HandCoins, LayoutDashboard, ReceiptText, Settings, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/history", label: "Expenses", icon: ReceiptText },
  { href: "/loans", label: "Loans", icon: HandCoins },
  { href: "/settings", label: "Settings", icon: Settings },
];
