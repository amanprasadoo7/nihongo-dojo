"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { BookmarkPlus, CheckCircle2, Circle, Sparkles, Volume2 } from "lucide-react";
import { AudioRecorder } from "@/components/AudioRecorder";
import { LLM_PROVIDER_EVENT, LlmProviderSwitch } from "@/components/LlmProviderSwitch";
import { PitchContour, RubyTranscript } from "@/components/RubyTranscript";
import { api, WS_URL } from "@/lib/api";
import { mineCardToDb } from "@/lib/fsrs";
import {
  HintChip,
  JapaneseToken,
  LlmProviderStatus,
  OpeningTurn,
  ScenarioRecord,
  ScriptMode,
  TurnResult,
} from "@/types/dojo";

function playBase64Wav(b64: string) {
  if (!b64) return;
  const audio = new Audio(`data:audio/wav;base64,${b64}`);
  audio.play().catch(() => {});
}

const SCRIPT_MODES: { id: ScriptMode; label: string }[] = [
  { id: "romaji_kana", label: "Romaji" },
  { id: "kana_furigana", label: "Furigana" },
  { id: "native", label: "Native" },
];

function RoleplayContent() {
  const params = useSearchParams();
  const scenarioId = params.get("scenario") ?? "s1_standup_basic";
  const guidedParam = params.get("guided") === "1";
  const unitParam = params.get("unit");

  const [scenario, setScenario] = useState<ScenarioRecord | null>(null);
  const [opening, setOpening] = useState<OpeningTurn | null>(null);
  const [turns, setTurns] = useState<TurnResult[]>([]);
  const [completedObjectives, setCompletedObjectives] = useState<string[]>([]);
  const [gateBanner, setGateBanner] = useState<string | null>(null);
  const [status, setStatus] = useState<"connecting" | "ready" | "thinking">("connecting");
  const [scriptMode, setScriptMode] = useState<ScriptMode>("kana_furigana");
  const [showEnglish, setShowEnglish] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [llmStatus, setLlmStatus] = useState<LlmProviderStatus | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    api.getLlmProvider().then(setLlmStatus).catch(() => {});
    const onProviderChange = (event: Event) => {
      const custom = event as CustomEvent<LlmProviderStatus>;
      if (custom.detail) setLlmStatus(custom.detail);
    };
    window.addEventListener(LLM_PROVIDER_EVENT, onProviderChange);
    return () => window.removeEventListener(LLM_PROVIDER_EVENT, onProviderChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setTurns([]);
    setOpening(null);
    setCompletedObjectives([]);
    setGateBanner(null);
    setStatus("connecting");

    (async () => {
      try {
        const { session, scenario: sc } = await api.createSession(scenarioId, 0.92);
        if (cancelled) return;
        setScenario(sc);

        const qs = new URLSearchParams();
        if (guidedParam) qs.set("guided_mode", "true");
        if (unitParam) qs.set("unit_id", unitParam);
        const query = qs.toString() ? `?${qs.toString()}` : "";

        const ws = new WebSocket(`${WS_URL}/ws/roleplay/${session.id}${query}`);
        wsRef.current = ws;

        ws.onopen = () => setStatus("ready");
        ws.onclose = () => setStatus("connecting");
        ws.onmessage = (event) => {
          const data = JSON.parse(event.data);
          if (data.type === "opening_turn") {
            setOpening(data as OpeningTurn);
            playBase64Wav(data.ai.audio_base64);
          } else if (data.type === "turn_result") {
            const turn = data as TurnResult;
            setStatus("ready");
            setTurns((prev) => [...prev, turn]);
            setCompletedObjectives(turn.completed_objectives ?? []);
            playBase64Wav(turn.ai.audio_base64);
            if (turn.session_complete) {
              const unlockMsg = turn.newly_unlocked.length
                ? ` Unlocked: ${turn.newly_unlocked.join(", ")}`
                : "";
              setGateBanner(
                turn.passed_gate
                  ? `Mastery gate passed (score ${Math.round((turn.score ?? 1) * 100)}%)!${unlockMsg}`
                  : `Session finished (score ${Math.round((turn.score ?? 0) * 100)}%). Replay anytime to sharpen accuracy.`
              );
            }
          } else if (data.type === "empty_transcript") {
            setStatus("ready");
            setToast("Didn't catch any speech—try speaking closer to the mic.");
            setTimeout(() => setToast(null), 2500);
          } else if (data.type === "error" || data.type === "warning") {
            setStatus("ready");
            setToast(data.message);
            setTimeout(() => setToast(null), 4000);
          }
        };
      } catch (e) {
        setToast(e instanceof Error ? e.message : "Could not start session");
      }
    })();

    return () => {
      cancelled = true;
      wsRef.current?.close();
    };
  }, [scenarioId, guidedParam, unitParam]);

  const handleAudioReady = (buffer: ArrayBuffer) => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) return;
    setStatus("thinking");
    wsRef.current.send(buffer);
  };

  const handleMineToken = async (
    tok: JapaneseToken,
    sentenceJa: string,
    sentenceEn: string,
    turnId?: number,
    audioPath?: string | null
  ) => {
    await mineCardToDb({
      sourceTurnId: turnId,
      targetWord: tok.lemma,
      readingHira: tok.reading_hira,
      pitchPattern: tok.accent_type,
      meaningEn: tok.meaning_en ?? "",
      sentenceJa,
      sentenceEn,
      audioPath,
    });
    setToast(`Mined "${tok.lemma}" to SQLite FSRS deck`);
    setTimeout(() => setToast(null), 2200);
  };

  const latestHints: HintChip[] =
    turns.length > 0
      ? turns[turns.length - 1].ai.hint_chips ?? []
      : opening?.ai.hint_chips ?? [];

  return (
    <main className="mx-auto max-w-2xl px-4 py-6 space-y-6 pb-28">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DFD3] pb-4">
        <div>
          <h1 className="font-jp text-xl font-bold text-[#1E2421]">
            {scenario ? `${scenario.title} (${scenario.jlpt_level})` : "Loading scenario..."}
          </h1>
          <p className="text-xs text-[#6A706C]">
            {scenario?.spec.ai_persona.role} · Tap any word to peek or mine · Status: {status}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <LlmProviderSwitch initialStatus={llmStatus} onChanged={setLlmStatus} />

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

          <button
            type="button"
            onClick={() => setShowEnglish((v) => !v)}
            className="rounded-xl border border-[#E6DFD3] bg-white px-3 py-1.5 font-medium text-[#1E2421] hover:bg-[#F3EDE3]"
          >
            EN: {showEnglish ? "ON" : "OFF"}
          </button>
        </div>
      </header>

      {llmStatus && !llmStatus.configured && (
        <div className="rounded-2xl border border-[#C9543F]/40 bg-[#FBECE9] p-3.5 text-xs text-[#9E3E2D]">
          <strong>{llmStatus.provider.toUpperCase()} API key missing:</strong> Set{" "}
          <code className="font-mono">
            {llmStatus.provider === "groq" ? "GROQ_API_KEY" : "GEMINI_API_KEY"}
          </code>{" "}
          in <code className="font-mono">.env</code> or switch to the other provider.
        </div>
      )}

      {scenario && (
        <section className="rounded-3xl border border-[#E6DFD3] bg-white p-4 space-y-2">
          <div className="text-xs font-semibold text-[#3E7B5A]">
            Conversation Objectives
          </div>
          <ul className="space-y-1.5 text-xs">
            {scenario.spec.user_objectives.map((obj, idx) => {
              const done = completedObjectives.includes(obj);
              return (
                <li key={idx} className="flex items-center gap-2">
                  {done ? (
                    <CheckCircle2 className="w-4 h-4 text-[#3E7B5A] shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-[#E6DFD3] shrink-0" />
                  )}
                  <span className={done ? "line-through text-[#6A706C]" : "text-[#1E2421]"}>
                    {obj}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {gateBanner && (
        <div className="rounded-2xl border border-[#3E7B5A]/30 bg-[#EAF2ED] p-3.5 text-sm font-medium text-[#2C5A41]">
          {gateBanner}
        </div>
      )}

      {toast && (
        <div
          aria-live="polite"
          className="rounded-2xl border border-[#E6DFD3] bg-white px-3.5 py-2 text-xs text-[#1E2421] shadow-sm"
        >
          {toast}
        </div>
      )}

      <section className="space-y-5">
        {opening && (
          <div className="mr-auto max-w-[88%] rounded-3xl border border-[#E6DFD3] bg-white p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#3E7B5A]">
                {scenario?.spec.ai_persona.role ?? "AI Partner"}
              </span>
              <button
                type="button"
                onClick={() => playBase64Wav(opening.ai.audio_base64)}
                className="inline-flex items-center gap-1 text-xs text-[#6A706C] hover:text-[#1E2421]"
              >
                <Volume2 className="w-4 h-4" /> Replay
              </button>
            </div>
            <RubyTranscript
              tokens={opening.ai.tokens}
              scriptMode={scriptMode}
              onTokenClick={(tok) =>
                handleMineToken(
                  tok,
                  opening.ai.text_ja,
                  opening.ai.text_en,
                  opening.turn_id,
                  opening.ai.audio_path
                )
              }
            />
            {showEnglish && <p className="text-sm text-[#6A706C]">{opening.ai.text_en}</p>}
            <PitchContour phrases={opening.ai.accent_phrases} />
          </div>
        )}

        {turns.map((turn, idx) => (
          <div key={idx} className="space-y-4">
            <div className="ml-auto max-w-[88%] rounded-3xl border border-[#3E7B5A]/30 bg-[#EAF2ED] p-5 space-y-2">
              <div className="text-xs font-semibold text-[#2C5A41]">You</div>
              <RubyTranscript tokens={turn.user.tokens} scriptMode={scriptMode} />

              {turn.user.corrections.length > 0 && (
                <div className="mt-2 space-y-1.5 border-t border-[#3E7B5A]/20 pt-2 text-xs">
                  {turn.user.corrections.map((c, cIdx) => (
                    <div
                      key={cIdx}
                      className="rounded-xl border border-[#C9543F]/25 bg-white p-2.5"
                    >
                      <span className="font-semibold text-[#C9543F]">[{c.category}] </span>
                      <span className="line-through text-[#6A706C]">{c.original_segment}</span>
                      <span className="mx-1.5 font-semibold text-[#3E7B5A]">
                        → {c.corrected_segment}
                      </span>
                      <p className="text-[#6A706C] mt-0.5">{c.explanation_en}</p>
                    </div>
                  ))}
                </div>
              )}

              {turn.user.natural_alternative_ja && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E6DFD3] bg-white p-2.5 text-xs">
                  <span>
                    <strong className="text-[#3E7B5A]">More natural:</strong>{" "}
                    <span className="font-jp">{turn.user.natural_alternative_ja}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      mineCardToDb({
                        sourceTurnId: turn.user_turn_id,
                        targetWord: turn.user.natural_alternative_ja!,
                        readingHira: "",
                        pitchPattern: null,
                        sentenceJa: turn.user.natural_alternative_ja!,
                        sentenceEn: `Natural phrasing for: ${turn.user.text_ja}`,
                      }).then(() => {
                        setToast("Mined natural alternative to SQLite FSRS deck");
                        setTimeout(() => setToast(null), 2000);
                      })
                    }
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#EAF2ED] px-2.5 py-1 font-medium text-[#2C5A41] hover:bg-[#dce9e1]"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" /> Mine
                  </button>
                </div>
              )}
            </div>

            <div className="mr-auto max-w-[88%] rounded-3xl border border-[#E6DFD3] bg-white p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#3E7B5A]">
                  {scenario?.spec.ai_persona.role ?? "AI Partner"}
                </span>
                <button
                  type="button"
                  onClick={() => playBase64Wav(turn.ai.audio_base64)}
                  className="inline-flex items-center gap-1 text-xs text-[#6A706C] hover:text-[#1E2421]"
                >
                  <Volume2 className="w-4 h-4" /> Replay
                </button>
              </div>
              <RubyTranscript
                tokens={turn.ai.tokens}
                scriptMode={scriptMode}
                onTokenClick={(tok) =>
                  handleMineToken(
                    tok,
                    turn.ai.text_ja,
                    turn.ai.text_en,
                    turn.ai_turn_id,
                    turn.ai.audio_path
                  )
                }
              />
              {showEnglish && <p className="text-sm text-[#6A706C]">{turn.ai.text_en}</p>}
              <PitchContour phrases={turn.ai.accent_phrases} />
            </div>
          </div>
        ))}

        {/* Staggered hint chips when present */}
        <AnimatePresence>
          {latestHints.length > 0 && status === "ready" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-3xl border border-[#E6DFD3] bg-white p-4 space-y-2"
            >
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3E7B5A]">
                <Sparkles className="h-3.5 w-3.5" /> Suggested Replies
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {latestHints.map((chip, idx) => (
                  <motion.div
                    key={`${chip.jp}-${idx}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      type: "spring",
                      stiffness: 320,
                      damping: 26,
                      delay: idx * 0.06,
                    }}
                    className="rounded-2xl border border-[#E6DFD3] bg-[#FAF7F2] px-3 py-2 text-xs"
                  >
                    <div className="font-jp font-semibold text-[#1E2421]">
                      {chip.jp}
                    </div>
                    {scriptMode !== "native" && (
                      <div className="text-[#3E7B5A]">{chip.romaji}</div>
                    )}
                    <div className="text-[#6A706C]">{chip.en}</div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <footer className="fixed bottom-6 left-0 right-0 flex justify-center pointer-events-none">
        <div className="pointer-events-auto">
          <AudioRecorder
            disabled={status !== "ready"}
            aiSpeaking={status === "thinking"}
            onAudioReady={handleAudioReady}
          />
        </div>
      </footer>
    </main>
  );
}

export default function RoleplayPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-[#6A706C]">Starting roleplay...</div>}>
      <RoleplayContent />
    </Suspense>
  );
}
