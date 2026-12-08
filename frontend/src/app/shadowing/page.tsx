"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Play, Repeat } from "lucide-react";
import { PitchContour, RubyTranscript } from "@/components/RubyTranscript";
import { api } from "@/lib/api";
import { mineCardToDb } from "@/lib/fsrs";
import { JapaneseToken, ScenarioRecord, ShadowingResponse } from "@/types/dojo";

function ShadowingContent() {
  const params = useSearchParams();
  const initialId = params.get("scenario") ?? "s0_mora_pitch";

  const [scenarios, setScenarios] = useState<ScenarioRecord[]>([]);
  const [selectedId, setSelectedId] = useState(initialId);
  const [speed, setSpeed] = useState(0.85);
  const [showFurigana, setShowFurigana] = useState(true);
  const [loop, setLoop] = useState(false);
  const [active, setActive] = useState<(ShadowingResponse & { en: string; focus: string }) | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    api.listScenarios().then(setScenarios).catch(() => {});
  }, []);

  const scenario = scenarios.find((s) => s.id === selectedId) ?? scenarios[0];

  const playLine = async (ja: string, en: string, focus: string) => {
    if (!scenario) return;
    setLoading(true);
    try {
      const data = await api.synthesizeShadowing(
        ja,
        scenario.voicevox_speaker_id,
        speed
      );
      setActive({ ...data, en, focus });
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(`data:audio/wav;base64,${data.audio_base64}`);
      audio.loop = loop;
      audioRef.current = audio;
      await audio.play();
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Synthesis failed");
    } finally {
      setLoading(false);
    }
  };

  const handleMineToken = async (tok: JapaneseToken) => {
    if (!active) return;
    await mineCardToDb({
      targetWord: tok.lemma,
      readingHira: tok.reading_hira,
      pitchPattern: tok.accent_type,
      sentenceJa: active.text_ja,
      sentenceEn: active.en,
    });
    setToast(`Mined "${tok.lemma}" to SQLite FSRS deck`);
    setTimeout(() => setToast(null), 2200);
  };

  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold">Shadowing Drills</h1>
          {scenarios.length > 0 && (
            <select
              value={scenario?.id ?? ""}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setActive(null);
              }}
              className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200"
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  Stage {s.stage} ({s.jlpt_level}) — {s.title}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[0.8, 1.0, 1.15].map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`rounded px-2.5 py-1 border ${
                speed === s
                  ? "border-emerald-500 bg-emerald-950 text-emerald-200"
                  : "border-zinc-700"
              }`}
            >
              {s}x
            </button>
          ))}
          <button
            onClick={() => setLoop((v) => !v)}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 border ${
              loop ? "border-amber-500 text-amber-300" : "border-zinc-700"
            }`}
          >
            <Repeat className="w-3.5 h-3.5" /> Loop
          </button>
          <button
            onClick={() => setShowFurigana((v) => !v)}
            className="rounded border border-zinc-700 px-2.5 py-1"
          >
            Furigana: {showFurigana ? "ON" : "OFF"}
          </button>
        </div>
      </header>

      {toast && (
        <div className="rounded bg-emerald-900/60 border border-emerald-700 px-3 py-2 text-xs text-emerald-200">
          {toast}
        </div>
      )}

      <div className="space-y-3">
        {scenario?.spec.shadowing_seed_lines.map((line, i) => (
          <button
            key={i}
            disabled={loading}
            onClick={() => playLine(line.ja, line.en, line.focus)}
            className="w-full text-left flex items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4 hover:border-emerald-600 transition-colors"
          >
            <div>
              <div className="text-base text-zinc-100">{line.ja}</div>
              <div className="text-xs text-zinc-400 mt-1">{line.en}</div>
              <div className="text-[11px] text-amber-300/80 mt-1">Focus: {line.focus}</div>
            </div>
            <Play className="w-5 h-5 text-emerald-400 shrink-0" />
          </button>
        ))}
      </div>

      {active && (
        <section className="rounded-xl border border-emerald-800/60 bg-zinc-900/90 p-5 space-y-3">
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-emerald-400">
            <span>Active Shadowing Breakdown (Click any word to mine)</span>
            {active.cached && <span className="text-zinc-500">cached</span>}
          </div>
          <RubyTranscript
            tokens={active.tokens}
            showFurigana={showFurigana}
            onTokenClick={handleMineToken}
          />
          <p className="text-sm text-zinc-400">{active.en}</p>
          <p className="text-xs text-amber-300">{active.focus}</p>
          <PitchContour phrases={active.accent_phrases} />
        </section>
      )}
    </main>
  );
}

export default function ShadowingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-zinc-400">Loading shadowing...</div>}>
      <ShadowingContent />
    </Suspense>
  );
}
