"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Volume2 } from "lucide-react";
import { TactileButton, type TactileVariant } from "@/components/TactileButton";
import { api } from "@/lib/api";
import { type Grade, previewRatings, Rating, submitReviewToDb } from "@/lib/fsrs";
import { SrsCardRecord } from "@/types/dojo";

const RATING_LABELS: Record<
  number,
  { label: string; variant: TactileVariant; dir: -1 | 1 }
> = {
  [Rating.Again]: { label: "Again", variant: "vermilion", dir: -1 },
  [Rating.Hard]: { label: "Hard", variant: "secondary", dir: 1 },
  [Rating.Good]: { label: "Good", variant: "primary", dir: 1 },
  [Rating.Easy]: { label: "Easy", variant: "secondary", dir: 1 },
};

export default function ReviewPage() {
  const [due, setDue] = useState<SrsCardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [revealed, setRevealed] = useState(false);
  const [exitDir, setExitDir] = useState<-1 | 1>(1);
  const [previews, setPreviews] = useState<
    Array<{ grade: number; dueText: string }>
  >([]);

  const refreshDue = async () => {
    setLoading(true);
    try {
      setDue(await api.listSrsCards(true));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshDue();
  }, []);

  const current = due[0];

  useEffect(() => {
    if (!current || !revealed) return;
    previewRatings(current)
      .then(setPreviews)
      .catch(() => setPreviews([]));
  }, [current, revealed]);

  const handleRate = async (grade: Grade) => {
    if (!current) return;
    const meta = RATING_LABELS[grade];
    setExitDir(meta?.dir ?? 1);
    await submitReviewToDb(current, grade);
    setRevealed(false);
    setPreviews([]);
    await refreshDue();
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-xl px-4 py-10 text-sm text-[#6A706C]">
        Loading due cards...
      </main>
    );
  }

  if (!current) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12 text-center space-y-3">
        <div className="rounded-3xl border border-[#E6DFD3] bg-white p-8 space-y-2">
          <h1 className="font-jp text-xl font-bold text-[#1E2421]">
            All caught up
          </h1>
          <p className="text-sm text-[#6A706C]">
            Tap any Japanese word during Shadowing or Roleplay to mine it into
            your SQLite FSRS-7 deck.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-8 space-y-5">
      <div className="flex items-center justify-between text-xs font-medium text-[#6A706C]">
        <span>FSRS-7 Speaking Review</span>
        <span className="rounded-full border border-[#E6DFD3] bg-white px-2.5 py-0.5 text-[#1E2421] tabular-nums">
          {due.length} due
        </span>
      </div>

      <AnimatePresence mode="wait" custom={exitDir}>
        <motion.div
          key={current.id}
          custom={exitDir}
          initial={{ opacity: 0, x: 32, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: exitDir * 220, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 320, damping: 26 }}
          whileHover={!revealed ? { y: -2 } : undefined}
          className="[perspective:1100px]"
        >
          <motion.div
            animate={{ rotateY: revealed ? 180 : 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            style={{ transformStyle: "preserve-3d" }}
            className="relative min-h-[300px] w-full"
          >
            {/* Front Face */}
            <div
              style={{ backfaceVisibility: "hidden" }}
              className="absolute inset-0 flex flex-col justify-between rounded-3xl border border-[#E6DFD3] bg-white p-7"
            >
              <div className="text-xs font-semibold text-[#C9543F]">
                Say aloud before flipping
              </div>

              <div className="space-y-2 text-center py-4">
                <div className="font-jp text-3xl font-bold text-[#1E2421]">
                  {current.target_word}
                </div>
                {current.meaning_en && (
                  <p className="text-sm font-medium text-[#3E7B5A]">
                    {current.meaning_en}
                  </p>
                )}
                <p className="text-sm text-[#6A706C]">{current.sentence_en}</p>
              </div>

              <TactileButton
                variant="primary"
                size="lg"
                className="w-full"
                onClick={() => {
                  setRevealed(true);
                  if (current.audio_base64) {
                    new Audio(`data:audio/wav;base64,${current.audio_base64}`)
                      .play()
                      .catch(() => {});
                  }
                }}
              >
                Show Answer & Pitch
              </TactileButton>
            </div>

            {/* Back Face */}
            <div
              style={{
                backfaceVisibility: "hidden",
                transform: "rotateY(180deg)",
              }}
              className="absolute inset-0 flex flex-col justify-between rounded-3xl border border-[#E6DFD3] bg-white p-7"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="font-jp text-xl font-bold text-[#1E2421]">
                    {current.sentence_ja}
                  </div>
                  <div className="text-xs text-[#6A706C]">
                    Reading: {current.reading_hira || "—"} · Pitch type:{" "}
                    {current.pitch_pattern ?? "—"}
                  </div>
                  <p className="text-sm text-[#6A706C] pt-1">
                    {current.sentence_en}
                  </p>
                </div>

                {current.audio_base64 && (
                  <TactileButton
                    variant="secondary"
                    size="sm"
                    aria-label="Play audio"
                    onClick={() =>
                      new Audio(`data:audio/wav;base64,${current.audio_base64}`)
                        .play()
                        .catch(() => {})
                    }
                  >
                    <Volume2 className="h-4 w-4 text-[#3E7B5A]" />
                  </TactileButton>
                )}
              </div>

              <div className="grid grid-cols-4 gap-2 pt-4">
                {previews.map(({ grade, dueText }) => {
                  const meta = RATING_LABELS[grade];
                  if (!meta) return null;
                  return (
                    <TactileButton
                      key={grade}
                      variant={meta.variant}
                      size="sm"
                      onClick={() => handleRate(grade as Grade)}
                      className="flex-col py-2 h-auto"
                    >
                      <span>{meta.label}</span>
                      <span className="text-[10px] opacity-80 font-normal">
                        {dueText}
                      </span>
                    </TactileButton>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    </main>
  );
}
