"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { RotateCcw, X } from "lucide-react";
import { TactileButton } from "@/components/TactileButton";
import { ScriptMode } from "@/types/dojo";

const SCRIPT_MODES: { id: ScriptMode; label: string }[] = [
  { id: "romaji_kana", label: "Romaji + Kana" },
  { id: "kana_furigana", label: "Kana + Furigana" },
  { id: "native", label: "Native" },
];

interface LessonShellProps {
  title: string;
  progress: number; // 0 to 1
  scriptMode?: ScriptMode;
  onScriptModeChange?: (mode: ScriptMode) => void;
  onSlowReplay?: () => void;
  slowReplayDisabled?: boolean;
  speakSlot?: ReactNode;
  onContinue?: () => void;
  continueLabel?: string;
  continueDisabled?: boolean;
  hideBottomBar?: boolean;
  children: ReactNode;
}

export function LessonShell({
  title,
  progress,
  scriptMode,
  onScriptModeChange,
  onSlowReplay,
  slowReplayDisabled = false,
  speakSlot,
  onContinue,
  continueLabel = "Continue",
  continueDisabled = false,
  hideBottomBar = false,
  children,
}: LessonShellProps) {
  const clamped = Math.max(0.04, Math.min(1, progress));

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1E2421] flex flex-col">
      {/* Slim top bar */}
      <header className="sticky top-0 z-20 bg-[#FAF7F2]/95 backdrop-blur border-b border-[#E6DFD3]">
        <div className="mx-auto max-w-xl px-4 py-3 flex items-center gap-3">
          <Link
            href="/"
            aria-label="Exit lesson to Zen Path"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E6DFD3] bg-white text-[#6A706C] hover:text-[#1E2421] hover:bg-[#F3EDE3] transition-colors"
          >
            <X className="h-4 w-4" />
          </Link>

          <div className="flex-1 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#1E2421] truncate">{title}</span>
              <span className="text-[#6A706C] tabular-nums">
                {Math.round(clamped * 100)}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#E6DFD3]">
              <motion.div
                className="h-full rounded-full bg-[#3E7B5A]"
                initial={false}
                animate={{ width: `${clamped * 100}%` }}
                transition={{ type: "spring", stiffness: 320, damping: 26 }}
              />
            </div>
          </div>
        </div>

        {scriptMode && onScriptModeChange && (
          <div className="mx-auto max-w-xl px-4 pb-2.5 flex justify-end">
            <div
              role="group"
              aria-label="Script display mode"
              className="inline-flex rounded-xl border border-[#E6DFD3] bg-white p-0.5 text-[11px]"
            >
              {SCRIPT_MODES.map((m) => {
                const active = scriptMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onScriptModeChange(m.id)}
                    className={`relative rounded-lg px-2.5 py-1 font-medium transition-colors ${
                      active
                        ? "text-[#1E2421]"
                        : "text-[#6A706C] hover:text-[#1E2421]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="lesson-script-pill"
                        transition={{ type: "spring", stiffness: 320, damping: 26 }}
                        className="absolute inset-0 rounded-lg bg-[#EAF2ED] border border-[#3E7B5A]/25"
                      />
                    )}
                    <span className="relative z-10">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Centered lesson stage */}
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6 pb-28">
        {children}
      </main>

      {/* Pinned bottom action bar */}
      {!hideBottomBar && (onSlowReplay || speakSlot || onContinue) && (
        <footer className="sticky bottom-0 z-20 border-t border-[#E6DFD3] bg-[#FAF7F2]/95 backdrop-blur">
          <div className="mx-auto max-w-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            {onSlowReplay ? (
              <TactileButton
                variant="secondary"
                size="sm"
                disabled={slowReplayDisabled}
                onClick={onSlowReplay}
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#3E7B5A]" />
                0.8x Slow
              </TactileButton>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2 ml-auto">
              {speakSlot}
              {onContinue && (
                <TactileButton
                  variant="primary"
                  size="md"
                  disabled={continueDisabled}
                  onClick={onContinue}
                >
                  {continueLabel}
                </TactileButton>
              )}
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
