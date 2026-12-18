"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Play, Repeat } from "lucide-react";
import { PitchContour, RubyTranscript } from "@/components/RubyTranscript";
import { api } from "@/lib/api";
import { mineCardToDb } from "@/lib/fsrs";
import {
  JapaneseToken,
  ScenarioRecord,
  ScriptMode,
  ShadowingResponse,
} from "@/types/dojo";

const SCRIPT_MODES: { id: ScriptMode; label: string }[] = [
  { id: "romaji_kana", label: "Romaji" },
  { id: "kana_furigana", label: "Furigana" },
  { id: "native", label: "Native" },
];

function ShadowingContent() {
  const params = useSearchParams();
  const initialId = params.get("scenario") ?? "s0_mora_pitch";

  const [scenarios, setScenarios] = useState<ScenarioRecord[]>([]);
  const [selectedId, setSelectedId] = useState(initialId);
  const [speed, setSpeed] = useState(0.85);
  const [scriptMode, setScriptMode] = useState<ScriptMode>("kana_furigana");
  const [loop, setLoop] = useState(false);
  const [active, setActive] = useState<
    (ShadowingResponse & { en: string; focus: string }) | null
  >(null);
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
      meaningEn: tok.meaning_en ?? "",
      sentenceJa: active.text_ja,
      sentenceEn: active.en,
    });
    setToast(`Mined "${tok.lemma}" to SQLite FSRS deck`);
    setTimeout(() => setToast(null), 2200);
  };

  return (
    <main className="mx-auto max-w-2xl px-4 py-6 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DFD3] pb-4">
        <div className="space-y-1.5">
          <h1 className="font-jp text-xl font-bold text-[#1E2421]">
            Shadowing Drills
          </h1>
          {scenarios.length > 0 && (
            <select
              aria-label="Select shadowing scenario"
              value={scenario?.id ?? ""}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setActive(null);
              }}
              className="rounded-xl border border-[#E6DFD3] bg-white px-3 py-1.5 text-xs text-[#1E2421]"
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
          <div className="inline-flex rounded-xl border border-[#E6DFD3] bg-white p-0.5">
            {[0.8, 1.0, 1.15].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  speed === s
                    ? "bg-[#3E7B5A] text-white"
                    : "text-[#6A706C] hover:text-[#1E2421]"
                }`}
              >
                {s}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setLoop((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 border font-medium transition-colors ${
              loop
                ? "border-[#C9543F] bg-[#FBECE9] text-[#9E3E2D]"
                : "border-[#E6DFD3] bg-white text-[#6A706C] hover:text-[#1E2421]"
            }`}
          >
            <Repeat className="w-3.5 h-3.5" /> Loop
          </button>

          <div className="inline-flex rounded-xl border border-[#E6DFD3] bg-white p-0.5">
            {SCRIPT_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setScriptMode(m.id)}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  scriptMode === m.id
                    ? "bg-[#EAF2ED] text-[#2C5A41]"
                    : "text-[#6A706C] hover:text-[#1E2421]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {toast && (
        <div className="rounded-2xl border border-[#3E7B5A]/30 bg-[#EAF2ED] px-3.5 py-2 text-xs text-[#2C5A41]">
          {toast}
        </div>
      )}

      <div className="space-y-3">
        {scenario?.spec.shadowing_seed_lines.map((line, i) => (
          <button
            key={i}
            type="button"
            disabled={loading}
            onClick={() => playLine(line.ja, line.en, line.focus)}
            className="w-full text-left flex items-center justify-between gap-4 rounded-3xl border border-[#E6DFD3] border-b-[3px] bg-white p-5 hover:border-[#3E7B5A] active:border-b-[1px] transition-colors"
          >
            <div>
              <div className="font-jp text-base font-semibold text-[#1E2421]">
                {line.ja}
              </div>
              <div className="text-xs text-[#6A706C] mt-1">{line.en}</div>
              <div className="text-[11px] text-[#3E7B5A] mt-1">
                Focus: {line.focus}
              </div>
            </div>
            <Play className="w-5 h-5 text-[#3E7B5A] shrink-0" />
          </button>
        ))}
      </div>

      {active && (
        <section className="rounded-3xl border border-[#3E7B5A]/35 bg-white p-6 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-[#3E7B5A]">
            <span>Active Breakdown (Tap any word to peek or mine)</span>
            {active.cached && (
              <span className="text-[#6A706C] font-normal">cached</span>
            )}
          </div>
          <RubyTranscript
            tokens={active.tokens}
            scriptMode={scriptMode}
            onTokenClick={handleMineToken}
          />
          <p className="text-sm text-[#1E2421]">{active.en}</p>
          <p className="text-xs text-[#6A706C]">{active.focus}</p>
          <PitchContour phrases={active.accent_phrases} />
        </section>
      )}
    </main>
  );
}

export default function ShadowingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-[#6A706C]">Loading shadowing...</div>}>
      <ShadowingContent />
    </Suspense>
  );
}
