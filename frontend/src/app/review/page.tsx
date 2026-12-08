"use client";

import { useEffect, useState } from "react";
import { Volume2 } from "lucide-react";
import { api } from "@/lib/api";
import { type Grade, previewRatings, Rating, submitReviewToDb } from "@/lib/fsrs";
import { SrsCardRecord } from "@/types/dojo";

const RATING_LABELS: Record<number, { label: string; cls: string }> = {
  [Rating.Again]: { label: "Again", cls: "bg-rose-700 hover:bg-rose-600" },
  [Rating.Hard]: { label: "Hard", cls: "bg-amber-700 hover:bg-amber-600" },
  [Rating.Good]: { label: "Good", cls: "bg-emerald-700 hover:bg-emerald-600" },
  [Rating.Easy]: { label: "Easy", cls: "bg-sky-700 hover:bg-sky-600" },
};

export default function ReviewPage() {
  const [due, setDue] = useState<SrsCardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [revealed, setRevealed] = useState(false);
  const [previews, setPreviews] = useState<Array<{ grade: number; dueText: string }>>([]);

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
    previewRatings(current).then(setPreviews).catch(() => setPreviews([]));
  }, [current, revealed]);

  const handleRate = async (grade: Grade) => {
    if (!current) return;
    await submitReviewToDb(current, grade);
    setRevealed(false);
    setPreviews([]);
    await refreshDue();
  };

  if (loading) {
    return <main className="mx-auto max-w-xl p-6 text-sm text-zinc-400">Loading due cards...</main>;
  }

  if (!current) {
    return (
      <main className="mx-auto max-w-xl p-6 text-center text-zinc-300 space-y-2">
        <h1 className="text-xl font-semibold">All caught up</h1>
        <p className="text-sm text-zinc-400">
          Click any Japanese word during Shadowing or Roleplay to mine it into your SQLite FSRS-7 queue.
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl p-6 space-y-6">
      <div className="flex justify-between text-xs text-zinc-400">
        <span>FSRS-7 Speaking Review (SQLite Synced)</span>
        <span>{due.length} due</span>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 space-y-4">
        <div className="text-xs uppercase text-amber-400">Say aloud before flipping</div>
        <div className="text-2xl font-bold">{current.target_word}</div>
        <p className="text-sm text-zinc-400">{current.sentence_en}</p>

        {!revealed ? (
          <button
            onClick={() => setRevealed(true)}
            className="w-full rounded-lg bg-zinc-800 py-3 text-sm font-medium hover:bg-zinc-700"
          >
            Show Answer & Pitch
          </button>
        ) : (
          <div className="space-y-4 border-t border-zinc-800 pt-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-lg text-emerald-300">{current.sentence_ja}</div>
                <div className="text-xs text-zinc-400 mt-1">
                  Reading: {current.reading_hira || "—"} · Pitch type: {current.pitch_pattern ?? "—"}
                </div>
              </div>
              {current.audio_base64 && (
                <button
                  onClick={() =>
                    new Audio(`data:audio/wav;base64,${current.audio_base64}`).play()
                  }
                  className="shrink-0 rounded-full bg-zinc-800 p-2.5 hover:bg-zinc-700"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2">
              {previews.map(({ grade, dueText }) => {
                const meta = RATING_LABELS[grade];
                if (!meta) return null;
                return (
                  <button
                    key={grade}
                    onClick={() => handleRate(grade as Grade)}
                    className={`rounded-lg py-2 text-xs font-medium text-white ${meta.cls}`}
                  >
                    <div>{meta.label}</div>
                    <div className="opacity-75">{dueText}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
