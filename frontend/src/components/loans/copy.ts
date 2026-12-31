import type { LoanDirection } from "@/lib/types";

/** Every direction-specific phrase, so the two sides stay worded consistently. */
export const LOAN_COPY: Record<
  LoanDirection,
  {
    total: string;
    addDescription: string;
    person: string;
    date: string;
    dateVerb: string;
    pay: string;
    payTitle: (person: string) => string;
    settle: string;
    settled: string;
    repaid: string;
    emptyTitle: string;
    emptyDescription: string;
  }
> = {
  lent: {
    total: "To collect",
    addDescription: "Record it now. It stays open until they pay you back.",
    person: "Who borrowed it?",
    date: "Date you gave it",
    dateVerb: "Lent",
    pay: "Got paid back",
    payTitle: (person) => `${person} paid you back`,
    settle: "Mark as collected",
    settled: "Collected",
    repaid: "collected",
    emptyTitle: "Nobody owes you money",
    emptyDescription: "When you lend someone money, add it here so you don’t lose track of it.",
  },
  borrowed: {
    total: "To return",
    addDescription: "Record it now. It stays open until you pay it back.",
    person: "Who lent it to you?",
    date: "Date you got it",
    dateVerb: "Borrowed",
    pay: "I paid back",
    payTitle: (person) => `You paid ${person} back`,
    settle: "Mark as returned",
    settled: "Returned",
    repaid: "returned",
    emptyTitle: "You don’t owe anyone",
    emptyDescription: "When you borrow money, add it here so you remember to return it.",
  },
};
