"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useLayoutEffect, useRef, useState } from "react";

/**
 * Animates its height to follow its content, so a dialog grows/shrinks smoothly
 * instead of snapping when the form inside it swaps.
 */
export function AnimatedHeight({ children }: { children: React.ReactNode }) {
  const innerRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  const reduce = useReducedMotion();

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setHeight(entry.borderBoxSize[0].blockSize));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    // -m-1/p-1 leaves room so focus rings aren't clipped by overflow-hidden.
    <motion.div
      className="-m-1 overflow-hidden"
      initial={false}
      animate={{ height }}
      transition={
        reduce ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 38, mass: 0.9 }
      }
    >
      <div ref={innerRef} className="grid gap-4 p-1">
        {children}
      </div>
    </motion.div>
  );
}
