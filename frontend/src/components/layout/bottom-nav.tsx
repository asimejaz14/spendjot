"use client";

import { motion } from "framer-motion";
import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAdd } from "@/components/add/add-provider";
import { cn } from "@/lib/utils";
import { NAV_ITEMS, type NavItem } from "./nav-items";

/** Phone navigation: two pages, Add in the middle under the thumb, two pages. */
export function BottomNav() {
  const add = useAdd();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {NAV_ITEMS.slice(0, 2).map((item) => (
        <NavLink key={item.href} item={item} />
      ))}
      <div className="flex h-16 flex-1 items-center justify-center">
        <motion.button
          type="button"
          aria-label="Add an expense or a loan"
          onClick={() => add()}
          whileTap={{ scale: 0.92 }}
          transition={{ type: "spring", stiffness: 520, damping: 28 }}
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white"
        >
          <Plus className="h-6 w-6" />
        </motion.button>
      </div>
      {NAV_ITEMS.slice(2).map((item) => (
        <NavLink key={item.href} item={item} />
      ))}
    </nav>
  );
}

function NavLink({ item }: { item: NavItem }) {
  const pathname = usePathname();
  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      {active && (
        <motion.span
          layoutId="bottomnav-active"
          className="absolute top-0 h-0.5 w-10 rounded-full bg-primary"
          transition={{ type: "spring", stiffness: 380, damping: 32 }}
        />
      )}
      <Icon className="h-5 w-5" />
      {item.label}
    </Link>
  );
}
