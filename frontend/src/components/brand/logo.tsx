"use client";

import { cn } from "@/lib/utils";

/** The "J" app mark (squircle), in flat brand green. */
export function LogoIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 86 86"
      className={className}
      role="img"
      aria-label="Spend Jot"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="3" y="3" width="80" height="80" rx="22" className="fill-brand" />
      <g transform="translate(0 2)">
        <path
          d="M56 33 L56 60 Q56 73.5 43 73.5 Q31.5 73.5 30 59.5"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="12.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="56" cy="17.5" r="8.6" fill="#FFFFFF" />
      </g>
    </svg>
  );
}

/** Icon + "Spend Jot" wordmark. */
export function Logo({
  className,
  iconClassName,
  showWordmark = true,
}: {
  className?: string;
  iconClassName?: string;
  showWordmark?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoIcon className={cn("h-9 w-9", iconClassName)} />
      {showWordmark && (
        <span className="font-display text-xl font-bold tracking-tight">
          Spend<span className="text-primary">Jot</span>
        </span>
      )}
    </span>
  );
}
