"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Volume2 } from "lucide-react";
import { AudioRecorder } from "@/components/AudioRecorder";
import { LessonShell } from "@/components/LessonShell";
import { api } from "@/lib/api";
import { ScriptMode, SoundIntroItem } from "@/types/dojo";

interface SoundIntroLessonProps {
  title: string;
  items: SoundIntroItem[];
  speakerId: number;
  defaultSpeed?: number;
  scriptMode: ScriptMode;
  onScriptModeChange: (mode: ScriptMode) => void;
  onComplete: (wordsSpoken: number) => void;
}

export function SoundIntroLesson({
  title,
  items,
  speakerId,
  defaultSpeed = 0.85,
  scriptMode,
  onScriptModeChange,
  onComplete,
}: SoundIntroLessonProps) {
  const [idx, setIdx] = useState(0);
  const [activeSyllable, setActiveSyllable] = useState<number>(-1);
  const [playing, setPlaying] = useState(false);
  const [checking, setChecking] = useState(false);
  const [spokenFeedback, setSpokenFeedback] = useState<{
    transcript: string;
    romaji: string;
  } | null>(null);
  const [speakError, setSpeakError] = useState<string | null>(null);
  const [wordsSpoken, setWordsSpoken] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timersRef = useRef<number[]>([]);

  const item = items[idx];

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      audioRef.current?.pause();
    };
  }, [clearTimers]);

  const animateSyllables = useCallback(
    (syllables: string[], totalDurationMs: number) => {
      clearTimers();
      if (!syllables.length) return;
      const stepMs = Math.max(160, Math.floor(totalDurationMs / syllables.length));
      syllables.forEach((_, sIdx) => {
        const t = window.setTimeout(() => setActiveSyllable(sIdx), sIdx * stepMs);
        timersRef.current.push(t);
      });
      const endTimer = window.setTimeout(
        () => setActiveSyllable(-1),
        syllables.length * stepMs + 180
      );
      timersRef.current.push(endTimer);
    },
    [clearTimers]
  );

  const playItem = useCallback(
    async (speedScale = defaultSpeed) => {
      if (!item) return;
      setPlaying(true);
      try {
        const res = await api.synthesizeShadowing(item.ja, speakerId, speedScale);
        audioRef.current?.pause();
        const audio = new Audio(`data:audio/wav;base64,${res.audio_base64}`);
        audioRef.current = audio;
        audio.onloadedmetadata = () => {
          const ms = Number.isFinite(audio.duration) ? audio.duration * 1000 : 900;
          animateSyllables(item.syllables, ms);
        };
        audio.onended = () => {
          setPlaying(false);
          setActiveSyllable(-1);
        };
        audio.onerror = () => {
          setPlaying(false);
          setActiveSyllable(-1);
        };
        await audio.play();
      } catch {
        // Fallback to Web Speech API if VOICEVOX is offline
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(item.ja);
          utter.lang = "ja-JP";
          utter.rate = speedScale;
          animateSyllables(item.syllables, item.syllables.length * 260);
          utter.onend = () => {
            setPlaying(false);
            setActiveSyllable(-1);
          };
          window.speechSynthesis.speak(utter);
        } else {
          setPlaying(false);
        }
      }
    },
    [item, speakerId, defaultSpeed, animateSyllables]
  );

  const handleSpeakCheck = async (audioBuffer: ArrayBuffer) => {
    if (!item) return;
    setChecking(true);
    setSpeakError(null);
    try {
      const res = await api.transcribeAudio(audioBuffer, item.ja);
      if (res.transcript_ja) {
        setSpokenFeedback({
          transcript: res.transcript_ja,
          romaji: res.romaji,
        });
        setWordsSpoken((c) => c + 1);
      } else {
        setSpeakError("Didn't catch that clearly—tap Listen and try once more, or continue anytime.");
      }
    } catch {
      setSpeakError("Mic check unavailable right now—you can still listen and continue.");
    } finally {
      setChecking(false);
    }
  };

  const handleNext = () => {
    clearTimers();
    audioRef.current?.pause();
    setActiveSyllable(-1);
    setSpokenFeedback(null);
    setSpeakError(null);

    if (idx + 1 < items.length) {
      setIdx((i) => i + 1);
    } else {
      onComplete(Math.max(wordsSpoken, items.length));
    }
  };

  if (!item) return null;

  const progress = (idx + 1) / Math.max(1, items.length);

  return (
    <LessonShell
      title={title}
      progress={progress}
      scriptMode={scriptMode}
      onScriptModeChange={onScriptModeChange}
      onSlowReplay={() => playItem(0.8)}
      slowReplayDisabled={playing}
      speakSlot={
        <AudioRecorder
          disabled={checking}
          onAudioReady={handleSpeakCheck}
        />
      }
      onContinue={handleNext}
      continueLabel={idx + 1 < items.length ? "Next" : "Complete"}
    >
      <div className="space-y-5">
        <div className="text-center text-xs font-medium text-[#6A706C]">
          Sound {idx + 1} of {items.length} · Tap card to hear VOICEVOX
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={item.ja}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            className="rounded-3xl border border-[#E6DFD3] bg-white p-8 text-center space-y-5"
          >
            <button
              type="button"
              onClick={() => playItem(defaultSpeed)}
              className="w-full rounded-2xl p-4 hover:bg-[#FAF7F2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3E7B5A]"
            >
              {/* Syllable highlight strip */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 font-jp text-4xl sm:text-5xl font-bold tracking-wide text-[#1E2421]">
                {item.syllables.map((syl, sIdx) => {
                  const isLit = activeSyllable === sIdx;
                  return (
                    <motion.span
                      key={`${syl}-${sIdx}`}
                      animate={{
                        scale: isLit ? 1.15 : 1,
                        color: isLit ? "#3E7B5A" : "#1E2421",
                      }}
                      transition={{ type: "spring", stiffness: 340, damping: 22 }}
                      className={`inline-block rounded-xl px-1.5 py-0.5 ${
                        isLit ? "bg-[#EAF2ED]" : ""
                      }`}
                    >
                      {syl}
                    </motion.span>
                  );
                })}
              </div>

              <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#E6DFD3] bg-[#FAF7F2] px-3 py-1 text-xs font-medium text-[#3E7B5A]">
                <Volume2 className="h-3.5 w-3.5" />
                {playing ? "Speaking..." : "Tap to listen"}
              </div>
            </button>

            <AnimatePresence mode="wait">
              {scriptMode === "romaji_kana" && (
                <motion.div
                  key="romaji"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="text-xl font-semibold text-[#3E7B5A]"
                >
                  {item.romaji}
                </motion.div>
              )}
              {scriptMode === "kana_furigana" && (
                <motion.div
                  key="hira"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="text-sm font-medium text-[#6A706C]"
                >
                  {item.hira}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="space-y-1.5 border-t border-[#E6DFD3] pt-4">
              <div className="text-base font-semibold text-[#1E2421]">
                {item.en}
              </div>
              <p className="text-xs text-[#6A706C] max-w-sm mx-auto leading-relaxed">
                {item.sound_note}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Low-stakes speak check result */}
        <div aria-live="polite">
          {checking && (
            <div className="rounded-2xl border border-[#E6DFD3] bg-white px-4 py-3 text-center text-xs text-[#6A706C]">
              Listening gently…
            </div>
          )}

          {spokenFeedback && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center justify-center gap-2 rounded-2xl border border-[#3E7B5A]/30 bg-[#EAF2ED] px-4 py-3 text-sm text-[#2C5A41]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Nice! Heard <strong className="font-jp">{spokenFeedback.transcript}</strong>
                {spokenFeedback.romaji ? ` (${spokenFeedback.romaji})` : ""}
              </span>
            </motion.div>
          )}

          {speakError && (
            <div className="rounded-2xl border border-[#E6DFD3] bg-[#F3EDE3] px-4 py-3 text-center text-xs text-[#6A706C]">
              {speakError}
            </div>
          )}
        </div>
      </div>
    </LessonShell>
  );
}
