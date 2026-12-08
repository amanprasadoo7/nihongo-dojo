"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BookmarkPlus, CheckCircle2, Circle, Volume2 } from "lucide-react";
import { AudioRecorder } from "@/components/AudioRecorder";
import { LLM_PROVIDER_EVENT, LlmProviderSwitch } from "@/components/LlmProviderSwitch";
import { PitchContour, RubyTranscript } from "@/components/RubyTranscript";
import { api, WS_URL } from "@/lib/api";
import { mineCardToDb } from "@/lib/fsrs";
import {
  JapaneseToken,
  LlmProviderStatus,
  OpeningTurn,
  ScenarioRecord,
  TurnResult,
} from "@/types/dojo";

function playBase64Wav(b64: string) {
  if (!b64) return;
  const audio = new Audio(`data:audio/wav;base64,${b64}`);
  audio.play().catch(() => {});
}

function RoleplayContent() {
  const params = useSearchParams();
  const scenarioId = params.get("scenario") ?? "s1_standup_basic";

  const [scenario, setScenario] = useState<ScenarioRecord | null>(null);
  const [opening, setOpening] = useState<OpeningTurn | null>(null);
  const [turns, setTurns] = useState<TurnResult[]>([]);
  const [completedObjectives, setCompletedObjectives] = useState<string[]>([]);
  const [gateBanner, setGateBanner] = useState<string | null>(null);
  const [status, setStatus] = useState<"connecting" | "ready" | "thinking">("connecting");
  const [showFurigana, setShowFurigana] = useState(true);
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

        const ws = new WebSocket(`${WS_URL}/ws/roleplay/${session.id}`);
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
                  : `Session finished (score ${Math.round((turn.score ?? 0) * 100)}%). Replay to clear the gate with ≤2 errors.`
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
  }, [scenarioId]);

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
      sentenceJa,
      sentenceEn,
      audioPath,
    });
    setToast(`Mined "${tok.lemma}" to SQLite FSRS deck`);
    setTimeout(() => setToast(null), 2000);
  };

  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
        <div>
          <h1 className="text-xl font-semibold">
            {scenario ? `${scenario.title} (${scenario.jlpt_level})` : "Loading scenario..."}
          </h1>
          <p className="text-xs text-zinc-400">
            {scenario?.spec.ai_persona.role} · Click any word to mine to FSRS · Status: {status}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <LlmProviderSwitch initialStatus={llmStatus} onChanged={setLlmStatus} />
          <button
            onClick={() => setShowFurigana((v) => !v)}
            className="rounded border border-zinc-700 px-3 py-1.5 hover:bg-zinc-800"
          >
            Furigana: {showFurigana ? "ON" : "OFF"}
          </button>
          <button
            onClick={() => setShowEnglish((v) => !v)}
            className="rounded border border-zinc-700 px-3 py-1.5 hover:bg-zinc-800"
          >
            English: {showEnglish ? "ON" : "OFF"}
          </button>
        </div>
      </header>

      {llmStatus && !llmStatus.configured && (
        <div className="rounded-lg border border-amber-700/70 bg-amber-950/50 p-3 text-xs text-amber-200">
          <strong>{llmStatus.provider.toUpperCase()} API key missing:</strong> Set{" "}
          <code>
            {llmStatus.provider === "groq" ? "GROQ_API_KEY" : "GEMINI_API_KEY"}
          </code>{" "}
          in <code>.env</code> (and restart the backend) or switch to the other provider.
        </div>
      )}

      {scenario && (
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">
            Session Objectives
          </div>
          <ul className="space-y-1.5 text-xs">
            {scenario.spec.user_objectives.map((obj, idx) => {
              const done = completedObjectives.includes(obj);
              return (
                <li key={idx} className="flex items-center gap-2">
                  {done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-zinc-600 shrink-0" />
                  )}
                  <span className={done ? "line-through text-zinc-400" : "text-zinc-200"}>
                    {obj}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {gateBanner && (
        <div className="rounded-lg border border-emerald-700 bg-emerald-950/60 p-3 text-sm text-emerald-200">
          {gateBanner}
        </div>
      )}

      {toast && (
        <div className="rounded bg-zinc-800 border border-zinc-700 px-3 py-2 text-xs text-amber-200">
          {toast}
        </div>
      )}

      <section className="space-y-6 pb-20">
        {opening && (
          <div className="mr-auto max-w-[85%] rounded-xl bg-zinc-900 p-4 border border-zinc-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider text-emerald-400">
                {scenario?.spec.ai_persona.role ?? "AI Partner"}
              </span>
              <button
                onClick={() => playBase64Wav(opening.ai.audio_base64)}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white"
              >
                <Volume2 className="w-4 h-4" /> Replay
              </button>
            </div>
            <RubyTranscript
              tokens={opening.ai.tokens}
              showFurigana={showFurigana}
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
            {showEnglish && <p className="text-sm text-zinc-400">{opening.ai.text_en}</p>}
            <PitchContour phrases={opening.ai.accent_phrases} />
          </div>
        )}

        {turns.map((turn, idx) => (
          <div key={idx} className="space-y-3">
            <div className="ml-auto max-w-[85%] rounded-xl bg-zinc-800/80 p-4 border border-zinc-700 space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-zinc-400">You</div>
              <RubyTranscript tokens={turn.user.tokens} showFurigana={showFurigana} />

              {turn.user.corrections.length > 0 && (
                <div className="mt-2 space-y-1.5 border-t border-zinc-700 pt-2 text-xs">
                  {turn.user.corrections.map((c, cIdx) => (
                    <div
                      key={cIdx}
                      className="rounded bg-rose-950/50 border border-rose-800/60 p-2"
                    >
                      <span className="font-semibold text-rose-300">[{c.category}] </span>
                      <span className="line-through text-zinc-400">{c.original_segment}</span>
                      <span className="mx-1.5 text-emerald-300">→ {c.corrected_segment}</span>
                      <p className="text-zinc-300 mt-0.5">{c.explanation_en}</p>
                    </div>
                  ))}
                </div>
              )}

              {turn.user.natural_alternative_ja && (
                <div className="flex items-center justify-between gap-2 rounded bg-amber-950/40 border border-amber-800/50 p-2 text-xs">
                  <span>
                    <strong className="text-amber-300">More natural:</strong>{" "}
                    {turn.user.natural_alternative_ja}
                  </span>
                  <button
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
                    className="shrink-0 inline-flex items-center gap-1 rounded bg-amber-600/30 px-2 py-1 hover:bg-amber-600/50"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" /> Mine
                  </button>
                </div>
              )}
            </div>

            <div className="mr-auto max-w-[85%] rounded-xl bg-zinc-900 p-4 border border-zinc-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-emerald-400">
                  {scenario?.spec.ai_persona.role ?? "AI Partner"}
                </span>
                <button
                  onClick={() => playBase64Wav(turn.ai.audio_base64)}
                  className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white"
                >
                  <Volume2 className="w-4 h-4" /> Replay
                </button>
              </div>
              <RubyTranscript
                tokens={turn.ai.tokens}
                showFurigana={showFurigana}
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
              {showEnglish && <p className="text-sm text-zinc-400">{turn.ai.text_en}</p>}
              <PitchContour phrases={turn.ai.accent_phrases} />
            </div>
          </div>
        ))}
      </section>

      <footer className="fixed bottom-6 left-0 right-0 flex justify-center pointer-events-none">
        <div className="pointer-events-auto">
          <AudioRecorder disabled={status !== "ready"} onAudioReady={handleAudioReady} />
        </div>
      </footer>
    </main>
  );
}

export default function RoleplayPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-zinc-400">Starting roleplay...</div>}>
      <RoleplayContent />
    </Suspense>
  );
}
