"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

/**
 * Page filters kept in the address, so Back, a refresh and links from other
 * pages all land on the same view. Setting a key to "" removes it.
 */
export function useUrlState() {
  const params = useSearchParams();
  const get = (key: string) => params.get(key) ?? "";
  const set = useCallback((patch: Record<string, string>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }, []);
  return { get, set };
}

/** Link to the Expenses page, already filtered. */
export function expensesHref(filters: { month?: string; category?: number; q?: string }) {
  const params = new URLSearchParams();
  if (filters.month) params.set("month", filters.month);
  if (filters.category) params.set("category", String(filters.category));
  if (filters.q) params.set("q", filters.q);
  return `/history?${params}`;
}
