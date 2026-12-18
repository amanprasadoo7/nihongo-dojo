"use client";

import { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { TactileButton } from "@/components/TactileButton";

interface HankoModalProps {
  open: boolean;
  nodeTitle: string;
  wordsSpoken: number;
  newlyUnlockedTitle?: string | null;
  onContinue: () => void;
}

const PETALS = [
  { id: 0, x: -110, delay: 0.05, duration: 2.6, rotate: 45 },
  { id: 1, x: -65, delay: 0.2, duration: 2.9, rotate: -30 },
  { id: 2, x: -20, delay: 0.1, duration: 2.4, rotate: 70 },
  { id: 3, x: 25, delay: 0.25, duration: 2.8, rotate: -55 },
  { id: 4, x: 75, delay: 0.08, duration: 2.5, rotate: 40 },
  { id: 5, x: 115, delay: 0.3, duration: 3.0, rotate: -25 },
  { id: 6, x: 0, delay: 0.35, duration: 2.7, rotate: 60 },
];

export function HankoModal({
  open,
  nodeTitle,
  wordsSpoken,
  newlyUnlockedTitle,
  onContinue,
}: HankoModalProps) {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onContinue();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onContinue]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hanko-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-[#1E2421]/35 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-[#E6DFD3] bg-white p-7 text-center shadow-lg"
          >
            {/* Subtle drifting sakura petals */}
            {!prefersReduced && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-48 overflow-hidden"
              >
                {PETALS.map((petal) => (
                  <motion.span
                    key={petal.id}
                    initial={{ opacity: 0, y: -12, x: petal.x, rotate: 0 }}
                    animate={{
                      opacity: [0, 0.85, 0],
                      y: [-12, 165],
                      x: [petal.x, petal.x + (petal.id % 2 === 0 ? 18 : -18)],
                      rotate: [0, petal.rotate],
                    }}
                    transition={{
                      duration: petal.duration,
                      delay: petal.delay,
                      ease: "easeOut",
                    }}
                    className="absolute left-1/2 top-0 h-3 w-2 rounded-full bg-[#F4C7C3]"
                    style={{ borderRadius: "70% 30% 70% 30%" }}
                  />
                ))}
              </div>
            )}

            {/* Vermilion Hanko Stamp */}
            <div className="relative z-10 mx-auto mb-4 flex h-24 w-24 items-center justify-center">
              <motion.div
                initial={
                  prefersReduced
                    ? { opacity: 1, scale: 1, rotate: -6 }
                    : { opacity: 0, scale: 1.6, rotate: -14 }
                }
                animate={{ opacity: 1, scale: 1, rotate: -6 }}
                transition={{
                  type: "spring",
                  stiffness: 320,
                  damping: 22,
                  delay: 0.08,
                }}
                className="flex h-20 w-20 flex-col items-center justify-center rounded-full border-[3px] border-[#C9543F] bg-[#FBECE9]/75 text-[#C9543F] shadow-sm select-none"
              >
                <span className="font-jp text-2xl font-bold leading-none tracking-tight">
                  済
                </span>
                <span className="mt-1 text-[9px] font-semibold tracking-wider uppercase">
                  DONE
                </span>
              </motion.div>
            </div>

            <h2
              id="hanko-title"
              className="relative z-10 font-jp text-xl font-bold text-[#1E2421]"
            >
              Lesson Complete
            </h2>
            <p className="relative z-10 mt-1 text-sm text-[#6A706C]">
              {nodeTitle}
            </p>

            <div className="relative z-10 mt-5 flex items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DFD3] bg-[#FAF7F2] px-3.5 py-1.5 text-xs font-medium text-[#1E2421]">
                <Sparkles className="h-3.5 w-3.5 text-[#3E7B5A]" />
                +{wordsSpoken} words spoken
              </span>
            </div>

            {newlyUnlockedTitle && (
              <p className="relative z-10 mt-3 rounded-xl border border-[#3E7B5A]/25 bg-[#EAF2ED] px-3 py-2 text-xs font-medium text-[#2C5A41]">
                Next step unlocked: {newlyUnlockedTitle}
              </p>
            )}

            <div className="relative z-10 mt-6">
              <TactileButton
                variant="primary"
                size="lg"
                className="w-full"
                onClick={onContinue}
              >
                Back to Zen Path
              </TactileButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
