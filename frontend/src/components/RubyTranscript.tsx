"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookmarkPlus, Volume2, X } from "lucide-react";
import { api } from "@/lib/api";
import { AccentPhrase, JapaneseToken, ScriptMode } from "@/types/dojo";

interface RubyTranscriptProps {
  tokens: JapaneseToken[];
  showFurigana?: boolean;
  scriptMode?: ScriptMode;
  onTokenClick?: (token: JapaneseToken) => void;
}

export function RubyTranscript({
  tokens,
  showFurigana = true,
  scriptMode,
  onTokenClick,
}: RubyTranscriptProps) {
  const effectiveMode: ScriptMode =
    scriptMode ?? (showFurigana ? "kana_furigana" : "native");

  const [peekIndex, setPeekIndex] = useState<number | null>(null);
  const [playingSlow, setPlayingSlow] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPeekIndex(null);
  }, [tokens]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setPeekIndex(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const peekToken = peekIndex !== null ? tokens[peekIndex] : null;

  const handleSlowPlay = async (tok: JapaneseToken) => {
    setPlayingSlow(true);
    try {
      const res = await api.synthesizeShadowing(tok.surface, 13, 0.8);
      const audio = new Audio(`data:audio/wav;base64,${res.audio_base64}`);
      audio.onended = () => setPlayingSlow(false);
      audio.onerror = () => setPlayingSlow(false);
      await audio.play();
    } catch {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(tok.surface);
        utter.lang = "ja-JP";
        utter.rate = 0.8;
        utter.onend = () => setPlayingSlow(false);
        window.speechSynthesis.speak(utter);
      } else {
        setPlayingSlow(false);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <AnimatePresence mode="wait">
        <motion.div
          key={effectiveMode}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          className="font-jp leading-[2.35] text-xl tracking-wide text-[#1E2421]"
        >
          {tokens.map((tok, idx) => {
            const isPunct = tok.pos === "補助記号";
            const isSelected = peekIndex === idx;

            const rubyText =
              effectiveMode === "romaji_kana"
                ? tok.romaji || tok.reading_hira
                : effectiveMode === "kana_furigana" && tok.needs_furigana
                  ? tok.reading_hira
                  : null;

            return (
              <button
                key={`${tok.surface}-${idx}`}
                type="button"
                disabled={isPunct}
                onClick={() => {
                  if (isPunct) return;
                  setPeekIndex((cur) => (cur === idx ? null : idx));
                }}
                className={[
                  "inline-block rounded-lg px-0.5 transition-colors",
                  isPunct
                    ? "cursor-default"
                    : isSelected
                      ? "bg-[#EAF2ED] text-[#2C5A41] ring-1 ring-[#3E7B5A]/40 cursor-pointer"
                      : "hover:bg-[#F3EDE3] cursor-pointer",
                ].join(" ")}
              >
                {rubyText ? (
                  <ruby>
                    {tok.surface}
                    <rt
                      className={`select-none font-sans font-medium ${
                        effectiveMode === "romaji_kana"
                          ? "text-[0.65rem] text-[#3E7B5A]"
                          : "text-[0.62rem] text-[#6A706C]"
                      }`}
                    >
                      {rubyText}
                    </rt>
                  </ruby>
                ) : (
                  tok.surface
                )}
              </button>
            );
          })}
        </motion.div>
      </AnimatePresence>

      {/* Floating Word Peek Pill */}
      <AnimatePresence>
        {peekToken && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 4 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            style={{ transformOrigin: "top left" }}
            className="mt-2 inline-flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#E6DFD3] bg-[#FAF7F2] px-3.5 py-2 text-xs shadow-md"
          >
            <div>
              <span className="font-jp text-sm font-bold text-[#1E2421]">
                {peekToken.surface}
              </span>
              {peekToken.reading_hira && (
                <span className="ml-1.5 text-[#6A706C]">
                  {peekToken.reading_hira}
                </span>
              )}
              {peekToken.romaji && (
                <span className="ml-1.5 font-medium text-[#3E7B5A]">
                  ({peekToken.romaji})
                </span>
              )}
              <div className="text-[11px] text-[#6A706C] mt-0.5">
                {peekToken.meaning_en
                  ? peekToken.meaning_en
                  : `${peekToken.lemma} · ${peekToken.pos || "word"}`}
              </div>
            </div>

            <div className="flex items-center gap-1.5 ml-auto">
              <button
                type="button"
                disabled={playingSlow}
                onClick={() => handleSlowPlay(peekToken)}
                className="inline-flex items-center gap-1 rounded-xl border border-[#E6DFD3] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1E2421] hover:bg-[#F3EDE3] disabled:opacity-50"
              >
                <Volume2 className="h-3 w-3 text-[#3E7B5A]" />
                0.8x
              </button>

              {onTokenClick && (
                <button
                  type="button"
                  onClick={() => {
                    onTokenClick(peekToken);
                    setPeekIndex(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#3E7B5A] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#356B4E]"
                >
                  <BookmarkPlus className="h-3 w-3" />
                  Mine
                </button>
              )}

              <button
                type="button"
                aria-label="Close word peek"
                onClick={() => setPeekIndex(null)}
                className="rounded-lg p-1 text-[#6A706C] hover:text-[#1E2421]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function getMoraHeight(index1Based: number, accent: number): boolean {
  if (accent === 0) return index1Based > 1;
  if (accent === 1) return index1Based === 1;
  return index1Based >= 2 && index1Based <= accent;
}

export function PitchContour({ phrases }: { phrases: AccentPhrase[] }) {
  if (!phrases.length) return null;

  return (
    <div className="flex flex-wrap gap-x-3 gap-y-2 pt-2 text-xs font-mono">
      {phrases.map((phrase, pIdx) => (
        <div key={pIdx} className="inline-flex items-end">
          {phrase.moras.map((mora, mIdx) => {
            const pos = mIdx + 1;
            const isHigh = getMoraHeight(pos, phrase.accent);
            const isDrop = phrase.accent > 0 && pos === phrase.accent;

            return (
              <span
                key={mIdx}
                className={[
                  "px-0.5 py-0.5 transition-colors",
                  isHigh
                    ? "border-t-2 border-[#3E7B5A] text-[#1E2421] font-semibold"
                    : "border-b-2 border-[#E6DFD3] text-[#6A706C]",
                  isDrop ? "border-r-2 border-r-[#C9543F] pr-1" : "",
                ].join(" ")}
              >
                {mora.text}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
