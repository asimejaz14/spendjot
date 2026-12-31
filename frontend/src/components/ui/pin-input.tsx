"use client";

import { motion, useAnimationControls } from "framer-motion";
import * as React from "react";
import { cn } from "@/lib/utils";

interface PinInputProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  /** masks digits like a password */
  mask?: boolean;
  invalid?: boolean;
  /** Fires once when the last digit goes in. */
  onComplete?: (value: string) => void;
}

export function PinInput({
  value,
  onChange,
  length = 6,
  autoFocus = false,
  disabled = false,
  ariaLabel = "PIN",
  mask = true,
  invalid = false,
  onComplete,
}: PinInputProps) {
  const refs = React.useRef<Array<HTMLInputElement | null>>([]);
  const digits = React.useMemo(() => value.split("").slice(0, length), [value, length]);

  React.useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);

  // Feedback on a rejected PIN: a quick horizontal shake. Rare (only fires on a
  // failed attempt) so it sits in the delight/feedback budget, and it's a
  // `transform` keyframe so MotionConfig silences it under reduced-motion.
  const shake = useAnimationControls();
  const wasInvalid = React.useRef(false);
  React.useEffect(() => {
    if (invalid && !wasInvalid.current) {
      shake.start({
        x: [0, -6, 6, -4, 4, 0],
        transition: { duration: 0.36, ease: "easeInOut" },
      });
      if (!value) refs.current[0]?.focus();
    }
    wasInvalid.current = invalid;
  }, [invalid, shake, value]);

  // `value` never has gaps: typing in a later box fills the next empty one, so
  // what's on screen is always what gets submitted.
  const commit = (next: string, focusAt: number) => {
    onChange(next);
    refs.current[Math.max(0, Math.min(focusAt, length - 1))]?.focus();
    if (next.length === length && value.length < length) onComplete?.(next);
  };

  const insert = (index: number, raw: string) => {
    const typed = raw.replace(/\D/g, "");
    if (!typed) return;
    const at = Math.min(index, value.length);
    const next = (value.slice(0, at) + typed + value.slice(at + typed.length)).slice(0, length);
    commit(next, at + typed.length);
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const at = index < value.length ? index : value.length - 1;
      if (at >= 0) commit(value.slice(0, at) + value.slice(at + 1), at);
    } else if (e.key === "ArrowLeft" && index > 0) {
      refs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < length - 1) {
      refs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (pasted) commit(pasted, pasted.length);
  };

  return (
    <motion.div animate={shake} className="flex gap-2 sm:gap-3" role="group" aria-label={ariaLabel}>
      {Array.from({ length }).map((_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type={mask ? "password" : "text"}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          pattern="[0-9]*"
          maxLength={1}
          disabled={disabled}
          aria-label={`${ariaLabel} digit ${i + 1}`}
          value={digits[i] ?? ""}
          onChange={(e) => insert(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className={cn(
            "h-12 w-full min-w-0 rounded-xl border bg-background text-center text-lg font-semibold shadow-sm transition-[border-color,box-shadow,color]",
            "focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1 focus:ring-offset-background",
            invalid ? "border-destructive" : "border-input",
            "sm:h-14 sm:text-xl",
          )}
        />
      ))}
    </motion.div>
  );
}
