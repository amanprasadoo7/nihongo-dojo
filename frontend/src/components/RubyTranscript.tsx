"use client";

import { AccentPhrase, JapaneseToken } from "@/types/dojo";

interface RubyTranscriptProps {
  tokens: JapaneseToken[];
  showFurigana: boolean;
  onTokenClick?: (token: JapaneseToken) => void;
}

export function RubyTranscript({
  tokens,
  showFurigana,
  onTokenClick,
}: RubyTranscriptProps) {
  return (
    <span className="leading-loose text-lg tracking-wide">
      {tokens.map((tok, idx) => {
        const clickable = Boolean(onTokenClick && tok.pos !== "補助記号");
        return (
          <button
            key={`${tok.surface}-${idx}`}
            type="button"
            disabled={!clickable}
            onClick={() => clickable && onTokenClick?.(tok)}
            title={
              clickable
                ? `Click to mine "${tok.lemma}" (pitch: ${tok.accent_type ?? "n/a"})`
                : undefined
            }
            className={
              clickable
                ? "inline-block rounded px-0.5 hover:bg-amber-500/20 transition-colors cursor-pointer"
                : "inline-block"
            }
          >
            {tok.needs_furigana && showFurigana ? (
              <ruby>
                {tok.surface}
                <rt className="text-[0.62rem] text-zinc-400 select-none">
                  {tok.reading_hira}
                </rt>
              </ruby>
            ) : (
              tok.surface
            )}
          </button>
        );
      })}
    </span>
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
                    ? "border-t-2 border-emerald-400 text-emerald-200"
                    : "border-b-2 border-zinc-600 text-zinc-400",
                  isDrop ? "border-r-2 border-r-rose-400 pr-1" : "",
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
