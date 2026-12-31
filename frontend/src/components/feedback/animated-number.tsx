"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const DIGIT = /\d/;

/**
 * An odometer: each digit rolls to its new value, so a changed total is noticed
 * without the figure ever showing a wrong in-between amount. Screen readers get
 * the plain text.
 */
export function AnimatedNumber({
  value,
  format = (v) => String(Math.round(v)),
  className,
}: {
  value: number;
  format?: (value: number) => string;
  className?: string;
}) {
  const text = format(value);
  return (
    <span className={cn("whitespace-nowrap", className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex">
        {text.split("").map((char, i) => {
          // Keyed from the right, so the units stay the units when digits are added.
          const place = text.length - i;
          return DIGIT.test(char) ? (
            <RollingDigit key={`d${place}`} digit={Number(char)} />
          ) : (
            <span key={`s${place}`} className="whitespace-pre">
              {char}
            </span>
          );
        })}
      </span>
    </span>
  );
}

function RollingDigit({ digit }: { digit: number }) {
  return (
    <span className="relative inline-block overflow-hidden">
      <span className="invisible">{digit}</span>
      <motion.span
        className="absolute inset-x-0 top-0 flex flex-col text-center"
        initial={{ y: "0%" }}
        animate={{ y: `${digit * -10}%` }}
        transition={{ type: "spring", duration: 0.7, bounce: 0 }}
      >
        {DIGITS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </motion.span>
    </span>
  );
}
