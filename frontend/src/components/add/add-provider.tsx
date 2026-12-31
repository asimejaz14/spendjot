"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { LoanDirection } from "@/lib/types";
import { AddDialog } from "./add-dialog";

export type AddKind = "expense" | LoanDirection;

const AddContext = createContext<(kind?: AddKind) => void>(() => {});

/** Opens the one Add dialog. Without a kind, it starts on whatever this page is about. */
export const useAdd = () => useContext(AddContext);

function kindForPage(): AddKind {
  const { pathname, search } = window.location;
  if (pathname !== "/loans") return "expense";
  return new URLSearchParams(search).get("tab") === "borrowed" ? "borrowed" : "lent";
}

/** The Add dialog lives here once, so it works the same from every page. */
export function AddProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<AddKind>("expense");

  const add = useCallback((next?: AddKind) => {
    setKind(next ?? kindForPage());
    setOpen(true);
  }, []);

  // "N" for new, unless the user is typing or already in a dialog or menu.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "n" || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable=true]"))
        return;
      if (document.querySelector("[role=dialog], [role=menu], [role=listbox]")) return;
      e.preventDefault();
      add();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [add]);

  const dialog = useMemo(
    () => <AddDialog open={open} onOpenChange={setOpen} kind={kind} onKindChange={setKind} />,
    [open, kind],
  );

  return (
    <AddContext.Provider value={add}>
      {children}
      {dialog}
    </AddContext.Provider>
  );
}
