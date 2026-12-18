"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Eye, Sparkles, Volume2 } from "lucide-react";
import { AudioRecorder } from "@/components/AudioRecorder";
import { HankoModal } from "@/components/HankoModal";
import { LessonShell } from "@/components/LessonShell";
import { PitchContour, RubyTranscript } from "@/components/RubyTranscript";
import { SoundIntroLesson } from "@/components/SoundIntroLesson";
import { TactileButton } from "@/components/TactileButton";
import { ROADMAP_UPDATED_EVENT } from "@/components/Navbar";
import { api, WS_URL } from "@/lib/api";
import { type Grade, Rating, submitReviewToDb } from "@/lib/fsrs";
import {
  HintChip,
  OpeningTurn,
  RoadmapNode,
  RoadmapResponse,
  ScriptMode,
  ShadowingResponse,
  SrsCardRecord,
  TurnResult,
} from "@/types/dojo";

function playBase64Wav(b64: string) {
  if (!b64) return;
  new Audio(`data:audio/wav;base64,${b64}`).play().catch(() => {});
}

export default function LessonNodePage() {
  const params = useParams<{ nodeId: string }>();
  const router = useRouter();
  const nodeId = params.nodeId;

  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null);
  const [node, setNode] = useState<RoadmapNode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scriptMode, setScriptMode] = useState<ScriptMode>("romaji_kana");

  const [hankoOpen, setHankoOpen] = useState(false);
  const [completedWords, setCompletedWords] = useState(0);
  const [unlockedTitle, setUnlockedTitle] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getRoadmap()
      .then((rm) => {
        setRoadmap(rm);
        let found: RoadmapNode | null = null;
        for (const u of rm.units) {
          const match = u.nodes.find((n) => n.id === nodeId);
          if (match) {
            found = match;
            break;
          }
        }
        if (!found) {
          setError(`Lesson "${nodeId}" not found in roadmap.`);
        } else {
          setNode(found);
          // Default to Kana + Furigana in later units if user prefers progressive fade
          if (found.unit_id === "unit_4") {
            setScriptMode("kana_furigana");
          }
        }
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Failed to load lesson")
      )
      .finally(() => setLoading(false));
  }, [nodeId]);

  const findNodeTitle = useCallback(
    (targetId: string | null): string | null => {
      if (!targetId || !roadmap) return null;
      for (const u of roadmap.units) {
        const m = u.nodes.find((n) => n.id === targetId);
        if (m) return m.title;
      }
      return null;
    },
    [roadmap]
  );

  const handleCompleteNode = useCallback(
    async (wordsSpoken: number) => {
      if (!node) return;
      try {
        const res = await api.completeRoadmapNode(node.id, wordsSpoken);
        setCompletedWords(wordsSpoken);
        setUnlockedTitle(findNodeTitle(res.newly_unlocked_node_id));
        window.dispatchEvent(new Event(ROADMAP_UPDATED_EVENT));
        setHankoOpen(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save progress");
      }
    },
    [node, findNodeTitle]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center text-sm text-[#6A706C]">
        Preparing your lesson...
      </div>
    );
  }

  if (error || !node) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <p className="text-sm text-[#C9543F]">{error ?? "Lesson not found."}</p>
        <TactileButton variant="secondary" onClick={() => router.push("/")}>
          Back to Zen Path
        </TactileButton>
      </div>
    );
  }

  return (
    <>
      {node.type === "intro" && (
        <SoundIntroLesson
          title={node.title}
          items={node.items ?? []}
          speakerId={node.speaker_id ?? 13}
          defaultSpeed={node.speed_scale ?? 0.8}
          scriptMode={scriptMode}
          onScriptModeChange={setScriptMode}
          onComplete={handleCompleteNode}
        />
      )}

      {node.type === "shadowing" && (
        <UnitShadowingLesson
          node={node}
          scriptMode={scriptMode}
          onScriptModeChange={setScriptMode}
          onComplete={handleCompleteNode}
        />
      )}

      {node.type === "srs" && (
        <UnitSrsLesson
          node={node}
          scriptMode={scriptMode}
          onScriptModeChange={setScriptMode}
          onComplete={handleCompleteNode}
        />
      )}

      {node.type === "roleplay" && (
        <UnitRoleplayLesson
          node={node}
          scriptMode={scriptMode}
          onScriptModeChange={setScriptMode}
          onComplete={handleCompleteNode}
        />
      )}

      <HankoModal
        open={hankoOpen}
        nodeTitle={node.title}
        wordsSpoken={completedWords}
        newlyUnlockedTitle={unlockedTitle}
        onContinue={() => {
          setHankoOpen(false);
          router.push("/");
        }}
      />
    </>
  );
}

/* ---- Shadowing Node Runner ---- */
function UnitShadowingLesson({
  node,
  scriptMode,
  onScriptModeChange,
  onComplete,
}: {
  node: RoadmapNode;
  scriptMode: ScriptMode;
  onScriptModeChange: (m: ScriptMode) => void;
  onComplete: (wordsSpoken: number) => void;
}) {
  const lines = node.lines ?? [];
  const [idx, setIdx] = useState(0);
  const [synth, setSynth] = useState<ShadowingResponse | null>(null);
  const [playing, setPlaying] = useState(false);
  const [checking, setChecking] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const [wordsSpoken, setWordsSpoken] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const line = lines[idx];
  const speed = node.speed_scale ?? 0.85;
  const speakerId = node.speaker_id ?? 13;

  const playLine = useCallback(
    async (overrideSpeed?: number) => {
      if (!line) return;
      setPlaying(true);
      try {
        const res = await api.synthesizeShadowing(
          line.ja,
          speakerId,
          overrideSpeed ?? speed
        );
        setSynth(res);
        audioRef.current?.pause();
        const audio = new Audio(`data:audio/wav;base64,${res.audio_base64}`);
        audioRef.current = audio;
        audio.onended = () => setPlaying(false);
        audio.onerror = () => setPlaying(false);
        await audio.play();
      } catch {
        setSynth(null);
        setPlaying(false);
      }
    },
    [line, speakerId, speed]
  );

  useEffect(() => {
    setHeard(null);
    playLine();
    return () => audioRef.current?.pause();
  }, [idx, playLine]);

  const handleSpeak = async (buf: ArrayBuffer) => {
    if (!line) return;
    setChecking(true);
    try {
      const res = await api.transcribeAudio(buf, line.ja);
      if (res.transcript_ja) {
        setHeard(res.transcript_ja);
        setWordsSpoken((w) => w + Math.max(1, res.tokens.length));
      }
    } catch {
      // Gentle silent fallback
    } finally {
      setChecking(false);
    }
  };

  const handleNext = () => {
    if (idx + 1 < lines.length) {
      setIdx((i) => i + 1);
    } else {
      onComplete(Math.max(wordsSpoken, lines.length * 2));
    }
  };

  if (!line) return null;

  return (
    <LessonShell
      title={node.title}
      progress={(idx + 1) / Math.max(1, lines.length)}
      scriptMode={scriptMode}
      onScriptModeChange={onScriptModeChange}
      onSlowReplay={() => playLine(0.8)}
      slowReplayDisabled={playing}
      speakSlot={<AudioRecorder disabled={checking} onAudioReady={handleSpeak} />}
      onContinue={handleNext}
      continueLabel={idx + 1 < lines.length ? "Next Phrase" : "Finish"}
    >
      <div className="space-y-5">
        <div className="text-center text-xs font-medium text-[#6A706C]">
          Phrase {idx + 1} of {lines.length} · Speed {speed}x
        </div>

        <div className="rounded-3xl border border-[#E6DFD3] bg-white p-7 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#3E7B5A]">
              Listen & Shadow
            </span>
            <TactileButton
              variant="secondary"
              size="sm"
              disabled={playing}
              onClick={() => playLine()}
            >
              <Volume2 className="h-3.5 w-3.5 text-[#3E7B5A]" />
              Play
            </TactileButton>
          </div>

          {synth ? (
            <RubyTranscript
              tokens={synth.tokens}
              showFurigana={scriptMode !== "native"}
              scriptMode={scriptMode}
            />
          ) : (
            <p className="font-jp text-2xl font-bold text-[#1E2421]">
              {line.ja}
            </p>
          )}

          <p className="text-sm font-medium text-[#1E2421]">{line.en}</p>
          <p className="rounded-xl bg-[#FAF7F2] border border-[#E6DFD3] px-3 py-2 text-xs text-[#6A706C]">
            Tip: {line.focus}
          </p>

          {synth?.accent_phrases && <PitchContour phrases={synth.accent_phrases} />}
        </div>

        {heard && (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#3E7B5A]/30 bg-[#EAF2ED] px-4 py-3 text-sm text-[#2C5A41]">
            <CheckCircle2 className="h-4 w-4" />
            <span>
              Heard: <strong className="font-jp">{heard}</strong>
            </span>
          </div>
        )}
      </div>
    </LessonShell>
  );
}

/* ---- Unit SRS Node Runner ---- */
function UnitSrsLesson({
  node,
  scriptMode,
  onScriptModeChange,
  onComplete,
}: {
  node: RoadmapNode;
  scriptMode: ScriptMode;
  onScriptModeChange: (m: ScriptMode) => void;
  onComplete: (wordsSpoken: number) => void;
}) {
  const [cards, setCards] = useState<SrsCardRecord[]>([]);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .seedNodeSrs(node.id)
      .then((res) => setCards(res.cards))
      .finally(() => setLoading(false));
  }, [node.id]);

  const current = cards[idx];

  const handleGrade = async (grade: Grade) => {
    if (!current) return;
    try {
      await submitReviewToDb(current, grade);
    } catch {
      // Keep lesson flowing even if offline
    }
    setRevealed(false);
    if (idx + 1 < cards.length) {
      setIdx((i) => i + 1);
    } else {
      onComplete(cards.length);
    }
  };

  if (loading) {
    return (
      <LessonShell title={node.title} progress={0.1} hideBottomBar>
        <div className="py-12 text-center text-sm text-[#6A706C]">
          Loading recall cards...
        </div>
      </LessonShell>
    );
  }

  if (!current) {
    return (
      <LessonShell
        title={node.title}
        progress={1}
        onContinue={() => onComplete(0)}
      >
        <div className="rounded-3xl border border-[#E6DFD3] bg-white p-6 text-center text-sm text-[#6A706C]">
          No cards found for this step.
        </div>
      </LessonShell>
    );
  }

  return (
    <LessonShell
      title={node.title}
      progress={(idx + 1) / Math.max(1, cards.length)}
      scriptMode={scriptMode}
      onScriptModeChange={onScriptModeChange}
      onSlowReplay={
        current.audio_base64
          ? () => playBase64Wav(current.audio_base64!)
          : undefined
      }
      hideBottomBar
    >
      <div className="space-y-5">
        <div className="text-center text-xs font-medium text-[#6A706C]">
          Card {idx + 1} of {cards.length} · Say it aloud before flipping
        </div>

        <div className="[perspective:1000px]">
          <motion.div
            animate={{ rotateY: revealed ? 180 : 0 }}
            transition={{ type: "spring", stiffness: 280, damping: 24 }}
            style={{ transformStyle: "preserve-3d" }}
            className="relative min-h-[270px] w-full"
          >
            {/* Front */}
            <div
              style={{ backfaceVisibility: "hidden" }}
              className="absolute inset-0 flex flex-col justify-between rounded-3xl border border-[#E6DFD3] bg-white p-7 text-center"
            >
              <span className="text-xs font-semibold text-[#3E7B5A]">
                Recall & Speak
              </span>
              <div className="space-y-2">
                <div className="font-jp text-3xl font-bold text-[#1E2421]">
                  {current.target_word}
                </div>
                <p className="text-sm text-[#6A706C]">{current.meaning_en}</p>
              </div>
              <TactileButton
                variant="primary"
                size="lg"
                className="w-full"
                onClick={() => {
                  setRevealed(true);
                  if (current.audio_base64) playBase64Wav(current.audio_base64);
                }}
              >
                Flip Card
              </TactileButton>
            </div>

            {/* Back */}
            <div
              style={{
                backfaceVisibility: "hidden",
                transform: "rotateY(180deg)",
              }}
              className="absolute inset-0 flex flex-col justify-between rounded-3xl border border-[#E6DFD3] bg-white p-7"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-jp text-2xl font-bold text-[#1E2421]">
                    {current.sentence_ja}
                  </div>
                  {scriptMode !== "native" && (
                    <div className="text-xs text-[#3E7B5A] font-medium">
                      {current.reading_hira}
                    </div>
                  )}
                  <p className="text-sm text-[#6A706C] pt-1">
                    {current.sentence_en}
                  </p>
                </div>
                {current.audio_base64 && (
                  <TactileButton
                    variant="secondary"
                    size="sm"
                    onClick={() => playBase64Wav(current.audio_base64!)}
                    aria-label="Replay audio"
                  >
                    <Volume2 className="h-4 w-4 text-[#3E7B5A]" />
                  </TactileButton>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-4">
                <TactileButton
                  variant="vermilion"
                  size="md"
                  onClick={() => handleGrade(Rating.Again)}
                >
                  Again
                </TactileButton>
                <TactileButton
                  variant="primary"
                  size="md"
                  onClick={() => handleGrade(Rating.Good)}
                >
                  Good
                </TactileButton>
                <TactileButton
                  variant="secondary"
                  size="md"
                  onClick={() => handleGrade(Rating.Easy)}
                >
                  Easy
                </TactileButton>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </LessonShell>
  );
}

/* ---- Guided Roleplay Node Runner ---- */
function UnitRoleplayLesson({
  node,
  scriptMode,
  onScriptModeChange,
  onComplete,
}: {
  node: RoadmapNode;
  scriptMode: ScriptMode;
  onScriptModeChange: (m: ScriptMode) => void;
  onComplete: (wordsSpoken: number) => void;
}) {
  const [opening, setOpening] = useState<OpeningTurn | null>(null);
  const [turns, setTurns] = useState<TurnResult[]>([]);
  const [status, setStatus] = useState<"connecting" | "ready" | "thinking">(
    "connecting"
  );
  const [hintsVisible, setHintsVisible] = useState(
    !node.hints_hidden_by_default
  );
  const [sessionDone, setSessionDone] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const maxTurns = node.max_turns ?? 3;

  useEffect(() => {
    let cancelled = false;
    const scenarioId = node.scenario_id ?? "u1_greetings_intro";
    (async () => {
      try {
        const { session } = await api.createSession(scenarioId, 0.9);
        if (cancelled) return;
        const ws = new WebSocket(
          `${WS_URL}/ws/roleplay/${session.id}?guided_mode=${
            node.guided_mode ? "true" : "false"
          }&unit_id=${encodeURIComponent(node.unit_id)}&max_turns=${maxTurns}`
        );
        wsRef.current = ws;
        ws.onopen = () => setStatus("ready");
        ws.onmessage = (ev) => {
          const data = JSON.parse(ev.data);
          if (data.type === "opening_turn") {
            setOpening(data as OpeningTurn);
            playBase64Wav(data.ai.audio_base64);
          } else if (data.type === "turn_result") {
            const turn = data as TurnResult;
            setStatus("ready");
            setTurns((prev) => [...prev, turn]);
            playBase64Wav(turn.ai.audio_base64);
            if (turn.session_complete) {
              setSessionDone(true);
            }
          } else if (data.type === "empty_transcript") {
            setStatus("ready");
            setToast("Didn't catch any speech—try speaking closer to the mic.");
          } else if (data.type === "error" || data.type === "warning") {
            setStatus("ready");
            setToast(data.message);
          }
        };
      } catch (e) {
        setToast(
          e instanceof Error ? e.message : "Could not connect to roleplay"
        );
      }
    })();

    return () => {
      cancelled = true;
      wsRef.current?.close();
    };
  }, [node.scenario_id, node.guided_mode, node.unit_id, maxTurns]);

  const handleAudioReady = (buf: ArrayBuffer) => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) return;
    setToast(null);
    setStatus("thinking");
    wsRef.current.send(buf);
  };

  const latestChips: HintChip[] =
    turns.length > 0
      ? turns[turns.length - 1].ai.hint_chips ?? []
      : opening?.ai.hint_chips ?? node.opening_hint_chips ?? [];

  const wordsSpoken = turns.reduce(
    (sum, t) => sum + Math.max(1, t.user.tokens.length),
    0
  );

  return (
    <LessonShell
      title={node.title}
      progress={Math.max(0.15, turns.length / maxTurns)}
      scriptMode={scriptMode}
      onScriptModeChange={onScriptModeChange}
      speakSlot={
        !sessionDone ? (
          <AudioRecorder
            disabled={status !== "ready"}
            aiSpeaking={status === "thinking"}
            onAudioReady={handleAudioReady}
          />
        ) : undefined
      }
      onContinue={
        sessionDone || turns.length >= 1
          ? () => onComplete(Math.max(wordsSpoken, 3))
          : undefined
      }
      continueLabel={sessionDone ? "Collect Stamp" : "Finish Early"}
    >
      <div className="space-y-4">
        <div className="text-center text-xs text-[#6A706C]">
          Turn {Math.min(turns.length + 1, maxTurns)} of {maxTurns} ·{" "}
          {status === "thinking"
            ? "Partner is replying..."
            : status === "ready"
              ? "Your turn to speak"
              : "Connecting..."}
        </div>

        {toast && (
          <div className="rounded-2xl border border-[#C9543F]/30 bg-[#FBECE9] px-4 py-2.5 text-xs text-[#9E3E2D]">
            {toast}
          </div>
        )}

        {opening && (
          <div className="mr-auto max-w-[88%] rounded-3xl border border-[#E6DFD3] bg-white p-4 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#3E7B5A]">
              <span>Partner</span>
              <button
                type="button"
                onClick={() => playBase64Wav(opening.ai.audio_base64)}
                className="inline-flex items-center gap-1 text-[#6A706C] hover:text-[#1E2421]"
              >
                <Volume2 className="h-3.5 w-3.5" /> Replay
              </button>
            </div>
            <RubyTranscript
              tokens={opening.ai.tokens}
              showFurigana={scriptMode !== "native"}
              scriptMode={scriptMode}
            />
            <p className="text-xs text-[#6A706C]">{opening.ai.text_en}</p>
          </div>
        )}

        {turns.map((turn, idx) => (
          <div key={idx} className="space-y-3">
            <div className="ml-auto max-w-[88%] rounded-3xl border border-[#3E7B5A]/30 bg-[#EAF2ED] p-4 space-y-1.5">
              <div className="text-[11px] font-semibold text-[#2C5A41]">You</div>
              <RubyTranscript
                tokens={turn.user.tokens}
                showFurigana={scriptMode !== "native"}
                scriptMode={scriptMode}
              />
              {turn.user.corrections.map((c, cIdx) => (
                <div
                  key={cIdx}
                  className="rounded-xl border border-[#C9543F]/25 bg-white p-2 text-xs text-[#1E2421]"
                >
                  <span className="line-through text-[#6A706C]">
                    {c.original_segment}
                  </span>{" "}
                  <span className="font-semibold text-[#3E7B5A]">
                    → {c.corrected_segment}
                  </span>
                  <p className="text-[#6A706C] mt-0.5">{c.explanation_en}</p>
                </div>
              ))}
            </div>

            <div className="mr-auto max-w-[88%] rounded-3xl border border-[#E6DFD3] bg-white p-4 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#3E7B5A]">
                <span>Partner</span>
                <button
                  type="button"
                  onClick={() => playBase64Wav(turn.ai.audio_base64)}
                  className="inline-flex items-center gap-1 text-[#6A706C] hover:text-[#1E2421]"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Replay
                </button>
              </div>
              <RubyTranscript
                tokens={turn.ai.tokens}
                showFurigana={scriptMode !== "native"}
                scriptMode={scriptMode}
              />
              <p className="text-xs text-[#6A706C]">{turn.ai.text_en}</p>
            </div>
          </div>
        ))}

        {/* Staggered Hint Chips */}
        {!sessionDone && latestChips.length > 0 && (
          <div className="rounded-2xl border border-[#E6DFD3] bg-white/80 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3E7B5A]">
                <Sparkles className="h-3.5 w-3.5" />
                Suggested Replies
              </span>
              {node.hints_hidden_by_default && (
                <button
                  type="button"
                  onClick={() => setHintsVisible((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#6A706C] hover:text-[#1E2421]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {hintsVisible ? "Hide hints" : "Reveal hints"}
                </button>
              )}
            </div>

            <AnimatePresence>
              {hintsVisible && (
                <div className="flex flex-col gap-2">
                  {latestChips.map((chip, idx) => (
                    <motion.div
                      key={`${chip.jp}-${idx}`}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{
                        type: "spring",
                        stiffness: 320,
                        damping: 26,
                        delay: idx * 0.06,
                      }}
                      className="rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] px-3 py-2 text-xs"
                    >
                      <div className="font-jp font-semibold text-[#1E2421] text-sm">
                        {chip.jp}
                      </div>
                      {scriptMode !== "native" && (
                        <div className="text-[#3E7B5A]">{chip.romaji}</div>
                      )}
                      <div className="text-[#6A706C]">{chip.en}</div>
                    </motion.div>
                  ))}
                </div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </LessonShell>
  );
}
