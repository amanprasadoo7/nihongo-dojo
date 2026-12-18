"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Mic, Square } from "lucide-react";

interface AudioRecorderProps {
  disabled?: boolean;
  aiSpeaking?: boolean;
  onAudioReady: (audioBuffer: ArrayBuffer) => void;
}

export function AudioRecorder({
  disabled,
  aiSpeaking = false,
  onAudioReady,
}: AudioRecorderProps) {
  const prefersReduced = useReducedMotion();
  const [recording, setRecording] = useState(false);
  const [amplitude, setAmplitude] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const cleanupMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAmplitude(0);
  }, []);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    cleanupMeter();
    setRecording(false);
  }, [cleanupMeter]);

  const startRecording = useCallback(async () => {
    if (disabled || recording) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;

    // Web Audio AnalyserNode for real-time amplitude ripple
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      audioCtxRef.current = ctx;

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.min(1, Math.sqrt(sumSq / data.length) * 3.2);
        setAmplitude(rms);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Proceed cleanly even if AudioContext is unavailable
    }

    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : "audio/webm";

    const recorder = new MediaRecorder(stream, { mimeType });
    chunksRef.current = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };

    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunksRef.current, { type: mimeType });
      if (blob.size > 800) {
        onAudioReady(await blob.arrayBuffer());
      }
    };

    recorderRef.current = recorder;
    recorder.start();
    setRecording(true);
  }, [disabled, recording, onAudioReady]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      if (recording) stopRecording();
      else startRecording();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [recording, startRecording, stopRecording]);

  useEffect(() => {
    return () => {
      cleanupMeter();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [cleanupMeter]);

  const rippleScale = prefersReduced
    ? 1
    : recording
      ? 1 + amplitude * 0.42
      : aiSpeaking
        ? 1.16
        : 1;

  const ringColor = recording ? "#C9543F" : "#3E7B5A";

  return (
    <div className="relative inline-flex items-center justify-center">
      {/* Real-time amplitude / state ring */}
      {(recording || aiSpeaking) && (
        <motion.span
          aria-hidden="true"
          animate={{
            scale: rippleScale,
            opacity: recording ? 0.25 + amplitude * 0.4 : 0.28,
            borderColor: ringColor,
          }}
          transition={{ type: "spring", stiffness: 260, damping: 20 }}
          className="pointer-events-none absolute -inset-2 rounded-full border-2"
          style={{
            backgroundColor: recording
              ? "rgba(201, 84, 63, 0.10)"
              : "rgba(62, 123, 90, 0.10)",
          }}
        />
      )}

      <motion.button
        type="button"
        disabled={disabled}
        whileTap={disabled ? undefined : { y: 2 }}
        transition={{ type: "spring", stiffness: 320, damping: 26 }}
        onClick={recording ? stopRecording : startRecording}
        className={[
          "relative z-10 flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white transition-colors",
          "border-b-[3px] active:border-b-[1px] min-h-[44px]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3E7B5A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]",
          recording
            ? "bg-[#C9543F] border-[#9E3E2D] hover:bg-[#B84834]"
            : "bg-[#3E7B5A] border-[#2C5A41] hover:bg-[#356B4E] disabled:opacity-45 disabled:pointer-events-none",
        ].join(" ")}
      >
        {recording ? (
          <Square className="h-4 w-4 fill-current" />
        ) : (
          <Mic className="h-4 w-4" />
        )}
        <span>
          {recording
            ? "Stop & Send"
            : aiSpeaking
              ? "Listening..."
              : "Speak"}
        </span>
        <span className="hidden sm:inline text-[11px] opacity-80 font-normal">
          (Space)
        </span>
      </motion.button>
    </div>
  );
}
